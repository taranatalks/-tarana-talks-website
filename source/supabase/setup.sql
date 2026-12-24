-- Everything in one file: tables, access rules, storage and the starter catalogue.
-- TARANA TALKS: database, access rules and image storage for Supabase.
-- Run once in the Supabase SQL editor. Then run seed.sql, then add yourself as admin
-- (docs/BACKEND-SETUP.md, step 4).

-- ---------- Who is an admin ----------
-- A signed-in account has no special access until its id is in this table.
-- Nobody can read or change the table through the website.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- Shared pieces ----------
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end $$;

create domain public.slug as text check (value ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(value) <= 80);
create domain public.web_link as text check (value ~ '^https://[^[:space:]]+$');
create domain public.publish_status as text check (value in ('draft', 'published'));
create domain public.money_amount as numeric(12, 2) check (value >= 0);
create domain public.currency_code as text check (value ~ '^[A-Z]{3}$');

-- ---------- Tables ----------
create table public.media (
  id uuid primary key default gen_random_uuid(),
  path text unique,             -- optimised file in the public "media" bucket
  original_path text,           -- untouched upload in the private "originals" bucket
  url text,                     -- used only by images that ship with the website
  name text,
  alt text,
  width int,
  height int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (path is not null or url is not null)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug public.slug not null unique,
  position int,
  applies_to text[] not null default '{ebooks,courses,liveClasses}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.instructors (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  name text not null,
  role text,
  photo_id uuid references public.media (id) on delete set null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ebooks (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null,
  status public.publish_status not null default 'draft',
  featured boolean not null default false,
  category_id uuid references public.categories (id) on delete restrict,
  instructor_id uuid references public.instructors (id) on delete restrict,
  cover_id uuid references public.media (id) on delete set null,
  description text,
  price public.money_amount,
  original_price public.money_amount,
  currency public.currency_code default 'INR',
  payment_url public.web_link,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null,
  status public.publish_status not null default 'draft',
  featured boolean not null default false,
  category_id uuid references public.categories (id) on delete restrict,
  instructor_id uuid references public.instructors (id) on delete restrict,
  cover_id uuid references public.media (id) on delete set null,
  level text,
  description text,
  price public.money_amount,
  original_price public.money_amount,
  currency public.currency_code default 'INR',
  payment_url public.web_link,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null,
  status public.publish_status not null default 'draft',
  featured boolean not null default false,
  category_id uuid references public.categories (id) on delete restrict,
  instructor_id uuid references public.instructors (id) on delete restrict,
  cover_id uuid references public.media (id) on delete set null,
  class_type text,
  level text,
  description text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.live_classes (id) on delete cascade,
  slug public.slug not null,
  title text not null,
  status public.publish_status not null default 'draft',
  instructor_id uuid references public.instructors (id) on delete restrict,
  cover_id uuid references public.media (id) on delete set null,
  days text[] not null default '{}' check (days <@ array['Mon','Tue','Wed','Thu','Fri','Sat','Sun']),
  start_time time,
  timezone text not null default 'Asia/Kolkata',
  duration int check (duration > 0),
  start_date date,
  capacity int check (capacity > 0),
  availability text not null default 'open' check (availability in ('open', 'few', 'waitlist', 'full', 'soon')),
  price public.money_amount,
  original_price public.money_amount,
  currency public.currency_code default 'INR',
  price_unit text,
  payment_url public.web_link,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, slug)
);

create index on public.ebooks (category_id);
create index on public.ebooks (instructor_id);
create index on public.courses (category_id);
create index on public.courses (instructor_id);
create index on public.live_classes (category_id);
create index on public.live_classes (instructor_id);
create index on public.batches (instructor_id);

