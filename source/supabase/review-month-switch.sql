-- TARANA TALKS: the on/off switch for the month question in the review form. Run once, after review-month.sql. On until it is switched off.

/* For the dashboard: says whether the month is asked, and changes it when p_on is given. */
create function public.crm_review_month(p_on boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin();
  if p_on is not null then insert into private.settings values ('review_month', p_on::text) on conflict (key) do update set value = excluded.value; end if;
  return coalesce((select value from private.settings where key = 'review_month'), 'true') = 'true';
end $$;

do $x$ declare d text := pg_get_functiondef('public.reviews_for(uuid)'::regprocedure); a text := 'jsonb_build_object(''count'', (select count(*) from a),'; begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'reviews_for'; end if;
  execute replace(d, a, 'jsonb_build_object(''ask_month'', coalesce((select value from private.settings where key = ''review_month''), ''true'') = ''true'', ''count'', (select count(*) from a),');
end $x$;

revoke all on function public.crm_review_month(boolean) from public, anon, authenticated;
grant execute on function public.crm_review_month(boolean) to authenticated, service_role;
