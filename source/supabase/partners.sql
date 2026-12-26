-- TARANA TALKS: partner enquiries. Run once, after meta-2.sql.
-- Kept apart from leads, which are customers. A partner who also bought something is recognised by email or phone when the list is read.
create sequence public.partner_no;
create table public.partners (
  id uuid primary key, code text not null unique default 'PT-' || lpad(nextval('public.partner_no')::text, 5, '0'),
  name text not null, email text not null, phone text not null,
  offer text not null, offer_other text,
  plays boolean not null, instruments text[] not null default '{}', instrument_other text, experience text,
  status text not null default 'New' check (status in ('New', 'Contacted', 'In Discussion', 'Approved', 'Rejected')),
  notes text, whatsapp_at timestamptz, -- when "Continue to WhatsApp" was pressed. It does not prove that a message was sent
  submissions int not null default 1, history jsonb not null default '[]', -- earlier answers, when the same person sends the form again
  submitted_at timestamptz not null default now(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (plays or (instruments = '{}' and instrument_other is null and experience is null))
);
create index partners_when on public.partners (submitted_at desc);
create index partners_person on public.partners (email, phone);
alter table public.partners enable row level security;
revoke all on public.partners from anon, authenticated;
revoke all on sequence public.partner_no from anon, authenticated;
grant select on public.partners to authenticated;
grant all on public.partners to service_role;
create policy "Admins read" on public.partners for select to authenticated using ((select public.is_admin()));
create trigger touch before update on public.partners for each row execute function public.touch_updated_at();

create function private.visitor_limit(p_name text, p_max int, p_seconds int) returns void language plpgsql set search_path = '' as $$
declare h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb; ip text;
begin
  ip := coalesce(h->>'cf-connecting-ip', btrim(split_part(h->>'x-forwarded-for', ',', 1)), 'unknown');
  if not public.shop_rate(p_name || ':' || left(encode(sha256((ip || (select value from private.settings where key = 'cron_token'))::bytea), 'hex'), 24), p_max, p_seconds)
    then raise exception 'Too many attempts. Wait a few minutes, then try again.' using errcode = 'P0400'; end if;
end $$;

-- Called by the form on the website. p.id is made in the browser, so sending twice saves once.
create function public.partner_submit(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.partners; o public.partners; v_id uuid;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('id', p->>'id', 'code', 'PT-00000'); end if; -- a hidden field that only bots fill in
  if coalesce(p->>'id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Reload the page and try again.' using errcode = 'P0400'; end if;
  v_id := (p->>'id')::uuid;
  select * into o from public.partners where id = v_id;
  if found then return jsonb_build_object('id', o.id, 'code', o.code); end if;
  perform private.visitor_limit('partner', 8, 3600);
  if not public.shop_rate('partner:all', 300, 3600) then raise exception 'We are receiving many enquiries. Try again in an hour, or message us on WhatsApp.' using errcode = 'P0400'; end if;
  r.name := private.clean(p->>'name', 100); r.email := lower(private.clean(p->>'email', 200)); r.phone := regexp_replace(coalesce(p->>'phone', ''), '[^0-9+]', '', 'g');
  r.offer := private.clean(p->>'offer', 80); r.offer_other := private.clean(p->>'offer_other', 150); r.plays := (p->>'plays')::boolean;
  if length(coalesce(r.name, '')) < 2 then raise exception 'Enter your name.' using errcode = 'P0400'; end if;
  if r.email is null or r.email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Enter a valid email address.' using errcode = 'P0400'; end if;
  if r.phone !~ '^\+[1-9][0-9]{6,14}$' or (r.phone like '+91%' and r.phone !~ '^\+91[6-9][0-9]{9}$') then raise exception 'Enter a valid WhatsApp number.' using errcode = 'P0400'; end if;
  if r.offer is null or (r.offer = 'Other' and r.offer_other is null) then raise exception 'Tell us what you would like to offer.' using errcode = 'P0400'; end if;
  if r.plays is null then raise exception 'Tell us whether you play an instrument.' using errcode = 'P0400'; end if;
  if r.offer <> 'Other' then r.offer_other := null; end if;
  r.instruments := '{}';
  if r.plays then
    select coalesce(array_agg(v), '{}') into r.instruments from (select private.clean(x, 40) as v from jsonb_array_elements_text(case when jsonb_typeof(p->'instruments') = 'array' then p->'instruments' else '[]' end) x limit 12) y where v is not null;
    r.instrument_other := case when 'Other' = any (r.instruments) then private.clean(p->>'instrument_other', 150) end;
    r.experience := private.clean(p->>'experience', 60);
    if r.instruments = '{}' or r.experience is null or ('Other' = any (r.instruments) and r.instrument_other is null) then raise exception 'Tell us your instrument and experience.' using errcode = 'P0400'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('partner' || r.email));
  -- The same person again, while we are still talking: one record, with the new answers on top.
  select * into o from public.partners where email = r.email and phone = r.phone and status in ('New', 'Contacted', 'In Discussion') order by created_at desc limit 1;
  if found then
    update public.partners set name = r.name, offer = r.offer, offer_other = r.offer_other, plays = r.plays, instruments = r.instruments, instrument_other = r.instrument_other, experience = r.experience,
      submitted_at = now(), submissions = submissions + 1, whatsapp_at = null,
      history = (jsonb_build_array(jsonb_build_object('at', o.submitted_at, 'name', o.name, 'offer', o.offer, 'offer_other', o.offer_other, 'plays', o.plays, 'instruments', o.instruments, 'instrument_other', o.instrument_other, 'experience', o.experience)) || history) #- '{10}'
    where id = o.id;
    return jsonb_build_object('id', o.id, 'code', o.code);
  end if;
  insert into public.partners (id, name, email, phone, offer, offer_other, plays, instruments, instrument_other, experience)
  values (v_id, r.name, r.email, r.phone, r.offer, r.offer_other, r.plays, r.instruments, r.instrument_other, r.experience) returning * into o;
  return jsonb_build_object('id', o.id, 'code', o.code);
end $$;
create function public.partner_whatsapp(p_id uuid) returns void language sql security definer set search_path = '' as
$$ update public.partners set whatsapp_at = now() where id = p_id and whatsapp_at is null $$;

-- ---------- Dashboard ----------
create function public.crm_partners() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.submitted_at desc), '[]') from (select p.*, (select l.code from public.leads l where not l.test and (l.email = p.email or l.phone = p.phone) order by l.created_at limit 1) as customer
    from public.partners p order by p.submitted_at desc limit 5000) x);
