-- TARANA TALKS: the month a customer bought the product, chosen in the review form. Run once, after languages.sql.
-- Older reviews have none, and keep showing the month they were written.
alter table public.reviews add column bought date constraint reviews_bought check (bought = date_trunc('month', bought)::date);

/* Called by the form right after the words are saved. It works only while that review is still being sent, and only its sender knows the id. */
create function public.review_month(p_review uuid, p_month text) returns boolean language plpgsql security definer set search_path = '' as $$
declare m date;
begin
  if p_month is null or p_month !~ '^20\d\d-(0[1-9]|1[0-2])$' then return false; end if;
  m := (p_month || '-01')::date;
  if m > (now() at time zone 'Asia/Kolkata')::date or m < (now() - interval '10 years')::date then return false; end if;
  update public.reviews set bought = m where id = p_review and status = 'Draft';
  return found;
end $$;

/* For the dashboard: when this email really paid for this product, beside what the customer says. */
create function public.crm_review_orders() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_object_agg(r.id, x.paid), '{}') from public.reviews r, lateral (select min(o.paid_at) as paid from public.orders o
    where lower(o.customer_email) = r.email and o.paid_at is not null and not o.test and not o.archived and o.status in ('successful', 'partially_refunded')
      and (o.product_id = r.product_id or exists (select 1 from public.order_items i where i.order_id = o.id and i.product_id = r.product_id))) x
    where r.status in ('Pending', 'Approved', 'Hidden') and x.paid is not null);
end $$;

do $x$ declare d text := pg_get_functiondef('public.reviews_for(uuid)'::regprocedure); a text := '''verified'', verified, ''at'', created_at,'; begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'reviews_for'; end if;
  execute replace(d, a, '''verified'', verified, ''at'', created_at, ''bought'', to_char(bought, ''YYYY-MM''),');
end $x$;

revoke all on function public.review_month(uuid, text), public.crm_review_orders() from public, anon, authenticated;
grant execute on function public.review_month(uuid, text) to anon, authenticated, service_role;
grant execute on function public.crm_review_orders() to authenticated, service_role;
