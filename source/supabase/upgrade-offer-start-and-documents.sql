-- TARANA TALKS: offers with a start, and a place for the business certificate.
-- Only for a database made before these were part of schema.sql and crm.sql. Run once,
-- after upgrade-offers-and-pages.sql.

-- ---------- Offer start ----------
do $$ declare t text; begin
  foreach t in array array['ebooks', 'courses', 'batches'] loop
    execute format('alter table public.%I add column offer_starts_at timestamptz', t);
    execute format('alter table public.%I add constraint %I check (offer_starts_at is null or offer_ends_at is null or offer_ends_at > offer_starts_at)', t, t || '_offer_dates');
  end loop;
end $$;
-- The one rule for what a customer pays. The regular price applies before the start and after the end.
create function public.price_at(p_price numeric, p_on boolean, p_offer numeric, p_starts timestamptz, p_ends timestamptz) returns numeric language sql stable set search_path = '' as
$$ select case when p_starts is null or p_starts <= now() then public.price_now(p_price, p_on, p_offer, p_ends) else p_price end $$;
grant execute on function public.price_at(numeric, boolean, numeric, timestamptz, timestamptz) to anon, authenticated, service_role;

create or replace function pg_temp.edit(f regprocedure, a text, b text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(f);
begin
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'Expected one match in %: %', f, left(a, 60); end if;
  execute replace(d, a, b);
end $f$;
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'public.price_now(b.price, b.offer_on, b.offer_price, b.offer_ends_at)', 'public.price_at(b.price, b.offer_on, b.offer_price, b.offer_starts_at, b.offer_ends_at)');
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'public.price_now(price, offer_on, offer_price, offer_ends_at) as price', 'public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at) as price');
select pg_temp.edit('public.shop_checkout(jsonb,boolean,boolean)', 'public.price_now(price, offer_on, offer_price, offer_ends_at),', 'public.price_at(price, offer_on, offer_price, offer_starts_at, offer_ends_at),');

-- ---------- Documents ----------
-- Only for files meant to be seen by customers, such as a registration certificate.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('documents', 'documents', true, 10485760, array['application/pdf']);
create policy "Admins read documents" on storage.objects for select to authenticated using (bucket_id = 'documents' and (select public.is_admin()));
create policy "Admins add documents" on storage.objects for insert to authenticated with check (bucket_id = 'documents' and (select public.is_admin()));
create policy "Admins delete documents" on storage.objects for delete to authenticated using (bucket_id = 'documents' and (select public.is_admin()));
