-- Arabic orders. Apply only on schema academy. Do not run against other schemas.

alter table academy.orders add column if not exists locale text not null default 'he';
alter table academy.orders add column if not exists total_aed integer;
alter table academy.orders add column if not exists terms_version text;

-- utm_source, utm_medium, utm_campaign, utm_content, utm_term already exist
-- from 20261216020000_academy_live.sql. They are not added again here.

alter table academy.orders drop constraint if exists orders_locale_check;
alter table academy.orders add constraint orders_locale_check check (locale in ('he', 'ar'));
