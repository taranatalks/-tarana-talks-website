-- eBOOKS IN ENGLISH AND HINDI. Run once, after combos.sql.
-- Each eBook keeps, in its private delivery settings:
--   data.languages = { "en": { "on", "drive_link", "preview_link", "instructions" }, "hi": { ... } }
-- A language is sold when it is on and has its own link. The website learns only which ones are sold, never a link.
-- The language is kept on the order when it is made and cannot change afterwards. An eBook without `languages` works as before.

alter table public.orders add column language text constraint orders_language check (language in ('en', 'hi'));
alter table public.order_items add column language text constraint items_language check (language in ('en', 'hi'));
alter table public.deliveries add column language text constraint deliveries_language check (language in ('en', 'hi'));

create function private.language_name(p text) returns text language sql immutable set search_path = '' as $$ select case p when 'en' then 'English' when 'hi' then 'Hindi' end $$;
create function private.languages(d jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(k order by k), '{}') from unnest(array['en', 'hi']) k where (d->'languages'->k->>'on')::boolean and d->'languages'->k->>'drive_link' ~* '^https://' $$;
/* Why this version cannot be delivered, or null when it can. An order from before languages existed gets the English one, or the only one. */
create function private.version_gap(d jsonb, p_lang text) returns text language sql immutable set search_path = '' as $$
  select case when not coalesce(d, '{}') ? 'languages' then case when coalesce(d->>'drive_link', '') !~* '^https://' then 'No Google Drive link is set for this product.' end
    when p_lang is null then case when cardinality(private.languages(d)) = 0 then 'No language of this eBook is switched on with its Google Drive link.' end
    when not coalesce((d->'languages'->p_lang->>'on')::boolean, false) then private.language_name(p_lang) || ' is switched off for this eBook. Switch it on in its delivery settings, then send the email.'
    when not p_lang = any (private.languages(d)) then 'No ' || private.language_name(p_lang) || ' Google Drive link is set for this eBook.' end $$;
/* The delivery settings of one version only. The other version's link is never part of the answer. */
create function private.version(d jsonb, p_lang text) returns jsonb language sql immutable set search_path = '' as $$
  select case when not coalesce(d, '{}') ? 'languages' then d
    when private.version_gap(d, p_lang) is not null then d - 'languages' - 'drive_link' - 'extra_links'
    else (d - 'languages' - 'drive_link') || jsonb_build_object('drive_link', v->>'drive_link') || case when btrim(coalesce(v->>'instructions', '')) <> '' then jsonb_build_object('instructions', v->>'instructions') else '{}' end end
  from (select d->'languages'->coalesce(p_lang, (private.languages(d))[1]) as v) x $$;
