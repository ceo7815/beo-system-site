-- Live checkout columns. Apply only to the separate academy database.

alter table academy.users add column if not exists phone text not null default '';
alter table academy.users add column if not exists login_nonce text not null default '';
alter table academy.users add column if not exists password_nonce text not null default '';

do $$
declare constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'academy'
      and rel.relname = 'orders'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%provider%'
  loop
    execute format('alter table academy.orders drop constraint %I', constraint_name);
  end loop;
end $$;

alter table academy.orders add constraint orders_provider_check check (provider in ('test', 'cardcom', 'stripe', 'ziina'));

alter table academy.orders add column if not exists phone text not null default '';
alter table academy.orders add column if not exists utm_source text not null default '';
alter table academy.orders add column if not exists utm_medium text not null default '';
alter table academy.orders add column if not exists utm_campaign text not null default '';
alter table academy.orders add column if not exists utm_content text not null default '';
alter table academy.orders add column if not exists utm_term text not null default '';
alter table academy.orders add column if not exists fbclid text not null default '';
alter table academy.orders add column if not exists fbp text not null default '';
alter table academy.orders add column if not exists fbc text not null default '';

grant usage on schema academy to authenticator;
grant usage on schema academy to service_role;
grant all privileges on all tables in schema academy to service_role;
grant all privileges on all sequences in schema academy to service_role;
alter default privileges in schema academy grant all privileges on tables to service_role;
alter default privileges in schema academy grant all privileges on sequences to service_role;
