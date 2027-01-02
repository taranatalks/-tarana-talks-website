-- TARANA TALKS: customer reviews with photos and videos. Run once, after fulfilment.sql.
-- Photos and videos only pass through here. The Google Sheet script moves each one to Google
-- Drive within minutes, and the copy here is then deleted, so storage does not fill up.
-- Visitors never touch these tables. They send reviews through the "shop" function, and read
-- approved ones through reviews_for(), which never returns an email address.

create sequence public.review_no;
create table public.reviews (
  id uuid primary key,
  code text not null unique default 'REV-' || lpad(nextval('public.review_no')::text, 5, '0'),
  product_type text not null check (product_type in ('ebooks', 'courses', 'liveClasses')),
  product_id uuid not null, product_title text not null,
  name text not null, place text, email text,
  rating int not null check (rating between 1 and 5), body text not null,
  -- Draft: files are still arriving. Deleted: the words, name, email and files are gone, only the row remains.
  status text not null default 'Draft' check (status in ('Draft', 'Pending', 'Approved', 'Hidden', 'Deleted')),
  verified boolean not null default false, -- a paid order with this email exists for this product
  reply text, consent_at timestamptz not null default now(), approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index reviews_public on public.reviews (product_id, created_at desc) where status = 'Approved';
create index reviews_updated on public.reviews (updated_at);

create table public.review_media (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  kind text not null check (kind in ('image', 'video')), mime text not null, bytes bigint not null, position int not null default 0,
  path text,           -- where it waits here. Empty once it is in Google Drive and the copy is deleted
  arrived boolean not null default false,
  drive_id text, shared boolean not null default false, -- shared: anyone with the link can view it
  attempts int not null default 0, error text,
  created_at timestamptz not null default now()
);
create index review_media_review on public.review_media (review_id);

do $$ declare t text; begin
  foreach t in array array['reviews', 'review_media'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "Admins read" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;
create trigger touch before update on public.reviews for each row execute function public.touch_updated_at();

-- A private waiting room. Nobody can read or list it; each upload needs its own signed address.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-inbox', 'review-inbox', false, 31457280, array['image/webp', 'image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime']);

/** Like clean(), but keeps line breaks. */
create function private.clean_text(v text, n int) returns text language sql immutable set search_path = '' as
$$ select nullif(left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(v, ''), '\r\n?', E'\n', 'g'), '[\x01-\x09\x0b-\x1f\x7f]', ' ', 'g'), '\n{3,}', E'\n\n', 'g'), E' \n'), n), '') $$;