create function private.deliverable(d jsonb) returns boolean language sql immutable set search_path = '' as $$ select private.version_gap(d, null) is null $$;
/* Every link of every version, only for checking that customers can open them. */
create function private.all_links(d jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when coalesce(d, '{}') ? 'languages' then (select coalesce(jsonb_agg(distinct l), '[]') from (select jsonb_build_object('url', u) as l from (
      select d->'languages'->k->>'drive_link' as u from unnest(private.languages(d)) k union all select btrim(e->>'url') from jsonb_array_elements(coalesce(d->'extra_links', '[]')) e) y where u ~* '^https://') z)
    else private.links_of(d, '') end $$;

/* For the website: the languages on sale, and their free preview when there is one. No delivery links. */
create function public.ebook_languages() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.id, x.list), '{}') from public.ebooks e join public.fulfilment_settings s on s.id = e.id,
    lateral (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', k, 'preview', case when s.data->'languages'->k->>'preview_link' ~* '^https://' then s.data->'languages'->k->>'preview_link' end)) order by k) as list from unnest(private.languages(s.data)) k) x
  where x.list is not null and (e.status = 'published' or public.is_admin()) $$;

create function private.keep_language() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.language is not null and new.language is distinct from old.language then raise exception 'The language of an order cannot be changed.' using errcode = 'P0400'; end if;
  return new;
end $$;
create trigger keep_language before update of language on public.orders for each row execute function private.keep_language();

/* The links of an order that is not a combo, for the dashboard. */
create function public.crm_order_links(p_order uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need_admin();
  return (select coalesce(jsonb_agg(case when n = 1 then l || jsonb_build_object('label', 'Google Drive' || coalesce(', ' || private.language_name(o.language), '')) else l end order by n), '[]')
    from public.orders o join public.fulfilment_settings s on s.id = o.product_id, jsonb_array_elements(private.links_of(private.version(s.data, o.language), '')) with ordinality x (l, n) where o.id = p_order);
end $$;

-- ---------- Small changes to existing functions ----------
create function pg_temp.p(f text, variadic r text[]) returns void language plpgsql as $f$
declare d text; i int; begin
  select pg_get_functiondef(p.oid) into strict d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname || '.' || p.proname = f;
  for i in 1..array_length(r, 1) / 2 loop
    if (length(d) - length(replace(d, r[2*i-1], ''))) / length(r[2*i-1]) <> 1 then raise exception 'no single match: % %', f, i; end if;
    d := replace(d, r[2*i-1], r[2*i]);
  end loop;
  execute d;
end $f$;

-- The website may ask only for a language that is on sale at this moment.
select pg_temp.p('public.shop_checkout',
$a$v_visitor uuid := (p->>'visitor')::uuid;$a$, $a$v_visitor uuid := (p->>'visitor')::uuid; v_lang text := a->>'language'; v_sold text[]; v_data jsonb;$a$,
$a$  v_lead := private.find_lead($a$, $a$  if pr.type = 'ebooks' then
    select data into v_data from public.fulfilment_settings where id = pr.id;
    v_sold := private.languages(v_data);
    if not coalesce(v_data, '{}') ? 'languages' then v_lang := null;
    else
      if v_lang is null and cardinality(v_sold) = 1 then v_lang := v_sold[1]; end if;
      if v_lang is null or not v_lang = any (v_sold) then raise exception 'language' using errcode = 'P0404'; end if;
    end if;
  elsif pr.type = 'combos' then
    v_sold := private.combo_languages(pr.id);
    if cardinality(v_sold) > 1 and (v_lang is null or not v_lang = any (v_sold)) then raise exception 'language' using errcode = 'P0404'; end if;
    if cardinality(v_sold) < 2 then v_lang := v_sold[1]; end if;
  else v_lang := null; end if;

  v_lead := private.find_lead($a$,
$a$utm_source, utm_medium, utm_campaign)
  values ($a$, $a$utm_source, utm_medium, utm_campaign, language)
  values ($a$,
$a$private.clean(a->>'utm_campaign', 200))
  returning$a$, $a$private.clean(a->>'utm_campaign', 200), v_lang)
  returning$a$);
/* Both languages when an eBook in the combo is sold in both. One when every eBook has the same one. None otherwise. */
create function private.combo_languages(p_combo uuid) returns text[] language sql stable set search_path = '' as $$
  with x as (select private.languages(s.data) as l from public.combos c, unnest(c.product_ids) u join public.ebooks e on e.id = u join public.fulfilment_settings s on s.id = e.id where c.id = p_combo)
  select case when exists (select 1 from x where cardinality(l) = 2) then array['en', 'hi'] when (select count(distinct l) from x where cardinality(l) = 1) = 1 then (select l from x where cardinality(l) = 1 limit 1) else '{}' end $$;
select pg_temp.p('private.keep_items',
$a$product_title, price)$a$, $a$product_title, price, language)$a$,
$a$coalesce(g.price, 0) from$a$, $a$coalesce(g.price, 0), case when g.type = 'ebooks' then (select case when o.language = any (private.languages(s.data)) then o.language else (private.languages(s.data))[1] end from public.fulfilment_settings s, public.orders o where s.id = g.id and o.id = p_order) end from$a$);
select pg_temp.p('private.combo_lines',
$a$product_title as title, price from$a$, $a$product_title as title, price, language from$a$,
$a$g.title, g.price from$a$, $a$g.title, g.price, null from$a$,
$a$coalesce(g.title, i.title), i.price$a$, $a$coalesce(g.title, i.title) || coalesce(' (' || private.language_name(i.language) || ')', ''), i.price$a$,
$a$private.links_of(s.data, i.title)$a$, $a$private.links_of(private.version(s.data, i.language), i.title)$a$,
$a$nullif(btrim(s.data->>'instructions'), '')$a$, $a$nullif(btrim(private.version(s.data, i.language)->>'instructions'), '')$a$);
select pg_temp.p('public.delivery_on',
$a$enabled and data->>'drive_link' ~* '^https://')$a$, $a$enabled and private.deliverable(data))$a$,
$a$s.enabled and s.data->>'drive_link' ~* '^https://')$a$, $a$s.enabled and private.deliverable(s.data))$a$);
select pg_temp.p('private.fulfil',
$a$ok boolean; why text;$a$, $a$ok boolean; why text; stuck boolean := false;$a$,
$a$case when o.product_type = 'combos' then 'Failed'$a$, $a$case when o.product_type = 'combos' or stuck then 'Failed'$a$, -- a paid version that cannot be sent must be noticed
$a$coalesce(s.enabled, false) and jsonb_array_length(private.links_of(s.data, '')) > 0;$a$, $a$coalesce(s.enabled, false) and private.version_gap(s.data, o.language) is null;$a$,
$a$case when s.enabled then 'No Google Drive link is set for this product.'$a$, $a$case when s.enabled then private.version_gap(s.data, o.language)$a$,
$a$  if exists (select 1 from public.emails where order_id = o.id and status <> 'Cancelled')$a$, $a$  if ok is false and o.product_type = 'ebooks' and s.enabled and s.data ? 'languages' then stuck := true; end if;
  update public.deliveries set language = o.language where order_id = o.id and language is distinct from o.language;
  if exists (select 1 from public.emails where order_id = o.id and status <> 'Cancelled')$a$);
