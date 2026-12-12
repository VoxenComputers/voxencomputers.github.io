begin;

create schema if not exists voxen_private;
revoke all on schema voxen_private from public, anon, authenticated;

create table if not exists voxen_private.catalog (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  kind text generated always as (payload ->> 'kind') stored,
  product_type text generated always as (payload ->> 'type') stored,
  updated_at timestamptz not null default now()
);
create table if not exists voxen_private.catalog_edits (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);
create table if not exists voxen_private.discounts (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);
create table if not exists voxen_private.orders (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);
create table if not exists voxen_private.customer_profiles (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);
create table if not exists voxen_private.customer_notes (
  email text primary key,
  note text not null
);
create table if not exists voxen_private.revision (
  id boolean primary key default true check (id),
  value bigint not null default 0
);
insert into voxen_private.revision (id) values (true) on conflict do nothing;

alter table voxen_private.catalog enable row level security;
alter table voxen_private.catalog_edits enable row level security;
alter table voxen_private.discounts enable row level security;
alter table voxen_private.orders enable row level security;
alter table voxen_private.customer_profiles enable row level security;
alter table voxen_private.customer_notes enable row level security;
alter table voxen_private.revision enable row level security;
revoke all on all tables in schema voxen_private from public, anon, authenticated;

create or replace function public.voxen_catalog_read()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(payload order by id), '[]'::jsonb) from voxen_private.catalog
$$;

create or replace function public.voxen_catalog_seed(products jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare total integer;
begin
  insert into voxen_private.catalog (id, payload)
  select row ->> 'id', row from jsonb_array_elements(products) row
  on conflict (id) do nothing;
  select count(*) into total from voxen_private.catalog;
  return total;
end;
$$;

create or replace function public.voxen_state_read()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', (select value from voxen_private.revision where id),
    'state', jsonb_build_object(
      'version', 1,
      'edits', coalesce((select jsonb_object_agg(id,payload) from voxen_private.catalog_edits), '{}'::jsonb),
      'coupons', coalesce((select jsonb_agg(payload order by id) from voxen_private.discounts), '[]'::jsonb),
      'orders', coalesce((select jsonb_agg(payload order by payload ->> 'createdAt' desc, id) from voxen_private.orders), '[]'::jsonb),
      'accounts', coalesce((select jsonb_agg(payload order by id) from voxen_private.customer_profiles), '[]'::jsonb),
      'customerNotes', coalesce((select jsonb_object_agg(email,note) from voxen_private.customer_notes), '{}'::jsonb)
    )
  )
$$;

create or replace function public.voxen_state_commit(expected_revision bigint, changes jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare next_revision bigint;
begin
  update voxen_private.revision
     set value = value + 1
   where id and value = expected_revision
   returning value into next_revision;
  if next_revision is null then return null; end if;

  insert into voxen_private.catalog_edits (id, payload)
  select key,value from jsonb_each(coalesce(changes -> 'edits','{}'::jsonb))
  on conflict (id) do update set payload = excluded.payload;

  insert into voxen_private.discounts (id, payload)
  select row ->> 'id', row from jsonb_array_elements(coalesce(changes -> 'coupons','[]'::jsonb)) row
  on conflict (id) do update set payload = excluded.payload;

  insert into voxen_private.orders (id, payload)
  select row ->> 'id', row from jsonb_array_elements(coalesce(changes -> 'orders','[]'::jsonb)) row
  on conflict (id) do update set payload = excluded.payload;

  insert into voxen_private.customer_profiles (id, payload)
  select row ->> 'id', row from jsonb_array_elements(coalesce(changes -> 'accounts','[]'::jsonb)) row
  on conflict (id) do update set payload = excluded.payload;

  insert into voxen_private.customer_notes (email, note)
  select key,value from jsonb_each_text(coalesce(changes -> 'customerNotes','{}'::jsonb))
  on conflict (email) do update set note = excluded.note;
  return next_revision;
end;
$$;

revoke all on function public.voxen_catalog_read() from public, anon, authenticated;
revoke all on function public.voxen_catalog_seed(jsonb) from public, anon, authenticated;
revoke all on function public.voxen_state_read() from public, anon, authenticated;
revoke all on function public.voxen_state_commit(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.voxen_catalog_read() to service_role;
grant execute on function public.voxen_catalog_seed(jsonb) to service_role;
grant execute on function public.voxen_state_read() to service_role;
grant execute on function public.voxen_state_commit(bigint,jsonb) to service_role;

commit;
