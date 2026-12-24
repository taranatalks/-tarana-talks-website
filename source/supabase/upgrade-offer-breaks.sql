-- TARANA TALKS: breaks of any whole number of hours, or none.
-- Only for a database made before this was part of schema.sql. Run once,
-- after upgrade-repeating-offers.sql.
do $$ declare t text; begin
  foreach t in array array['ebooks', 'courses', 'batches'] loop
    execute format('alter table public.%I drop constraint %I, add constraint %I check (offer_gap between 0 and 720)', t, t || '_offer_gap', t || '_offer_gap');
  end loop;
end $$;