select pg_temp.p('private.claim_mail',
$a$jsonb_array_length(c->'links') = 0 then why := 'No Google Drive link is set for this product.';$a$, $a$jsonb_array_length(c->'links') = 0 then why := coalesce(private.version_gap((select data from public.fulfilment_settings where id = o.product_id), o.language), 'No Google Drive link is set for this product.');$a$);
select pg_temp.p('private.compose',
$a$    links := private.links_of(d, title);$a$, $a$    if d ? 'languages' then lang := private.language_name(o.language); end if;
    d := private.version(d, o.language);
    links := private.links_of(d, title);$a$,
$a$title text := o.product_title;$a$, $a$title text := o.product_title; lang text;$a$,
$a$    subj := coalesce(nullif(btrim(d->>'subject'), ''), 'Your ' || title || ' is ready');$a$, $a$    subj := coalesce(nullif(btrim(d->>'subject'), '') || case when lang is not null and position(lower(lang) in lower(d->>'subject')) = 0 then ' (' || lang || ')' else '' end, 'Your ' || title || coalesce(' – ' || lang || ' Version Is Ready!', ' is ready'));$a$,
$a$private.m_box('Your order', private.m_row('Product', title) ||$a$, $a$private.m_box('Your order', private.m_row('Product', title) || private.m_row('Language', lang) ||$a$,
$a$E',\n\n' || intro || E'\n\n' || (select coalesce(string_agg((l->>'label')$a$, $a$E',\n\n' || intro || coalesce(E'\n\nLanguage: ' || lang, '') || E'\n\n' || (select coalesce(string_agg((l->>'label')$a$);
select pg_temp.p('private.direct_save',
$a$v_lead uuid; v_phone$a$, $a$v_lead uuid; v_lang text := p->>'language'; v_sold text[]; v_phone$a$,
$a$  select id, class_id::text into v_batch$a$, $a$  -- In the Sheet the language is typed after the name, as in "Alankaar eBook (Hindi)".
  if p->>'product' is null and p->>'product_title' ~* '\((english|hindi)\)\s*$' then
    v_lang := case when p->>'product_title' ~* '\(hindi\)\s*$' then 'hi' else 'en' end;
    p := p || jsonb_build_object('product_title', regexp_replace(p->>'product_title', '\s*\((english|hindi)\)\s*$', '', 'i'));
  end if;
  select id, class_id::text into v_batch$a$,
$a$  v_lead := private.find_lead($a$, $a$  v_sold := case pr.type when 'ebooks' then private.languages((select data from public.fulfilment_settings where id = pr.id)) when 'combos' then private.combo_languages(pr.id) else '{}' end;
  if cardinality(v_sold) > 1 and (v_lang is null or not v_lang = any (v_sold)) then raise exception 'Choose English or Hindi for this product. In the Sheet, type it after the name, for example: % (Hindi)', pr.title using errcode = 'P0400'; end if;
  if cardinality(v_sold) < 2 then v_lang := v_sold[1]; end if;
  v_lead := private.find_lead($a$,
$a$notes, created_at)$a$, $a$notes, created_at, language)$a$,
$a$1000), v_at) returning$a$, $a$1000), v_at, v_lang) returning$a$);
select pg_temp.p('private.check_settings',
$a$declare u text;$a$, $a$declare u text; k text;$a$,
$a$jsonb_array_elements(coalesce(new.data->'extra_links', '[]')) e loop$a$, $a$jsonb_array_elements(coalesce(new.data->'extra_links', '[]')) e
    union all select v from jsonb_each(coalesce(new.data->'languages', '{}')) l, lateral (values (l.value->>'drive_link'), (l.value->>'preview_link')) x (v) loop$a$,
$a$  if tg_op = 'INSERT' or$a$, $a$  foreach k in array array['en', 'hi'] loop
    if (new.data->'languages'->k->>'on')::boolean and not k = any (private.languages(new.data)) and exists (select 1 from public.ebooks where id = new.id and status = 'published') then
      raise exception 'Add the % Google Drive link, or switch % off.', private.language_name(k), private.language_name(k) using errcode = 'P0400';
    end if;
  end loop;
  if tg_op = 'INSERT' or$a$);
select pg_temp.p('public.crm_email_preview',
$a$  return private.compose($a$, $a$  if p_kind = 'ebooks' then o.language := coalesce(p_data->>'preview_language', (private.languages(p_data))[1]); end if;
  return private.compose($a$);
select pg_temp.p('public.crm_send_email',
$a$not exists (select 1 from public.fulfilment_settings where id = o.product_id and enabled and data->>'drive_link' ~* '^https://') then raise exception '%', coalesce(v_why, $a$, $a$not exists (select 1 from public.fulfilment_settings where id = o.product_id and enabled and private.version_gap(data, o.language) is null) then raise exception '%', coalesce((select private.version_gap(data, o.language) from public.fulfilment_settings where id = o.product_id and enabled), v_why, $a$);
do $x$ declare d text := pg_get_functiondef('public.crm_fulfilment'::regproc); a int; b int; begin
  a := position('else (select coalesce(jsonb_agg(jsonb_build_object(''label'', l' in d); b := position('where u <> '''') end' in d);
  if a = 0 or b < a then raise exception 'crm_fulfilment'; end if;
  execute replace(left(d, a - 1) || 'else public.crm_order_links(o.id) end' || substr(d, b + length('where u <> '''') end')), '''title'', o.product_title,', '''title'', o.product_title, ''language'', o.language,');
end $x$;
select pg_temp.p('public.crm_transactions',
$a$jsonb_agg(product_title order by position)$a$, $a$jsonb_agg(product_title || case language when 'en' then ' (English)' when 'hi' then ' (Hindi)' else '' end order by position)$a$);
select pg_temp.p('public.catalogue',
$a$    'courses', ($a$, $a$    'languages', public.ebook_languages(),
    'courses', ($a$);
-- Sheets with the newer script have a column for it. In older ones the language stands after the product name.
select pg_temp.p('private.sheet_title',
$a$select p_title ||$a$, $a$select p_title || coalesce((select ' (' || private.language_name(language) || ')' from public.orders where id = p_order and product_type = 'ebooks' and language is not null and coalesce((select value from private.settings where key = 'sheet_version'), '0')::int < 5), '') ||$a$,
$a$string_agg(product_title, ' + '$a$, $a$string_agg(product_title || coalesce(' (' || private.language_name(language) || ')', ''), ' + '$a$);
do $x$ declare d text := pg_get_functiondef('public.shop_sync'::regproc); begin
  if (length(d) - length(replace(d, 'private.links_of(s.data, '''')', ''))) / length('private.links_of(s.data, '''')') <> 2 then raise exception 'shop_sync'; end if;
  execute replace(d, 'private.links_of(s.data, '''')', 'private.all_links(s.data)');
end $x$;

-- Today's eBooks are the English ones. They keep their link and everything else.
update public.fulfilment_settings s set data = s.data || jsonb_build_object('languages', jsonb_build_object('en', jsonb_build_object('on', true, 'drive_link', s.data->>'drive_link')))
  from public.ebooks e where e.id = s.id and s.data->>'drive_link' ~* '^https://' and not s.data ? 'languages';

revoke all on function private.language_name(text), private.languages(jsonb), private.version_gap(jsonb, text), private.version(jsonb, text), private.deliverable(jsonb), private.all_links(jsonb), private.keep_language(), private.combo_languages(uuid) from public, anon, authenticated;
grant execute on function private.language_name(text), private.languages(jsonb), private.version_gap(jsonb, text), private.version(jsonb, text), private.deliverable(jsonb), private.all_links(jsonb), private.keep_language(), private.combo_languages(uuid) to service_role;
revoke all on function public.ebook_languages(), public.crm_order_links(uuid) from public, anon, authenticated;
grant execute on function public.ebook_languages() to anon, authenticated, service_role;
grant execute on function public.crm_order_links(uuid) to authenticated, service_role;
