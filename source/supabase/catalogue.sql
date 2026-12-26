-- TARANA TALKS: the public catalogue in one answer, instead of one request for each table.
-- It runs with the visitor's own rights, so the row rules decide what is in it: published records only. Run once.
create function public.catalogue() returns json language sql stable security invoker set search_path = '' as $$
  select json_build_object(
    'categories', (select coalesce(json_agg(t order by t.id), '[]') from public.categories t),
    'instructors', (select coalesce(json_agg(t order by t.id), '[]') from public.instructors t),
    'ebooks', (select coalesce(json_agg(t order by t.id), '[]') from public.ebooks t),
    'courses', (select coalesce(json_agg(t order by t.id), '[]') from public.courses t),
    'live_classes', (select coalesce(json_agg(t order by t.id), '[]') from public.live_classes t),
    'batches', (select coalesce(json_agg(t order by t.id), '[]') from public.batches t),
    'pages', (select coalesce(json_agg(t order by t.id), '[]') from public.pages t),
    'media', (select coalesce(json_agg(t order by t.id), '[]') from public.media t)) $$;
revoke all on function public.catalogue() from public;
grant execute on function public.catalogue() to anon, authenticated, service_role;