end $$;
create function public.crm_partner_save(p_id uuid, p_status text, p_notes text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p_status not in ('New', 'Contacted', 'In Discussion', 'Approved', 'Rejected') then raise exception 'Choose a status.' using errcode = 'P0400'; end if;
  update public.partners set status = p_status, notes = private.clean_text(p_notes, 5000) where id = p_id;
  if not found then raise exception 'This enquiry no longer exists.' using errcode = 'P0400'; end if;
end $$;
create function public.crm_partner_delete(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  perform private.need_admin();
  delete from public.partners where id = p_id returning code into c;
  if c is not null then insert into public.audit_log (actor, action) values (coalesce((select email from auth.users where id = auth.uid()), 'admin'), 'partner enquiry deleted: ' || c); end if;
end $$;
revoke execute on function private.visitor_limit(text, int, int), public.partner_submit(jsonb), public.partner_whatsapp(uuid), public.crm_partners(), public.crm_partner_save(uuid, text, text), public.crm_partner_delete(uuid) from public, anon, authenticated;
grant execute on function public.partner_submit(jsonb), public.partner_whatsapp(uuid) to anon, authenticated;
grant execute on function public.crm_partners(), public.crm_partner_save(uuid, text, text), public.crm_partner_delete(uuid) to authenticated;
