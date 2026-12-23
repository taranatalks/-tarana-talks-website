-- TARANA TALKS: timed offers, and the editable founder page, payment help and tribute.
-- Only for a database made before these were part of schema.sql and crm.sql. Run once.

-- ---------- Offers ----------
-- price is the regular price. While an offer runs, customers pay offer_price.
do $$ declare t text; begin
  foreach t in array array['ebooks', 'courses', 'batches'] loop
    execute format('alter table public.%I add column offer_on boolean not null default false, add column offer_price public.money_amount, add column offer_ends_at timestamptz, add column offer_timer boolean not null default true', t);
    execute format('alter table public.%I add constraint %I check (not offer_on or (offer_price is not null and price is not null and offer_price < price))', t, t || '_offer_is_lower');
  end loop;
end $$;

create function public.price_now(p_price numeric, p_on boolean, p_offer numeric, p_ends timestamptz) returns numeric language sql stable set search_path = '' as
$$ select case when p_on and p_offer is not null and (p_ends is null or p_ends > now()) then p_offer else p_price end $$;
-- The website counts down by this clock, so a wrong clock on a phone changes nothing.
create function public.server_now() returns timestamptz language sql stable set search_path = '' as $$ select now() $$;
grant execute on function public.price_now(numeric, boolean, numeric, timestamptz), public.server_now() to anon, authenticated, service_role;

create or replace function pg_temp.edit(f regprocedure, a text, b text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(f);
begin
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'Expected one match in %: %', f, left(a, 60); end if;
  execute replace(d, a, b);
end $f$;
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'b.price::numeric as price, b.original_price::numeric as original,', 'public.price_now(b.price, b.offer_on, b.offer_price, b.offer_ends_at) as price, b.price::numeric as original,');
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'null::uuid as batch, title, price::numeric, original_price::numeric as original,', 'null::uuid as batch, title, public.price_now(price, offer_on, offer_price, offer_ends_at) as price, price::numeric as original,');
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', '''courses'', id, null, title, price::numeric, original_price::numeric,', '''courses'', id, null, title, public.price_now(price, offer_on, offer_price, offer_ends_at), price::numeric,');

-- ---------- Editable pages ----------
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null,
  photo_id uuid references public.media (id) on delete set null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.pages for each row execute function public.touch_updated_at();
alter table public.pages enable row level security;
revoke all on public.pages from anon, authenticated;
grant select on public.pages to anon, authenticated;
grant insert, update on public.pages to authenticated;
grant all on public.pages to service_role;
create policy "Public reads" on public.pages for select to anon, authenticated using (true);
create policy "Admins add" on public.pages for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change" on public.pages for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
