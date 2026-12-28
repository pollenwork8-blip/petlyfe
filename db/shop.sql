-- PetLyfe Shop: products the owner adds in the admin console, and the orders
-- pet owners place and pay for through Ozow.
--
-- Run this file in the Supabase SQL editor, or run db/run-all.sql. Safe to run
-- again.
--
-- Products are public to read, so the Shop screen works for any signed-in
-- account. Only the server (service key, admin console route) writes products.
-- Orders are created only by place_shop_order(), which uses the product prices
-- in the database, never a price sent by the browser. An order is paid only
-- when Ozow confirms the payment and api/ozow-notify.ts calls pay_shop_order().

create sequence if not exists public.shop_order_no_seq
  as bigint minvalue 1001 start with 1001 increment by 1 cache 1;

-- One product in the shop. `stock` empty (null) means no limit is tracked;
-- 0 means sold out. `photo` holds the public address of the product photo.
create table if not exists public.shop_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  price numeric(10,2) not null check (price > 0 and price <= 1000000),
  category text not null default '' check (char_length(category) <= 40),
  photo text not null default '',
  stock integer check (stock is null or stock >= 0),
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shop_products_order
  on public.shop_products (active, sort, created_at desc);

-- One order. `items` is a copy of what was bought at the price of that moment,
-- so a later price change never changes an old order. `status` is the payment
-- state; `fulfilment` is the owner's packing and sending progress.
create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  address jsonb not null default '{}'::jsonb,
  note text not null default '',
  items jsonb not null default '[]'::jsonb,
  total numeric(10,2) not null check (total >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  fulfilment text not null default 'new' check (fulfilment in ('new', 'packed', 'sent', 'done')),
  reference text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shop_orders_by_user
  on public.shop_orders (user_id, created_at desc);

alter table public.shop_products enable row level security;
alter table public.shop_orders enable row level security;

revoke all on public.shop_products from anon, authenticated;
grant select on public.shop_products to anon, authenticated;
grant select, insert, update, delete on public.shop_products to service_role;

revoke all on public.shop_orders from anon, authenticated;
grant select on public.shop_orders to authenticated;
grant select, insert, update, delete on public.shop_orders to service_role;

revoke all on sequence public.shop_order_no_seq from public, anon, authenticated;
grant usage, select on sequence public.shop_order_no_seq to service_role;

drop policy if exists "shop products are public" on public.shop_products;
create policy "shop products are public" on public.shop_products
  for select to anon, authenticated using (true);

drop policy if exists "people read their own shop orders" on public.shop_orders;
create policy "people read their own shop orders" on public.shop_orders
  for select to authenticated using (user_id = auth.uid());

-- Place an order for the signed-in account. The browser sends only product ids
-- and amounts. Prices, names and totals come from shop_products here. Returns
--   { ok: true, id, order_no, total }
-- or { ok: false, error: signed-out | empty | items | details | unavailable | stock }.
create or replace function public.place_shop_order(
  p_items jsonb,
  p_name text default '',
  p_email text default '',
  p_phone text default '',
  p_address jsonb default '{}'::jsonb,
  p_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_name text := left(trim(coalesce(p_name, '')), 80);
  v_email text := left(lower(trim(coalesce(p_email, ''))), 120);
  v_phone text := left(trim(coalesce(p_phone, '')), 40);
  v_note text := left(trim(coalesce(p_note, '')), 400);
  v_address jsonb := case when jsonb_typeof(coalesce(p_address, '{}'::jsonb)) = 'object'
    then p_address else '{}'::jsonb end;
  v_items jsonb := '[]'::jsonb;
  v_total numeric(10,2) := 0;
  v_row record;
  v_id uuid;
  v_no text;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'signed-out');
  end if;
  if p_items is null
    or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) = 0
    or jsonb_array_length(p_items) > 30 then
    return jsonb_build_object('ok', false, 'error', 'empty');
  end if;
  if v_name = '' or (v_email = '' and v_phone = '') then
    return jsonb_build_object('ok', false, 'error', 'details');
  end if;

  -- Every line must name a product id and a whole amount from 1 to 20.
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as i(id text, qty int)
    where i.id is null
      or i.id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or i.qty is null
      or i.qty < 1
      or i.qty > 20
  ) then
    return jsonb_build_object('ok', false, 'error', 'items');
  end if;

  -- Every line must name an active product.
  if (
    select count(distinct i.id)
    from jsonb_to_recordset(p_items) as i(id text, qty int)
  ) <> (
    select count(*)
    from public.shop_products p
    where p.active
      and p.id::text in (select i.id from jsonb_to_recordset(p_items) as i(id text, qty int))
  ) then
    return jsonb_build_object('ok', false, 'error', 'unavailable');
  end if;

  -- Prices come from the database. A missing stock number means no limit.
  for v_row in
    select p.id, p.name, p.price, p.stock, sum(i.qty)::int as qty
    from jsonb_to_recordset(p_items) as i(id text, qty int)
    join public.shop_products p on p.id = i.id::uuid
    where p.active
    group by p.id, p.name, p.price, p.stock
  loop
    if v_row.stock is not null and v_row.stock < v_row.qty then
      return jsonb_build_object('ok', false, 'error', 'stock', 'name', v_row.name);
    end if;
    v_total := v_total + (v_row.price * v_row.qty);
    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'id', v_row.id,
        'name', v_row.name,
        'price', v_row.price,
        'qty', v_row.qty
      )
    );
  end loop;

  if jsonb_array_length(v_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'empty');
  end if;

  v_no := 'PL-' || to_char(now(), 'YYYY') || '-' || nextval('public.shop_order_no_seq');

  insert into public.shop_orders (order_no, user_id, name, email, phone, address, note, items, total)
  values (v_no, me, v_name, v_email, v_phone, v_address, v_note, v_items, round(v_total, 2))
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'order_no', v_no, 'total', round(v_total, 2));
end;
$$;

revoke all on function public.place_shop_order(jsonb, text, text, text, jsonb, text) from public, anon;
grant execute on function public.place_shop_order(jsonb, text, text, text, jsonb, text) to authenticated, service_role;

-- Mark an order paid when Ozow confirms the payment. Called only by the server
-- (api/ozow-notify.ts) with the service key. A repeated call for the same
-- reference adds nothing. Stock numbers go down once, and never below zero.
create or replace function public.pay_shop_order(
  p_reference text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.shop_orders%rowtype;
  v_item jsonb;
  v_qty int;
begin
  if p_reference is null or p_reference = '' then
    return false;
  end if;
  select * into v_order
  from public.shop_orders
  where reference = p_reference
  limit 1
  for update;
  if not found then
    return false;
  end if;
  if v_order.status = 'paid' then
    return true;
  end if;
  if v_order.status <> 'pending' then
    return false;
  end if;

  update public.shop_orders
  set status = 'paid', paid_at = now(), updated_at = now()
  where id = v_order.id;

  for v_item in select jsonb_array_elements(v_order.items)
  loop
    v_qty := coalesce((v_item ->> 'qty')::int, 0);
    if v_qty > 0 then
      update public.shop_products
      set stock = greatest(stock - v_qty, 0), updated_at = now()
      where id = (v_item ->> 'id')::uuid
        and stock is not null;
    end if;
  end loop;

  return true;
end;
$$;

revoke all on function public.pay_shop_order(text) from public, anon, authenticated;
grant execute on function public.pay_shop_order(text) to service_role;

-- Product photos in a public bucket. The admin console uploads through
-- api/admin.ts with the service key, so the browser never holds that key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop', 'shop', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