-- Step 1: the words are saved, and each file gets a place to go.
create function public.shop_review_start(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare pr record; r public.reviews; m jsonb; n int := 0; v_id uuid := (p->>'id')::uuid; v_email text := lower(private.clean(p->>'email', 200)); room boolean; v_name text := private.clean(p->>'name', 60); v_body text := private.clean_text(p->>'body', 1500);
begin
  select * into pr from (select 'ebooks' as type, id, title from public.ebooks where status = 'published' union all select 'courses', id, title from public.courses where status = 'published' union all select 'liveClasses', id, title from public.live_classes where status = 'published') c where id = (p->>'product')::uuid;
  if not found then raise exception 'not found' using errcode = 'P0404'; end if;
  if v_name is null or v_email is null or v_body is null or length(v_body) < 10 or (p->>'rating')::int not between 1 and 5 then raise exception 'incomplete' using errcode = 'P0400'; end if;
  select * into r from public.reviews where id = v_id;
  if found and r.status <> 'Draft' then return jsonb_build_object('done', true); end if;
  if found then delete from public.review_media where review_id = v_id; end if;
  insert into public.reviews (id, product_type, product_id, product_title, name, place, email, rating, body, verified)
  values (v_id, pr.type, pr.id, pr.title, v_name, private.clean(p->>'place', 60), v_email, (p->>'rating')::int, v_body,
    exists (select 1 from public.orders o where o.product_id = pr.id and lower(o.customer_email) = v_email and o.paid_at is not null and not o.test and not o.archived and o.status in ('successful', 'partially_refunded')))
  on conflict (id) do update set name = excluded.name, place = excluded.place, email = excluded.email, rating = excluded.rating, body = excluded.body, verified = excluded.verified;
  -- If the Sheet has been switched off for long, words are still accepted but files wait outside.
  select coalesce(sum(bytes), 0) < 600 * 1024 * 1024 into room from public.review_media where path is not null;
  if room then
    for m in select * from jsonb_array_elements(coalesce(p->'media', '[]')) limit 5 loop
      if (m->>'mime') not in ('image/webp', 'image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime') or (m->>'bytes')::bigint not between 1 and 31457280 then raise exception 'file' using errcode = 'P0400'; end if;
      if m->>'mime' like 'video/%' and exists (select 1 from public.review_media where review_id = v_id and kind = 'video') then continue; end if;
      insert into public.review_media (review_id, kind, mime, bytes, position, path)
      values (v_id, split_part(m->>'mime', '/', 1), m->>'mime', (m->>'bytes')::bigint, n, v_id || '/' || gen_random_uuid() || '.' || case m->>'mime' when 'image/webp' then 'webp' when 'image/jpeg' then 'jpg' when 'video/webm' then 'webm' when 'video/quicktime' then 'mov' else 'mp4' end);
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('done', false, 'full', not room, 'media', (select coalesce(jsonb_agg(jsonb_build_object('path', path) order by position), '[]') from public.review_media where review_id = v_id));
end $$;

-- Step 2: only files that really arrived are kept.
create function public.shop_review_done(p_review uuid) returns boolean language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.reviews where id = p_review and status = 'Draft') then return exists (select 1 from public.reviews where id = p_review); end if;
  update public.review_media m set arrived = true, bytes = coalesce((o.metadata->>'size')::bigint, m.bytes) from storage.objects o where m.review_id = p_review and o.bucket_id = 'review-inbox' and o.name = m.path;
  delete from public.review_media where review_id = p_review and not arrived;
  update public.reviews set status = 'Pending' where id = p_review;
  return true;
end $$;

create function private.review_set(p_id uuid, p_status text, p_reply text) returns void language plpgsql set search_path = '' as $$
begin
  if p_status not in ('Pending', 'Approved', 'Hidden') then raise exception 'Choose Pending, Approved or Hidden.' using errcode = 'P0400'; end if;
  update public.reviews set status = p_status, reply = private.clean_text(p_reply, 1000), approved_at = case when p_status = 'Approved' then coalesce(approved_at, now()) end where id = p_id and status not in ('Draft', 'Deleted');
  if not found then raise exception 'This review no longer exists.' using errcode = 'P0400'; end if;
end $$;

-- The Google Sheet: takes edits and results, and hands over rows and files to move, share or delete.
create function public.shop_review_sync(p_since timestamptz, p_push jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare r jsonb; problems jsonb := '[]';
begin
  for r in select * from jsonb_array_elements(coalesce(p_push->'reviews', '[]')) loop
    begin perform private.review_set((r->>'id')::uuid, r->>'status', r->>'reply');
    exception when others then problems := problems || jsonb_build_object('id', r->>'id', 'message', case when sqlstate = 'P0400' then sqlerrm else 'Check the status in this row.' end); end;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_push->'filed', '[]')) loop
    if r->>'job' = 'store' and r ? 'drive_id' then update public.review_media set drive_id = r->>'drive_id', error = null, attempts = 0 where id = (r->>'id')::uuid and drive_id is null;
    elsif r->>'job' = 'share' and r ? 'shared' then update public.review_media set shared = (r->>'shared')::boolean, error = null, attempts = 0 where id = (r->>'id')::uuid;
    elsif r->>'job' = 'trash' and not r ? 'error' then delete from public.review_media where id = (r->>'id')::uuid; continue;
    else update public.review_media set attempts = attempts + case when r->>'error' ~* 'permission to call|authori[sz]ation' then 0 else 1 end, -- a missing Google permission is tried until it is given
      error = private.clean(r->>'error', 200) where id = (r->>'id')::uuid; end if;
    update public.reviews set updated_at = now() where id = (select review_id from public.review_media where id = (r->>'id')::uuid);
  end loop;
  return jsonb_build_object('problems', problems,
    'reviews', (select coalesce(jsonb_agg(to_jsonb(v) || jsonb_build_object('media', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'drive_id', drive_id, 'error', error) order by position), '[]') from public.review_media where review_id = v.id)) order by v.created_at), '[]') from public.reviews v where v.status <> 'Draft' and v.updated_at >= p_since),
    'store', (select coalesce(jsonb_agg(x), '[]') from (select m.id, m.path, m.mime, v.code || '-' || (m.position + 1) as name, v.product_title as folder from public.review_media m join public.reviews v on v.id = m.review_id where m.arrived and m.drive_id is null and m.attempts < 8 and v.status not in ('Draft', 'Deleted') order by m.created_at limit 4) x),
    'share', (select coalesce(jsonb_agg(x), '[]') from (select m.id, m.drive_id, v.status = 'Approved' as shared from public.review_media m join public.reviews v on v.id = m.review_id where m.drive_id is not null and m.attempts < 8 and v.status <> 'Deleted' and m.shared <> (v.status = 'Approved') limit 20) x),
    'trash', (select coalesce(jsonb_agg(x), '[]') from (select m.id, m.drive_id from public.review_media m join public.reviews v on v.id = m.review_id where v.status = 'Deleted' and m.drive_id is not null and m.attempts < 8 limit 20) x));
