-- TARANA TALKS: breaks of any whole number of hours, or none.
-- Only for a database made before this was part of schema.sql. Run once,
-- after upgrade-repeating-offers.sql.
do $$ declare t text; begin
  foreach t in array array['ebooks', 'courses', 'batches'] loop
    execute format('alter table public.%I drop constraint %I, add constraint %I check (offer_gap between 0 and 720)', t, t || '_offer_gap', t || '_offer_gap');
  end loop;
end $$;

-- Looping offers have no break: the next round starts the moment one ends.
alter table public.ebooks alter column offer_gap set default 0;
alter table public.courses alter column offer_gap set default 0;
alter table public.batches alter column offer_gap set default 0;
update public.ebooks set offer_gap = 0 where offer_gap <> 0;
update public.courses set offer_gap = 0 where offer_gap <> 0;
update public.batches set offer_gap = 0 where offer_gap <> 0;
