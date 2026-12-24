-- TARANA TALKS: offers that repeat.
-- Only for a database made before this was part of schema.sql and crm.sql. Run once,
-- after upgrade-offer-start-and-documents.sql.

-- ---------- Repeating offers ----------
-- A repeating offer runs for its own length, stops for the break, then runs again. During the
-- break the original price really applies, so the countdown always tells customers the truth.
do $$ declare t text; begin
  foreach t in array array['ebooks', 'courses', 'batches'] loop
    execute format('alter table public.%I add column offer_loop boolean not null default false, add column offer_gap integer not null default 24', t);
    execute format('alter table public.%I add constraint %I check (offer_gap between 6 and 720)', t, t || '_offer_gap');
    execute format('alter table public.%I add constraint %I check (not offer_loop or (offer_starts_at is not null and offer_ends_at is not null))', t, t || '_offer_loop');
  end loop;
end $$;
create function public.price_at(p_price numeric, p_on boolean, p_offer numeric, p_starts timestamptz, p_ends timestamptz, p_loop boolean, p_gap integer) returns numeric language sql stable set search_path = '' as
$$ select case
  when p_loop and p_starts <= now() and p_ends > p_starts then
    case when mod(extract(epoch from now() - p_starts), extract(epoch from p_ends - p_starts) + p_gap * 3600) < extract(epoch from p_ends - p_starts)
      then public.price_now(p_price, p_on, p_offer, null) else p_price end
  else public.price_at(p_price, p_on, p_offer, p_starts, p_ends) end $$;
grant execute on function public.price_at(numeric, boolean, numeric, timestamptz, timestamptz, boolean, integer) to anon, authenticated, service_role;

create or replace function pg_temp.edit(f regprocedure, a text, b text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(f);
begin
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'Expected one match in %: %', f, left(a, 60); end if;
  execute replace(d, a, b);
end $f$;
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'public.price_at(b.price, b.offer_on, b.offer_price, b.offer_starts_at, b.offer_ends_at)', 'public.price_at(b.price, b.offer_on, b.offer_price, b.offer_starts_at, b.offer_ends_at, b.offer_loop, b.offer_gap)');
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at) as price', 'public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap) as price');
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at),', 'public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at, offer_loop, offer_gap),');