-- ---------- Access rules, the same for every content table ----------
do $$
declare t text;
begin
  foreach t in array array['media', 'categories', 'instructors', 'ebooks', 'courses', 'live_classes', 'batches'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Admins manage" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

create policy "Public reads" on public.media for select to anon, authenticated using (true);
create policy "Public reads" on public.categories for select to anon, authenticated using (true);
create policy "Public reads" on public.instructors for select to anon, authenticated using (true);
create policy "Public reads published" on public.ebooks for select to anon, authenticated using (status = 'published');
create policy "Public reads published" on public.courses for select to anon, authenticated using (status = 'published');
create policy "Public reads published" on public.live_classes for select to anon, authenticated using (status = 'published');
create policy "Public reads published" on public.batches for select to anon, authenticated
  using (status = 'published' and exists (select 1 from public.live_classes c where c.id = class_id and c.status = 'published'));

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
grant execute on function public.price_now(numeric, boolean, numeric, timestamptz), public.server_now() to anon, authenticated;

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
grant execute on function public.price_at(numeric, boolean, numeric, timestamptz, timestamptz) to anon, authenticated;

-- ---------- Repeating offers ----------
-- With a break of 0 hours the offer price simply stays on.
-- A repeating offer runs for its own length, stops for the break, then runs again. During the
-- break the original price really applies, so the countdown always tells customers the truth.
do $$ declare t text; begin
  foreach t in array array['ebooks', 'courses', 'batches'] loop
    execute format('alter table public.%I add column offer_loop boolean not null default false, add column offer_gap integer not null default 24', t);
    execute format('alter table public.%I add constraint %I check (offer_gap between 0 and 720)', t, t || '_offer_gap');
    execute format('alter table public.%I add constraint %I check (not offer_loop or (offer_starts_at is not null and offer_ends_at is not null))', t, t || '_offer_loop');
  end loop;
end $$;
create function public.price_at(p_price numeric, p_on boolean, p_offer numeric, p_starts timestamptz, p_ends timestamptz, p_loop boolean, p_gap integer) returns numeric language sql stable set search_path = '' as
$$ select case
  when p_loop and p_starts <= now() and p_ends > p_starts then
    case when mod(extract(epoch from now() - p_starts), extract(epoch from p_ends - p_starts) + p_gap * 3600) < extract(epoch from p_ends - p_starts)
      then public.price_now(p_price, p_on, p_offer, null) else p_price end
  else public.price_at(p_price, p_on, p_offer, p_starts, p_ends) end $$;
grant execute on function public.price_at(numeric, boolean, numeric, timestamptz, timestamptz, boolean, integer) to anon, authenticated;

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
create policy "Public reads" on public.pages for select to anon, authenticated using (true);
create policy "Admins add" on public.pages for insert to authenticated with check ((select public.is_admin()));
create policy "Admins change" on public.pages for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- Image storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('originals', 'originals', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Admins read files" on storage.objects for select to authenticated
  using (bucket_id in ('media', 'originals') and (select public.is_admin()));
create policy "Admins add files" on storage.objects for insert to authenticated
  with check (bucket_id in ('media', 'originals') and (select public.is_admin()));
create policy "Admins change files" on storage.objects for update to authenticated
  using (bucket_id in ('media', 'originals') and (select public.is_admin()))
  with check (bucket_id in ('media', 'originals') and (select public.is_admin()));
create policy "Admins delete files" on storage.objects for delete to authenticated
  using (bucket_id in ('media', 'originals') and (select public.is_admin()));

-- ---------- Documents ----------
-- Only for files meant to be seen by customers, such as a registration certificate.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('documents', 'documents', true, 10485760, array['application/pdf']);
create policy "Admins read documents" on storage.objects for select to authenticated using (bucket_id = 'documents' and (select public.is_admin()));
create policy "Admins add documents" on storage.objects for insert to authenticated with check (bucket_id = 'documents' and (select public.is_admin()));
create policy "Admins delete documents" on storage.objects for delete to authenticated using (bucket_id = 'documents' and (select public.is_admin()));
-- Starter catalogue. Made by `npm run seed:sql`. Run after schema.sql.
insert into public.media (id, url, alt, width, height, name, created_at) values ('dba84dc8-0090-5f8a-a308-2623926e58f9', '/assets/ebooks/alankaar.webp', 'Alankaar eBook', 900, 1200, 'alankaar.webp', '2026-12-22T11:58:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('5b5b52e0-17ec-54b2-a9f8-80d182c2a3e0', '/assets/ebooks/alankaar-preview-1.webp', 'Alankaar eBook, Contents', 900, 1200, 'alankaar-preview-1.webp', '2026-12-22T11:57:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('2af9bfeb-8081-5f25-abfe-70c2550d4c42', '/assets/ebooks/alankaar-preview-2.webp', 'Alankaar eBook, A three-note pattern', 900, 1200, 'alankaar-preview-2.webp', '2026-12-22T11:56:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('0c44a2bc-eaa9-586a-a428-aa551731c867', '/assets/ebooks/alankaar-preview-3.webp', 'Alankaar eBook, Weekly practice page', 900, 1200, 'alankaar-preview-3.webp', '2026-12-22T11:55:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('9aeea617-ca84-5ab6-aec9-775a096f1221', '/assets/ebooks/raag.webp', 'Raag eBook', 900, 1200, 'raag.webp', '2026-12-22T11:53:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('c9b4addf-907a-5b80-a4b9-b05e52eed36d', '/assets/ebooks/raag-preview-1.webp', 'Raag eBook, Contents', 900, 1200, 'raag-preview-1.webp', '2026-12-22T11:52:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('eb4b3cae-6166-59f2-a6eb-3a8e74cd8c83', '/assets/ebooks/raag-preview-2.webp', 'Raag eBook, Raag Yaman', 900, 1200, 'raag-preview-2.webp', '2026-12-22T11:51:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('e9ff4751-6fc0-5f9a-a607-e64dcf06d1e4', '/assets/ebooks/raag-preview-3.webp', 'Raag eBook, Raag Bhupali', 900, 1200, 'raag-preview-3.webp', '2026-12-22T11:50:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('eb19879f-b748-550f-a35e-6598025e2832', '/assets/courses/beginner-flute-mastery.webp', 'Beginner Flute Mastery', 1440, 900, 'beginner-flute-mastery.webp', '2026-12-22T11:48:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('923ae646-7f4c-5cde-ac59-ee8e6dcab691', '/assets/courses/advanced-flute-mastery.webp', 'Advanced Flute Mastery', 1440, 900, 'advanced-flute-mastery.webp', '2026-12-22T11:46:00Z') on conflict do nothing;
insert into public.media (id, url, alt, width, height, name, created_at) values ('d05499a2-6b0d-5af5-afb0-816c3809b6b9', '/assets/live-classes/group-flute-classes.webp', 'Group Flute Classes', 1440, 1080, 'group-flute-classes.webp', '2026-12-22T11:44:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('50335e10-9c29-5eed-ac1c-a996b9a5b8db', 'Flute', 'flute', 1, array['ebooks', 'courses', 'liveClasses']::text[], '2026-12-22T11:42:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('abf178c9-233e-50cf-a5ac-9abcefeca794', 'Guitar', 'guitar', 2, array['ebooks', 'courses', 'liveClasses']::text[], '2026-12-22T11:41:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('cc2efdea-f54b-5f0c-a9a2-ffcca6d6945f', 'Keyboard', 'keyboard', 3, array['ebooks', 'courses', 'liveClasses']::text[], '2026-12-22T11:40:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('13d73cbd-1ad3-501d-ac94-92c71f5e9646', 'Tabla', 'tabla', 4, array['ebooks', 'courses', 'liveClasses']::text[], '2026-12-22T11:39:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('26a3f6d2-966d-57b3-a480-e0d5b21e199c', 'Sitar', 'sitar', 5, array['courses', 'liveClasses']::text[], '2026-12-22T11:38:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('bd205aec-cd64-5b4c-aae0-da03b7bdb6e5', 'Violin', 'violin', 6, array['courses', 'liveClasses']::text[], '2026-12-22T11:37:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('011d85b0-e60d-5ab8-a4fa-139ac0b0dba9', 'Vocals', 'vocals', 7, array['ebooks', 'courses', 'liveClasses']::text[], '2026-12-22T11:36:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('a382e4e4-9522-58fe-a2b5-afa83b82e373', 'Music Theory', 'music-theory', 8, array['ebooks', 'courses', 'liveClasses']::text[], '2026-12-22T11:35:00Z') on conflict do nothing;
insert into public.categories (id, name, slug, position, applies_to, created_at) values ('2732e6c1-8ced-5bf6-a5fc-59f6576df9e3', 'General Music Education', 'general-music-education', 9, array['ebooks']::text[], '2026-12-22T11:34:00Z') on conflict do nothing;
insert into public.instructors (id, slug, name, role, photo_id, details, created_at) values ('1b0d0354-b813-5b92-ad94-9f14fadde62c', 'prateek-jha', 'Prateek Jha', 'Flute instructor', null, '{"shortBio":"Prateek creates the flute eBooks, courses and live classes on Tarana Talks.","bio":"Prateek creates the flute eBooks, courses and live classes on Tarana Talks.\n\nThis space is for a fuller biography: musical background, teachers and training, performing experience and approach to teaching.","approach":["Tone and breath before speed","Short, regular practice over long, rare sessions","Every exercise connected to real music"],"placeholders":["biography","photo"]}'::jsonb, '2026-12-22T12:00:00Z') on conflict do nothing;
insert into public.ebooks (id, slug, title, status, featured, category_id, instructor_id, description, price, original_price, currency, payment_url, cover_id, details, created_at) values ('ecdc07e6-2de5-5440-a06e-fee1e097fc32', 'alankaar', 'Alankaar eBook', 'published', true, '50335e10-9c29-5eed-ac1c-a996b9a5b8db', '1b0d0354-b813-5b92-ad94-9f14fadde62c', 'A structured collection of musical alankaars.', 399, null, 'INR', null, 'dba84dc8-0090-5f8a-a308-2623926e58f9', '{"longDescription":"Alankaars are the note patterns that train your fingers, breath and ear together. This eBook arranges them in a clear order, from straight scale movement to longer combinations, so you always know what to practise next.","level":"All levels","coverStyle":"book","spineColor":"#33264a","includes":["Digital PDF","Read on phone, tablet or computer","Printable for personal practice"],"facts":[{"label":"Format","value":"PDF"},{"label":"Notation","value":"Sargam"},{"label":"Language","value":"English"}],"outcomes":["Play common alankaar patterns in ascending and descending order","Move between notes evenly, without rushing","Practise the same pattern at slow, medium and fast speeds","Build a short daily routine you can keep up","Hear how patterns turn into melodic phrases"],"contents":[{"title":"Before you begin","detail":"Reading sargam notation, posture, breath and using a tanpura or metronome."},{"title":"Straight patterns","detail":"Single-note, paired and three-note movements across one octave."},{"title":"Skipping patterns","detail":"Movements that leave out notes, to build accuracy."},{"title":"Turning patterns","detail":"Phrases that change direction and return to a home note."},{"title":"Rhythm and speed","detail":"The same patterns set to different counts and tempos."},{"title":"Daily practice plan","detail":"Ready-made routines for shorter and longer sessions."}],"previewPages":[{"imageId":"5b5b52e0-17ec-54b2-a9f8-80d182c2a3e0","caption":"Contents"},{"imageId":"2af9bfeb-8081-5f25-abfe-70c2550d4c42","caption":"A three-note pattern"},{"imageId":"0c44a2bc-eaa9-586a-a428-aa551731c867","caption":"Weekly practice page"}],"audience":[{"title":"New learners","detail":"You know the basic notes and want a clear order to practise them in."},{"title":"Returning players","detail":"You have been away from your instrument and need to rebuild control."},{"title":"Teachers","detail":"You want organised exercises to set for your students."}],"faqs":[{"q":"Is this only for flute players?","a":"The patterns are written in sargam, so singers and players of other instruments can follow them too. Fingering notes are for the flute."},{"q":"How will I receive the eBook?","a":"After payment, we email you a link to the PDF. It usually arrives within a few minutes."},{"q":"Do I need to read staff notation?","a":"No. The eBook uses sargam (Sa Re Ga Ma) and explains the symbols at the start."},{"q":"Can I print it?","a":"Yes, you can print a copy for your own practice."}],"placeholders":["price","contents","preview pages"]}'::jsonb, '2026-12-22T11:59:00Z') on conflict do nothing;
insert into public.ebooks (id, slug, title, status, featured, category_id, instructor_id, description, price, original_price, currency, payment_url, cover_id, details, created_at) values ('36f11cb3-3977-5cf3-ae63-713d69bfcaf5', 'raag', 'Raag eBook', 'published', true, '50335e10-9c29-5eed-ac1c-a996b9a5b8db', '1b0d0354-b813-5b92-ad94-9f14fadde62c', 'A practical introduction to raags, one clear page at a time.', 499, null, 'INR', null, '9aeea617-ca84-5ab6-aec9-775a096f1221', '{"longDescription":"A raag is more than a scale. This eBook introduces each raag through its notes, characteristic movement and mood, then gives you short phrases to play so the idea becomes sound.","level":"Beginner to intermediate","coverStyle":"book","spineColor":"#a596c0","includes":["Digital PDF","Read on phone, tablet or computer","Printable for personal practice"],"facts":[{"label":"Format","value":"PDF"},{"label":"Notation","value":"Sargam"},{"label":"Language","value":"English"}],"outcomes":["Understand what separates a raag from a scale","Read aroha, avaroha, vadi and samvadi with confidence","Recognise the characteristic phrases of each raag covered","Play short guided phrases in each raag","Listen to recordings with a clearer ear"],"contents":[{"title":"What makes a raag","detail":"Notes, movement, resting points, mood and time of day."},{"title":"How to use each page","detail":"A consistent layout, so every raag is easy to compare."},{"title":"First raags","detail":"Approachable raags with a full page each, including Bhupali and Yaman."},{"title":"Phrases to play","detail":"Short written phrases that bring out the character of the raag."},{"title":"From phrase to improvisation","detail":"Simple ways to begin making your own phrases."},{"title":"Listening guide","detail":"What to listen for, and space for your own notes."}],"previewPages":[{"imageId":"c9b4addf-907a-5b80-a4b9-b05e52eed36d","caption":"Contents"},{"imageId":"eb4b3cae-6166-59f2-a6eb-3a8e74cd8c83","caption":"Raag Yaman"},{"imageId":"e9ff4751-6fc0-5f9a-a607-e64dcf06d1e4","caption":"Raag Bhupali"}],"audience":[{"title":"Players ready for raags","detail":"You are comfortable with basic alankaars and want to go further."},{"title":"Curious listeners","detail":"You enjoy Indian classical music and want to follow what is happening."},{"title":"Students in class","detail":"You want a reference to keep beside your lessons."}],"faqs":[{"q":"Should I read the Alankaar eBook first?","a":"It helps, but it is not required. You should be able to play a basic scale in tune."},{"q":"How will I receive the eBook?","a":"After payment, we email you a link to the PDF. It usually arrives within a few minutes."},{"q":"Does it include audio?","a":"This edition is a PDF. Any audio companion will be listed here if one is added."}],"placeholders":["price","contents","preview pages"]}'::jsonb, '2026-12-22T11:54:00Z') on conflict do nothing;
insert into public.courses (id, slug, title, status, featured, category_id, instructor_id, description, level, price, original_price, currency, payment_url, cover_id, details, created_at) values ('aaa2a503-7f19-5e2d-a94b-bc61c2463b86', 'beginner-flute-mastery', 'Beginner Flute Mastery', 'published', true, '50335e10-9c29-5eed-ac1c-a996b9a5b8db', '1b0d0354-b813-5b92-ad94-9f14fadde62c', 'Start from your first clear note and build up to playing simple melodies.', 'Beginner', 2999, null, 'INR', null, 'eb19879f-b748-550f-a35e-6598025e2832', '{"longDescription":"A step-by-step course for complete beginners. You will learn to hold the bansuri, produce a steady sound, find every note of the middle octave and play your first melodies with control.","duration":"","previewVideoUrl":"","introduction":"","includes":["All course modules","Practice exercises","Sargam notation for the melodies"],"facts":[{"label":"Format","value":"Pre-recorded video"},{"label":"Pace","value":"Self-paced"},{"label":"Language","value":"Hindi and English"}],"outcomes":["Hold the flute comfortably and produce a clear, steady tone","Play the notes of the middle octave in tune","Read simple sargam notation","Practise basic alankaars with even timing","Play your first complete melodies","Plan a practice routine that suits your week"],"curriculum":[{"title":"Getting ready","lessons":["Choosing a suitable flute","Holding position and posture","Breathing for flute players"]},{"title":"Your first sound","lessons":["Finding the blowing angle","Holding a steady note","Fixing an airy tone"]},{"title":"Learning the notes","lessons":["Sa to Pa","Dha, Ni and the upper Sa","Moving smoothly between notes"]},{"title":"Patterns and timing","lessons":["Your first alankaars","Playing with a metronome","Playing with a tanpura"]},{"title":"Playing melodies","lessons":["Reading a simple composition","Your first melody","Adding expression"]}],"requirements":["A bansuri. Advice on choosing one is included in the first module.","A quiet place to practise","A phone, tablet or computer to watch the lessons","No musical experience is needed"],"audience":[{"title":"Complete beginners","detail":"You have never played an instrument, or never a wind instrument."},{"title":"Self-taught players","detail":"You have tried on your own and want to correct the basics."},{"title":"Busy learners","detail":"You need lessons you can pause, repeat and fit around your day."}],"benefits":[{"title":"A clear order","detail":"Each lesson prepares you for the next one, so you are never guessing."},{"title":"Repeat any lesson","detail":"Go back to a difficult technique as often as you need."},{"title":"Practice built in","detail":"Modules end with something specific to play, not only to watch."}],"faqs":[{"q":"Which flute should I buy?","a":"The first module explains sizes and scales. If you already own a bansuri, you can start with that."},{"q":"How will I get the course?","a":"After payment, we email you a link to the video lessons. It usually arrives within a few minutes."},{"q":"Can I ask questions?","a":"You can message Tarana Talks on WhatsApp. For regular feedback on your playing, the group classes are a better fit."},{"q":"What should I take next?","a":"When you can play the middle octave comfortably, continue with Advanced Flute Mastery."}],"placeholders":["price","curriculum","language"]}'::jsonb, '2026-12-22T11:49:00Z') on conflict do nothing;
insert into public.courses (id, slug, title, status, featured, category_id, instructor_id, description, level, price, original_price, currency, payment_url, cover_id, details, created_at) values ('cebaf18a-219b-5fe9-aa88-0202d4def233', 'advanced-flute-mastery', 'Advanced Flute Mastery', 'published', true, '50335e10-9c29-5eed-ac1c-a996b9a5b8db', '1b0d0354-b813-5b92-ad94-9f14fadde62c', 'Refine your tone, ornamentation and raag playing with focused study.', 'Advanced', 4999, null, 'INR', null, '923ae646-7f4c-5cde-ac59-ee8e6dcab691', '{"longDescription":"For players who already have the basics in hand. This course works on tone across the full range, ornamentation, faster passages and the skills you need to present a raag with structure.","duration":"","previewVideoUrl":"","introduction":"","includes":["All course modules","Practice exercises","Notation for the raag studies"],"facts":[{"label":"Format","value":"Pre-recorded video"},{"label":"Pace","value":"Self-paced"},{"label":"Language","value":"Hindi and English"}],"outcomes":["Keep your tone consistent across all playable octaves","Use meend, gamak and kan with control","Play faster taans cleanly","Develop an alaap with a clear sense of direction","Keep your place in the taal while improvising","Prepare a complete raag presentation"],"curriculum":[{"title":"Tone across the range","lessons":["Lower octave strength","Upper octave control","Long-note practice"]},{"title":"Ornamentation","lessons":["Meend","Kan and murki","Gamak"]},{"title":"Speed and clarity","lessons":["Building tempo safely","Tonguing patterns","Practising taans"]},{"title":"Raag development","lessons":["Opening an alaap","Moving through the octaves","Keeping the character of the raag"]},{"title":"Rhythm and presentation","lessons":["Playing with teentaal","Composition and improvisation","Planning a full presentation"]}],"requirements":["Comfortable playing in the middle octave","Able to play basic alankaars at a steady tempo","A bansuri in good condition","A tanpura app and a tabla or metronome app"],"audience":[{"title":"Intermediate players","detail":"You know the notes and want your playing to sound more musical."},{"title":"Classical students","detail":"You want structured material to support your existing training."},{"title":"Performers","detail":"You are preparing raag presentations and want more depth."}],"benefits":[{"title":"Technique in context","detail":"Ornaments and taans are practised inside raags, not only as drills."},{"title":"Work at your own speed","detail":"Stay with one technique for a week or a month before moving on."},{"title":"A defined goal","detail":"The course leads to one complete presentation you can perform."}],"faqs":[{"q":"Am I ready for this course?","a":"If you can play basic alankaars in tune at a steady speed, yes. If not, begin with Beginner Flute Mastery."},{"q":"Is this Hindustani or Carnatic?","a":"The course follows the Hindustani approach to the bansuri."},{"q":"How will I get the course?","a":"After payment, we email you a link to the video lessons. It usually arrives within a few minutes."},{"q":"Will I get feedback on my playing?","a":"This is a pre-recorded course. For feedback, ask about live classes on WhatsApp."}],"placeholders":["price","curriculum","language"]}'::jsonb, '2026-12-22T11:47:00Z') on conflict do nothing;
insert into public.live_classes (id, slug, title, status, featured, category_id, instructor_id, description, class_type, level, cover_id, details, created_at) values ('77b584d1-2626-5928-a8b0-864ff5f4ee55', 'group-flute-classes', 'Group Flute Classes', 'published', true, '50335e10-9c29-5eed-ac1c-a996b9a5b8db', '1b0d0354-b813-5b92-ad94-9f14fadde62c', 'Learn the flute live, in a small group, with direct feedback on your playing.', 'Group', 'Beginner to intermediate', 'd05499a2-6b0d-5af5-afb0-816c3809b6b9', '{"longDescription":"A live online class where you learn new material, play it with others and hear what to adjust. A regular time each week makes it easier to keep practising.","includes":["Live classes in your batch","Feedback on your playing","Practice plan after each class"],"facts":[{"label":"Where","value":"Online, live video"},{"label":"Language","value":"Hindi and English"}],"outcomes":["Develop a clear and steady tone","Play in time with other musicians","Learn alankaars and simple compositions","Correct posture, fingering and breath with live feedback","Get comfortable playing in front of others"],"structure":[{"title":"Warm-up","minutes":10,"detail":"Long notes and breath together."},{"title":"Technique","minutes":15,"detail":"One skill, explained and tried."},{"title":"New material","minutes":20,"detail":"An alankaar, phrase or composition."},{"title":"Feedback","minutes":10,"detail":"Learners play and get specific corrections."},{"title":"Practice plan","minutes":5,"detail":"What to work on before the next class."}],"requirements":["A bansuri. Ask us before buying one if you are unsure.","A stable internet connection","A device with a camera and microphone","A little time to practise between classes"],"audience":[],"faqs":[{"q":"Can a complete beginner join?","a":"Yes. Tell us your experience on WhatsApp so we can suggest the right batch."},{"q":"Are individual classes available?","a":"Only group classes are listed at the moment. Message us if you would prefer one-to-one lessons."},{"q":"Which platform is used?","a":"Classes take place over live video. You will receive the joining details after enrolment."}],"placeholders":["schedule","batch details"]}'::jsonb, '2026-12-22T11:45:00Z') on conflict do nothing;
insert into public.batches (id, class_id, slug, title, status, instructor_id, cover_id, days, start_time, timezone, duration, start_date, capacity, availability, price, original_price, currency, price_unit, payment_url, details, created_at) values ('2ec8be56-42c6-53d2-ac7c-c6a3384a71be', '77b584d1-2626-5928-a8b0-864ff5f4ee55', 'evening', 'Evening batch', 'published', null, null, array['Tue', 'Thu']::text[], '19:00', 'Asia/Kolkata', 60, null, null, 'open', 1999, null, 'INR', 'month', null, '{"level":"","packageDetails":"","facts":[{"label":"Group size","value":"Small group"}],"placeholders":["price","schedule"]}'::jsonb, '2026-12-22T11:43:00Z') on conflict do nothing;
insert into public.pages (id, slug, title, photo_id, details, created_at) values ('5a3c0f1e-6d0b-4c55-9a51-0c1d5b7e1a01', 'founder', 'Prateek Jha', null, '{"signature":"by Prateek Jha","role":"Founder of Tarana Talks","headline":"Music is learned one honest note at a time.","intro":"Prateek Jha is a flute player and the founder of Tarana Talks. He creates the flute eBooks, courses and live classes on this website.","storyTitle":"Why Tarana Talks began","story":"Tarana Talks began with a simple wish: that anyone who wants to learn music should be able to find a clear place to start.\n\nGood teaching has an order to it. You hear a note, you play it, and someone helps you hear the difference. This website is an attempt to keep that order, whether you are reading an eBook, following a course or learning live.","visionTitle":"A vision for music education","vision":"Learning music should not depend on where you live or whom you know. It should be possible to study seriously, at your own pace, with teachers who care how you sound.","mission":"To bring musicians who teach and people who want to learn into one place, and to keep the material clear, practical and honest.","philosophyTitle":"What we believe","philosophy":[{"title":"Tone before speed","detail":"A slow, steady note teaches more than a fast phrase played without listening."},{"title":"A little, every day","detail":"Short and regular practice goes further than one long session a week."},{"title":"Tradition, made approachable","detail":"Raag and alankaar are explained in plain words, without making them smaller than they are."}],"closing":"Thank you for being here. Whatever you play, and wherever you are starting from, I hope you find something here worth practising today."}'::jsonb, '2026-12-24T00:00:00Z') on conflict do nothing;
insert into public.pages (id, slug, title, photo_id, details, created_at) values ('5a3c0f1e-6d0b-4c55-9a51-0c1d5b7e1a02', 'payment-help', 'Having Payment Issues?', null, '{"buttonOn":true,"manualOn":true,"upiId":"","upiName":"Tarana Talks","whatsapp":"+91 87092 68496","email":"contact@taranatalks.com","intro":"Did a payment fail, or did the payment window not open? You can try again, or pay by UPI here and we will confirm it for you.","instructions":["Scan the QR code, or copy the UPI ID or number into Google Pay, PhonePe or any UPI app.","Pay the exact price shown on the product page.","Take a screenshot that shows the UPI transaction ID.","Send it to us on WhatsApp with your name, email and the product you want."],"upiNumber":"","qrOn":true,"markOn":true,"upiIdOn":true,"upiNumberOn":true}'::jsonb, '2026-12-24T00:00:00Z') on conflict do nothing;
insert into public.pages (id, slug, title, photo_id, details, created_at) values ('5a3c0f1e-6d0b-4c55-9a51-0c1d5b7e1a03', 'tribute', 'Pandit Ravi Shankar', null, '{"on":true,"role":"Legendary sitar maestro","years":"1920 to 2012","quote":"We follow the traditional teaching that sound is God – Nada Brahma.","source":"On Appreciation of Indian Classical Music","sourceUrl":"https://www.ravishankar.org/music","photoCredit":""}'::jsonb, '2026-12-24T00:00:00Z') on conflict do nothing;
insert into public.pages (id, slug, title, photo_id, details, created_at) values ('5a3c0f1e-6d0b-4c55-9a51-0c1d5b7e1a04', 'business-verification', 'An Udyam Registered Business', null, '{"on":false,"footerOn":true,"text":"Tarana Talks is registered under the Government of India''s Udyam Registration system for micro, small and medium enterprises. We want to be open and accountable about who runs this platform.","businessName":"","registrationNumber":"","details":[]}'::jsonb, '2026-12-24T00:00:00Z') on conflict do nothing;
