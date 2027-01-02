-- TARANA TALKS: the star rating on every product card, and reviews without an email. Run once, after certificates-2.sql.

/* The average and number of approved reviews for each product that has any. Shown to everyone. */
create function public.review_scores() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(product_id, jsonb_build_object('average', average, 'count', n)), '{}') from (select product_id, round(avg(rating), 1) as average, count(*) as n from public.reviews where status = 'Approved' group by product_id) x $$;

/* For the dashboard: the paid order behind each review, found by its email, or else by the same name. `others` counts other customers with that name. */
create function public.crm_review_matches() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_object_agg(r.id, jsonb_build_object('by', x.by, 'paid', x.paid_at, 'code', x.code, 'others', x.people - 1)), '{}') from public.reviews r, lateral (
    select o.paid_at, o.code, case when lower(o.customer_email) = r.email then 'email' else 'name' end as by, (select count(distinct coalesce(lower(z.customer_email), z.customer_phone)) from public.orders z where z.paid_at is not null and not z.test and not z.archived
      and lower(regexp_replace(btrim(z.customer_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(r.name), '\s+', ' ', 'g')) and (z.product_id = r.product_id or exists (select 1 from public.order_items i where i.order_id = z.id and i.product_id = r.product_id))) as people
    from public.orders o where o.paid_at is not null and not o.test and not o.archived and o.status in ('successful', 'partially_refunded')
      and (o.product_id = r.product_id or exists (select 1 from public.order_items i where i.order_id = o.id and i.product_id = r.product_id))
      and (lower(o.customer_email) = r.email or lower(regexp_replace(btrim(o.customer_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(r.name), '\s+', ' ', 'g')))
    order by (lower(o.customer_email) = r.email) desc nulls last, o.paid_at limit 1) x where r.status in ('Pending', 'Approved', 'Hidden'));
end $$;
/* The "Verified buyer" mark, given by hand once the owner has checked a review that was matched by name. Never without a paid order. */
create function public.crm_review_verify(p_id uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p_on and not (public.crm_review_matches() ? p_id::text) then raise exception 'No paid order was found for this review.' using errcode = 'P0400'; end if;
  update public.reviews set verified = p_on where id = p_id and status in ('Pending', 'Approved', 'Hidden');
end $$;

do $x$ declare d text; a text; begin
  d := pg_get_functiondef('public.catalogue()'::regprocedure); a := '''languages'', public.ebook_languages(),'; if position(a in d) = 0 then raise exception 'catalogue'; end if;
  execute replace(d, a, a || ' ''ratings'', public.review_scores(),');
  -- The form sends this address when the customer leaves the email empty. It can never belong to anyone. Nothing is stored for it.
  d := pg_get_functiondef('public.shop_review_start(jsonb)'::regprocedure); a := 'v_email text := lower(private.clean(p->>''email'', 200));'; if position(a in d) = 0 then raise exception 'start'; end if;
  d := replace(d, a, 'v_email text := nullif(lower(private.clean(p->>''email'', 200)), ''no-email@review.invalid'');');
  a := 'v_name is null or v_email is null or'; if position(a in d) = 0 then raise exception 'start 2'; end if;
  d := replace(d, a, 'v_name is null or');
  execute d;
end $x$;

revoke all on function public.review_scores(), public.crm_review_matches(), public.crm_review_verify(uuid, boolean) from public, anon, authenticated;
grant execute on function public.review_scores() to anon, authenticated, service_role;
grant execute on function public.crm_review_matches(), public.crm_review_verify(uuid, boolean) to authenticated, service_role;
