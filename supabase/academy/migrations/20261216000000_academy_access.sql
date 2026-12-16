-- Additive academy columns. Apply only to the separate academy database.

alter table academy.orders add column if not exists meta_consent boolean not null default false;
alter table academy.orders add column if not exists charge_fils integer;
alter table academy.orders add column if not exists charge_currency text;

alter table academy.entitlements add column if not exists expires_at timestamptz;

create table if not exists academy.cancellations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id),
  order_id uuid not null references academy.orders (id),
  requested_at timestamptz not null default now(),
  status text not null check (status in ('accepted', 'recorded')),
  refund_by timestamptz,
  note text not null default ''
);

alter table academy.cancellations enable row level security;
create policy academy_cancellations_no_anon on academy.cancellations for all to anon using (false) with check (false);
create policy academy_cancellations_select_own on academy.cancellations for select to authenticated using (user_id = auth.uid());
