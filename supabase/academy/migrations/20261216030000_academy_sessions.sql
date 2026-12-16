-- Sessions and webhook idempotency. Schema academy on project beo-os only.

create table if not exists academy.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references academy.users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists academy_sessions_user_id_idx on academy.sessions (user_id);
create index if not exists academy_sessions_expires_at_idx on academy.sessions (expires_at);

create table if not exists academy.webhook_events (
  provider text not null,
  event_key text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_key)
);

create index if not exists academy_orders_user_id_idx on academy.orders (user_id);
create index if not exists academy_entitlements_order_id_idx on academy.entitlements (order_id);
create index if not exists academy_progress_user_idx on academy.progress (user_id);

alter table academy.sessions enable row level security;
alter table academy.webhook_events enable row level security;

create policy academy_sessions_no_anon on academy.sessions for all to anon using (false) with check (false);
create policy academy_webhooks_no_anon on academy.webhook_events for all to anon using (false) with check (false);

grant usage on schema academy to authenticator;
grant usage on schema academy to service_role;
grant all privileges on all tables in schema academy to service_role;
grant all privileges on all sequences in schema academy to service_role;
