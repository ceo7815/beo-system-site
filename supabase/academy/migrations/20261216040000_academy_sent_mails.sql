-- One sent marker per order and mail kind. Schema academy only.

create table if not exists academy.sent_mails (
  order_id uuid not null references academy.orders (id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (order_id, kind)
);

alter table academy.sent_mails enable row level security;
create policy academy_sent_mails_no_anon on academy.sent_mails for all to anon using (false) with check (false);

grant all privileges on academy.sent_mails to service_role;
