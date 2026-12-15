-- Additive academy tables. Apply only to the separate academy database.

alter table academy.orders add column if not exists installments integer not null default 1;
alter table academy.orders add column if not exists installment_ils integer not null default 0;
alter table academy.orders add column if not exists first_installment_ils integer not null default 0;
alter table academy.orders add column if not exists terms_accepted_at timestamptz;
alter table academy.orders add column if not exists marketing_opt_in boolean not null default false;
alter table academy.orders add column if not exists invoice_url text;
alter table academy.orders add column if not exists invoice_provider text;

alter table academy.price_overrides add column if not exists max_installments integer;

create table if not exists academy.settings (
  id boolean primary key default true check (id),
  guarantee_text text not null,
  instructor_name text not null,
  instructor_role text not null,
  instructor_photo text not null default '',
  instructor_bio text not null,
  instructor_is_placeholder boolean not null default true
);

create table if not exists academy.consents (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  user_id uuid references academy.users (id),
  kind text not null check (kind in ('terms', 'marketing')),
  accepted boolean not null,
  created_at timestamptz not null default now(),
  source text not null
);

create table if not exists academy.preview_leads (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  course_slug text not null,
  created_at timestamptz not null default now()
);

create table if not exists academy.lesson_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  course_slug text not null,
  lesson_slug text not null,
  text text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, course_slug, lesson_slug)
);

create table if not exists academy.project_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  course_slug text not null,
  text text not null default '',
  link text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, course_slug)
);

create table if not exists academy.certificates (
  id uuid primary key default gen_random_uuid(),
  verification_id text not null unique,
  user_id uuid not null references academy.users (id),
  student_name text not null,
  course_slug text not null,
  course_title text not null,
  issued_at timestamptz not null default now(),
  unique (user_id, course_slug)
);

create table if not exists academy.onboarding_mails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  email text not null,
  name text not null,
  kind text not null check (kind in ('welcome', 'day2', 'day5')),
  scheduled_for timestamptz not null,
  sent_at timestamptz,
  skipped boolean not null default false,
  unique (user_id, kind)
);

alter table academy.settings enable row level security;
alter table academy.consents enable row level security;
alter table academy.preview_leads enable row level security;
alter table academy.lesson_notes enable row level security;
alter table academy.project_submissions enable row level security;
alter table academy.certificates enable row level security;
alter table academy.onboarding_mails enable row level security;

create policy academy_settings_no_anon on academy.settings for all to anon using (false) with check (false);
create policy academy_consents_no_anon on academy.consents for all to anon using (false) with check (false);
create policy academy_leads_no_anon on academy.preview_leads for all to anon using (false) with check (false);
create policy academy_notes_no_anon on academy.lesson_notes for all to anon using (false) with check (false);
create policy academy_submissions_no_anon on academy.project_submissions for all to anon using (false) with check (false);
create policy academy_certificates_no_anon on academy.certificates for all to anon using (false) with check (false);
create policy academy_onboarding_no_anon on academy.onboarding_mails for all to anon using (false) with check (false);
