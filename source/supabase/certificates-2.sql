-- TARANA TALKS: certificates, second version. Signature settings, the student's name on the public check, and updating an issued PDF. Run once, after certificates.sql.

alter table public.certificates add column version int not null default 1; -- which stored PDF is the current one. Earlier ones are kept.
create function private.cert_file(p_id uuid, p_version int) returns text language sql immutable set search_path = '' as $$ select p_id::text || case when p_version > 1 then '-' || p_version else '' end || '.pdf' $$;

-- A file can be written for a draft, or as the next version of an issued certificate. The current PDF of an issued one can never be overwritten.
create function private.cert_may_write(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.certificates c where (c.status = 'Draft' and p_name = private.cert_file(c.id, 1)) or (c.status = 'Issued' and p_name = private.cert_file(c.id, c.version + 1))) $$;
revoke execute on function private.cert_file(uuid, int), private.cert_may_write(text) from public, anon;
grant execute on function private.cert_may_write(text) to authenticated;
drop policy "Admins add certificates" on storage.objects;
drop policy "Admins change certificates" on storage.objects;
create policy "Admins add certificates" on storage.objects for insert to authenticated with check (bucket_id = 'certificates' and (select public.is_admin()) and private.cert_may_write(objects.name));
create policy "Admins change certificates" on storage.objects for update to authenticated using (bucket_id = 'certificates' and (select public.is_admin()) and private.cert_may_write(objects.name)) with check (bucket_id = 'certificates' and (select public.is_admin()) and private.cert_may_write(objects.name));

alter table private.certificate_settings add column show_signature boolean not null default true, add column scale numeric not null default 1 check (scale between 0.5 and 1.6),
  add column dx numeric not null default 0 check (dx between -60 and 60), add column dy numeric not null default 0 check (dy between -20 and 40), add column show_udyam boolean not null default true;
alter table private.certificate_settings alter column role set default 'Founder & Authorised Signatory';
update private.certificate_settings set role = 'Founder & Authorised Signatory' where role = 'Founder, Tarana Talks';

/* Who signs, the signature, its size and place. The Udyam number is the one under Settings > Business Verification, so there is only one place to keep it right. */
create or replace function public.cert_settings(p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p is not null then
    if length(p->>'signature') > 900000 or coalesce(p->>'signature', 'data:image/png;base64,') !~ '^data:image/png;base64,' then raise exception 'This signature picture is too large.' using errcode = 'P0400'; end if;
    update private.certificate_settings set signatory = coalesce(private.clean(p->>'signatory', 60), signatory), role = coalesce(private.clean(p->>'role', 60), role), signature = p->>'signature',
      show_signature = coalesce((p->>'show_signature')::boolean, show_signature), show_udyam = coalesce((p->>'show_udyam')::boolean, show_udyam),
      scale = least(1.6, greatest(0.5, coalesce((p->>'scale')::numeric, scale))), dx = least(60, greatest(-60, coalesce((p->>'dx')::numeric, dx))), dy = least(40, greatest(-20, coalesce((p->>'dy')::numeric, dy)));
  end if;
  return (select to_jsonb(s) - 'one' || jsonb_build_object('udyam', (select nullif(btrim(details->>'registrationNumber'), '') from public.pages where slug = 'business-verification')) from private.certificate_settings s);
end $$;

/* Puts an issued certificate into the current design. Same ID, same details. Its earlier PDF stays in storage. */
create function public.cert_redraw(p_id uuid, p_version int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; begin
  perform private.need_admin();
  select * into c from public.certificates where id = p_id for update;
  if c.id is null or c.status <> 'Issued' then raise exception 'Only an issued certificate can be updated.' using errcode = 'P0400'; end if;
  if c.version <> p_version then raise exception 'This certificate was updated in another window. Open it again.' using errcode = 'P0400'; end if;
  if c.email_status = 'Sending' and c.sending_at > now() - interval '2 minutes' then raise exception 'This certificate is being sent right now.' using errcode = 'P0400'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'certificates' and o.name = private.cert_file(c.id, c.version + 1)) then raise exception 'The PDF was not stored. Try again.' using errcode = 'P0400'; end if;
  update public.certificates set version = version + 1, updated_at = clock_timestamp() where id = p_id returning * into c;
  perform private.cert_note(c, 'PDF updated', 'To the current design and signature. Version ' || c.version || '. The earlier PDF is kept.');
  return private.cert_row(c);
end $$;
revoke execute on function public.cert_redraw(uuid, int) from public, anon, authenticated;
grant execute on function public.cert_redraw(uuid, int) to authenticated;

do $x$ declare d text; a text; begin
  -- The email attaches the current version.
  d := pg_get_functiondef('public.cert_send_start(uuid,text)'::regprocedure); a := '''path'', c.id || ''.pdf'''; if position(a in d) = 0 then raise exception 'send'; end if;
  execute replace(d, a, '''path'', private.cert_file(c.id, c.version)');
  -- The admin and visitors read the same word.
  d := pg_get_functiondef('public.cert_withdraw(uuid,text)'::regprocedure); a := '(c, ''Withdrawn'','; if position(a in d) = 0 then raise exception 'withdraw'; end if;
  execute replace(replace(d, a, '(c, ''Revoked'','), 'can be withdrawn', 'can be revoked');
  -- The email says what the certificate is.
  d := pg_get_functiondef('private.cert_letter(public.certificates)'::regprocedure); a := 'contact@taranatalks.com</a>.</p>'', false)'; if position(a in d) = 0 then raise exception 'letter'; end if;
  d := replace(d, a, 'contact@taranatalks.com</a>.</p><p style="margin:20px 0 0;font-size:13px;line-height:1.55;color:#6a6278">This is an independent institutional certificate issued by Tarana Talks. It is not a government-issued qualification, a university degree or a government accreditation.</p>'', false)');
  a := 'write to contact@taranatalks.com.\n\nTarana Talks'; if position(a in d) = 0 then raise exception 'letter text'; end if;
  execute replace(d, a, 'write to contact@taranatalks.com.\n\nThis is an independent institutional certificate issued by Tarana Talks. It is not a government-issued qualification, a university degree or a government accreditation.\n\nTarana Talks');
end $x$;

/* The public check, by ID or QR code. It shows the name on the certificate, and never the email, student ID, dates of study or our notes. */
create or replace function public.certificate_check(p_code text, p_name text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; v_ip text := coalesce(split_part(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ',', 1), ''); begin
  if not public.shop_rate('certificate:' || left(md5(v_ip), 16), 30, 600) then return '{"busy":true}'; end if;
  select * into c from public.certificates where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')) and status <> 'Draft';
  if c.id is null then return '{"found":false}'; end if;
  return jsonb_build_object('found', true, 'valid', c.status = 'Issued', 'code', c.code, 'name', c.name, 'course', c.course, 'issued_on', c.issued_on);
end $$;
update public.pages set details = jsonb_set(details, '{note}', '"Certificates are awarded after completion and successful verification. A purchase alone does not qualify for one. They are independent certificates from Tarana Talks, not government qualifications or university degrees."')
  where slug = 'certificate-guide' and details->>'note' = 'Certificates are awarded after completion and successful verification. A purchase alone does not qualify for one.';