end $$;

/** Copies that are no longer needed: already in Drive, from a deleted review, or never finished. */
create function public.shop_review_leftovers() returns jsonb language plpgsql set search_path = '' as $$
begin
  delete from public.reviews where status = 'Draft' and created_at < now() - interval '1 day';
  return (select coalesce(jsonb_agg(name), '[]') from (select o.name from storage.objects o where o.bucket_id = 'review-inbox' and (
    exists (select 1 from public.review_media m join public.reviews v on v.id = m.review_id where m.path = o.name and (m.drive_id is not null or v.status = 'Deleted'))
    or (o.created_at < now() - interval '1 day' and not exists (select 1 from public.review_media m where m.path = o.name))) limit 100) x);
end $$;
create function public.shop_review_cleared(p_paths jsonb) returns void language plpgsql set search_path = '' as $$
begin
  delete from public.review_media m using public.reviews v where v.id = m.review_id and v.status = 'Deleted' and m.drive_id is null and m.path in (select jsonb_array_elements_text(p_paths));
  update public.review_media set path = null where path in (select jsonb_array_elements_text(p_paths));
end $$;

-- What visitors see on a product page.
create function public.reviews_for(p_product uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (select * from public.reviews where product_id = p_product and status = 'Approved')
  select jsonb_build_object('count', (select count(*) from a), 'average', (select round(avg(rating), 1) from a),
    'stars', (select jsonb_build_array(count(*) filter (where rating = 5), count(*) filter (where rating = 4), count(*) filter (where rating = 3), count(*) filter (where rating = 2), count(*) filter (where rating = 1)) from a),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'place', place, 'rating', rating, 'body', body, 'reply', reply, 'verified', verified, 'at', created_at,
      'media', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'drive', m.drive_id) order by m.position), '[]') from public.review_media m where m.review_id = x.id and m.shared)) order by created_at desc), '[]') from (select * from a order by created_at desc limit 100) x)) $$;

create function public.crm_review_set(p_id uuid, p_status text, p_reply text) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_admin(); perform private.review_set(p_id, p_status, p_reply); end $$;
-- For a customer who asks to be removed. The Drive files go to the bin on the next Sheet update.
create function public.crm_review_delete(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  update public.reviews set status = 'Deleted', name = 'Deleted', place = null, email = null, body = '-', reply = null, approved_at = null where id = p_id;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'shop\_review\_%' or p.proname like 'crm\_review\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname like 'crm\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
revoke execute on function public.reviews_for(uuid) from public;
grant execute on function public.reviews_for(uuid) to anon, authenticated, service_role;
revoke all on function private.clean_text(text, int), private.review_set(uuid, text, text) from public, anon, authenticated;
grant execute on function private.clean_text(text, int), private.review_set(uuid, text, text) to service_role;
grant usage on sequence public.review_no to service_role;
