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
