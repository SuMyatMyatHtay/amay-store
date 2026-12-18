-- Run as the shop database owner in Supabase SQL Editor.
-- Existing shops keep their counters, categories and records.
begin;

create schema if not exists amay;
revoke all on schema amay from public;

create table if not exists amay.shop (
  singleton boolean primary key check (singleton),
  revision integer not null,
  code integer not null,
  sale integer not null
);

create table if not exists amay.records (
  bucket text not null,
  id text not null,
  body jsonb not null,
  seq bigserial,
  primary key (bucket, id)
);

-- Catalogue migration. Run within a transaction, under the same lock as shop writes.
lock table amay.shop in share row exclusive mode;
lock table amay.records in share row exclusive mode;

create table if not exists amay.categories (
  id text primary key,
  name text not null unique check (btrim(name) <> ''),
  position integer not null
);
create table if not exists amay.subcategories (
  id text primary key,
  category_id text not null references amay.categories(id),
  name text not null check (btrim(name) <> ''),
  position integer not null,
  unique (category_id, name),
  unique (category_id, id)
);
create table if not exists amay.products (
  id text primary key,
  code text not null check (btrim(code) <> ''),
  name text not null check (btrim(name) <> ''),
  category_id text not null references amay.categories(id),
  subcategory_id text,
  unit text not null,
  cost integer not null check (cost >= 0),
  price integer not null check (price >= 0),
  stock integer not null check (stock >= 0),
  minimum integer not null check (minimum >= 0),
  archived boolean not null,
  position integer not null,
  foreign key (category_id, subcategory_id)
    references amay.subcategories(category_id, id) deferrable initially deferred
);
create unique index if not exists products_code_ci on amay.products(lower(code));
create index if not exists products_category_idx on amay.products(category_id,subcategory_id);

-- Read-only projection for the application's existing inventory and invoice screens.
create or replace view amay.catalog_items with (security_invoker=true) as
  select 'categories'::text as bucket,id,position,
    jsonb_build_object('id',id,'name',name,'parent',null) as body from amay.categories
  union all
  select 'categories',id,position,
    jsonb_build_object('id',id,'name',name,'parent',category_id) from amay.subcategories
  union all
  select 'products',id,position,
    jsonb_build_object('id',id,'code',code,'name',name,'category',coalesce(subcategory_id,category_id),
      'unit',unit,'price',price,'cost',cost,'stock',stock,'minimum',minimum,'archived',archived)
  from amay.products;

do $migration$
begin
  if exists (select 1 from amay.records where bucket in ('categories','products')) then
    if exists (select 1 from amay.catalog_items) then
      raise exception 'Both catalog formats contain data. Migration stopped to prevent overwriting records.';
    end if;
    insert into amay.categories(id,name,position)
      select id,body->>'name',seq from amay.records
      where bucket='categories' and body->>'parent' is null;
    insert into amay.subcategories(id,category_id,name,position)
      select id,body->>'parent',body->>'name',seq from amay.records
      where bucket='categories' and body->>'parent' is not null;
    insert into amay.products(id,code,name,category_id,subcategory_id,unit,cost,price,stock,minimum,archived,position)
      select r.id,body->>'code',body->>'name',coalesce(s.category_id,body->>'category'),s.id,body->>'unit',
        (body->>'cost')::integer,(body->>'price')::integer,(body->>'stock')::integer,
        (body->>'minimum')::integer,(body->>'archived')::boolean,seq
      from amay.records r left join amay.subcategories s on s.id=r.body->>'category'
      where r.bucket='products';
    if exists (
      select 1 from amay.records r left join amay.catalog_items c using(bucket,id)
      where r.bucket in ('categories','products') and c.body is distinct from r.body
    ) then raise exception 'Catalog verification failed. Original data retained.'; end if;
    delete from amay.records where bucket in ('categories','products');
  end if;
  if not exists (select 1 from pg_constraint where conrelid='amay.records'::regclass and conname='records_non_catalog') then
    alter table amay.records add constraint records_non_catalog check (bucket not in ('categories','products'));
  end if;
end $migration$;

-- Only the database owner used by the server should access the private schema.
alter table amay.shop enable row level security;
alter table amay.records enable row level security;
alter table amay.categories enable row level security;
alter table amay.subcategories enable row level security;
alter table amay.products enable row level security;
revoke all on amay.shop, amay.records, amay.categories, amay.subcategories, amay.products, amay.catalog_items from public;
do $permissions$
begin
  if exists (select from pg_roles where rolname='anon') then
    revoke all on schema amay from anon;
    revoke all on amay.shop, amay.records, amay.categories, amay.subcategories, amay.products, amay.catalog_items from anon;
  end if;
  if exists (select from pg_roles where rolname='authenticated') then
    revoke all on schema amay from authenticated;
    revoke all on amay.shop, amay.records, amay.categories, amay.subcategories, amay.products, amay.catalog_items from authenticated;
  end if;
end $permissions$;

-- Session credentials are never stored in plaintext or included in shop snapshots.
create table if not exists amay.web_sessions (
  key_hash text primary key, expires_at timestamptz not null
);
create table if not exists amay.login_limits (
  client_hash text primary key, window_start timestamptz not null, attempts integer not null
);
alter table amay.web_sessions enable row level security;
alter table amay.login_limits enable row level security;
revoke all on amay.web_sessions, amay.login_limits from public;

-- Only salted password hashes. Never returned in shop snapshots.
create table if not exists amay.shop_login (
  singleton boolean primary key check(singleton), verifier text not null
);
alter table amay.shop_login enable row level security;
revoke all on amay.shop_login from public;

-- Device cache encryption material. Never included in exported shop data.
alter table amay.shop add column if not exists offline_key text not null
  default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

-- Standalone seed. The server provides its own seed for SQLite imports.
with new_shop as (
  insert into amay.shop (singleton, revision, code, sale)
  select true,0,1,1 where not exists (select 1 from amay.records)
    and not exists (select 1 from amay.catalog_items)
  on conflict (singleton) do nothing returning singleton
), seed as (
  select item, n from new_shop cross join jsonb_array_elements($seed$[
  {
    "id": "soap",
    "name": "ဆပ်ပြာ",
    "parent": null
  },
  {
    "id": "bath",
    "name": "ရေချိုးဆပ်ပြာ",
    "parent": "soap"
  },
  {
    "id": "hair",
    "name": "ခေါင်းလျှော်ရည်",
    "parent": "soap"
  },
  {
    "id": "wash",
    "name": "အဝတ်လျှော်ဆပ်ပြာ",
    "parent": "soap"
  },
  {
    "id": "food",
    "name": "စားသောက်ကုန်",
    "parent": null
  },
  {
    "id": "drink",
    "name": "အချိုရည်",
    "parent": null
  },
  {
    "id": "home",
    "name": "အိမ်သုံးပစ္စည်း",
    "parent": null
  },
  {
    "id": "other",
    "name": "အခြားပစ္စည်းများ",
    "parent": null
  }
]$seed$::jsonb)
    with ordinality as categories(item,n)
), parents as (
  insert into amay.categories(id,name,position)
  select item->>'id',item->>'name',n from seed where item->>'parent' is null returning id
)
insert into amay.subcategories(id,name,category_id,position)
select item->>'id',item->>'name',parents.id,n from seed join parents on parents.id=item->>'parent';
commit;

select (select count(*) from amay.categories) as categories,
       (select count(*) from amay.subcategories) as subcategories,
       (select count(*) from amay.products) as products;
