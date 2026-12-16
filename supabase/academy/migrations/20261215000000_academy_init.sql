-- Beo Academy schema. Apply only on the existing Supabase project beo-os
-- (ref valdaydyzjpwwbczwzot), and only inside schema academy.
-- Do not create or alter anything in public, private, auth, or storage.
-- The Node server connects with ACADEMY_DATABASE_URL (a direct or session-pooler role).
-- The anon key is never used. The service role key stays on the server.

create schema if not exists academy;

create table if not exists academy.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists academy.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null check (kind in ('percent', 'fixed')),
  amount integer not null check (amount > 0),
  expires_at timestamptz,
  max_uses integer,
  uses integer not null default 0,
  course_slugs text[],
  active boolean not null default true
);

create table if not exists academy.bundles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  course_slugs text[] not null,
  price_ils integer not null check (price_ils >= 0),
  active boolean not null default true
);

create table if not exists academy.price_overrides (
  course_slug text primary key,
  price_ils integer not null check (price_ils >= 0),
  compare_at_ils integer
);

create table if not exists academy.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  status text not null check (status in ('pending', 'paid', 'failed', 'canceled')),
  provider text not null check (provider in ('test', 'cardcom', 'stripe')),
  provider_ref text not null default '',
  currency text not null default 'ILS',
  subtotal_ils integer not null,
  discount_ils integer not null,
  total_ils integer not null,
  coupon_code text,
  items jsonb not null,
  course_slugs text[] not null,
  event_id text not null,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (user_id, idempotency_key)
);

create table if not exists academy.entitlements (
  user_id uuid not null references academy.users (id),
  course_slug text not null,
  order_id uuid not null references academy.orders (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, course_slug)
);

create table if not exists academy.progress (
  user_id uuid not null references academy.users (id),
  course_slug text not null,
  lesson_slug text not null,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, course_slug, lesson_slug)
);

create table if not exists academy.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  course_slug text not null,
  module_slug text not null,
  score integer not null,
  total integer not null,
  answers jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists academy.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  course_slug text not null,
  lesson_slug text not null,
  text text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, course_slug, lesson_slug)
);

alter table academy.users enable row level security;
alter table academy.coupons enable row level security;
alter table academy.bundles enable row level security;
alter table academy.price_overrides enable row level security;
alter table academy.orders enable row level security;
alter table academy.entitlements enable row level security;
alter table academy.progress enable row level security;
alter table academy.quiz_attempts enable row level security;
alter table academy.exercises enable row level security;

-- No anonymous access.
create policy academy_users_no_anon on academy.users for all to anon using (false) with check (false);
create policy academy_coupons_no_anon on academy.coupons for all to anon using (false) with check (false);
create policy academy_bundles_no_anon on academy.bundles for all to anon using (false) with check (false);
create policy academy_prices_no_anon on academy.price_overrides for all to anon using (false) with check (false);
create policy academy_orders_no_anon on academy.orders for all to anon using (false) with check (false);
create policy academy_entitlements_no_anon on academy.entitlements for all to anon using (false) with check (false);
create policy academy_progress_no_anon on academy.progress for all to anon using (false) with check (false);
create policy academy_quizzes_no_anon on academy.quiz_attempts for all to anon using (false) with check (false);
create policy academy_exercises_no_anon on academy.exercises for all to anon using (false) with check (false);

-- If this separate project later uses Supabase Auth, a student can read only their rows.
-- The academy app currently authenticates in its own users table and uses the server role.
create policy academy_users_select_own on academy.users for select to authenticated using (id = auth.uid());
create policy academy_orders_select_own on academy.orders for select to authenticated using (user_id = auth.uid());
create policy academy_entitlements_select_own on academy.entitlements for select to authenticated using (user_id = auth.uid());
create policy academy_progress_own on academy.progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy academy_quizzes_own on academy.quiz_attempts for select to authenticated using (user_id = auth.uid());
create policy academy_exercises_own on academy.exercises for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
