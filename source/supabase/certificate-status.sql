-- TARANA TALKS: a certificate's status can be changed at any time, in both directions. Run once, after certificates-2.sql.
-- Stored word and the word people read: Issued = Valid, Withdrawn = Invalid, Expired = Expired, Test = Test. A draft is none of these yet.

alter table public.certificates drop constraint certificates_status_check;
alter table public.certificates add constraint certificates_status_check check (status in ('Draft', 'Issued', 'Withdrawn', 'Expired', 'Test'));

create function private.cert_word(p_status text) returns text language sql immutable set search_path = '' as $$ select case p_status when 'Issued' then 'Valid' when 'Withdrawn' then 'Invalid' else p_status end $$;

/* `withdrawn_at` and `withdrawn_why` hold when and why it stopped being valid. They are emptied when it is valid again, and the history keeps every change. */
create function public.cert_status(p_id uuid, p_status text, p_why text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.certificates; v_from text; v_why text := private.clean(p_why, 300); begin
  perform private.need_admin();
  if p_status is null or p_status not in ('Issued', 'Withdrawn', 'Expired', 'Test') then raise exception 'Choose Valid, Invalid, Expired or Test.' using errcode = 'P0400'; end if;
  select * into c from public.certificates where id = p_id for update;
  if c.id is null or c.status = 'Draft' then raise exception 'Issue this certificate first. A draft has no status yet.' using errcode = 'P0400'; end if;
  if c.status = p_status then return private.cert_row(c); end if;
  v_from := private.cert_word(c.status);
  update public.certificates set status = p_status, withdrawn_at = case when p_status = 'Issued' then null else now() end, withdrawn_why = case when p_status = 'Issued' then null else v_why end, updated_at = clock_timestamp() where id = p_id returning * into c;
  perform private.cert_note(c, 'Status: ' || private.cert_word(p_status), 'It was ' || v_from || '.' || coalesce(' ' || v_why, ''));
  return private.cert_row(c);
end $$;
revoke execute on function private.cert_word(text), public.cert_status(uuid, text, text) from public, anon, authenticated;
grant execute on function public.cert_status(uuid, text, text) to authenticated;

create or replace function private.cert_may_write(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.certificates c where (c.status = 'Draft' and p_name = private.cert_file(c.id, 1)) or (c.status in ('Issued', 'Test') and p_name = private.cert_file(c.id, c.version + 1))) $$;

do $x$ declare d text; a text; begin
  -- A test can be emailed and redrawn too. Its email says that it is a test.
  d := pg_get_functiondef('public.cert_send_start(uuid,text)'::regprocedure); a := 'c.status <> ''Issued'' then raise exception ''Only an issued certificate can be sent.'''; if position(a in d) = 0 then raise exception 'send'; end if;
  d := replace(d, a, 'c.status not in (''Issued'', ''Test'') then raise exception ''Only a valid certificate or a test can be sent.''');
  a := '|| jsonb_build_object(''key'', c.sending_key,'; if position(a in d) = 0 then raise exception 'send 2'; end if;
  execute replace(d, a, '|| case when c.status = ''Test'' then jsonb_build_object(''subject'', ''TEST: Your Tarana Talks Certificate Is Ready!'') else ''{}'' end ' || a);
  d := pg_get_functiondef('public.cert_redraw(uuid,integer)'::regprocedure); a := 'c.status <> ''Issued'' then raise exception ''Only an issued certificate can be updated.'''; if position(a in d) = 0 then raise exception 'redraw'; end if;
  execute replace(d, a, 'c.status not in (''Issued'', ''Test'') then raise exception ''Only a valid certificate or a test can be updated.''');
  -- Only a valid one, or a draft, counts as "already has this certificate".
  d := pg_get_functiondef('public.cert_save(jsonb)'::regprocedure); a := 'status <> ''Withdrawn'''; if position(a in d) = 0 then raise exception 'save'; end if;
  execute replace(d, a, 'status in (''Draft'', ''Issued'')');
  -- The public check names the status. `valid` stays for pages already open on someone's phone.
  d := pg_get_functiondef('public.certificate_check(text,text)'::regprocedure); a := '''valid'', c.status = ''Issued'','; if position(a in d) = 0 then raise exception 'check'; end if;
  execute replace(d, a, a || ' ''status'', private.cert_word(c.status),');
end $x$;
