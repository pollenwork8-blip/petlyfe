-- Market listings, shared between devices.
--
-- Before this, an approved listing lived in one browser's saved data, so the
-- admin console and the owner had to use the same device. Listings now live
-- here: anyone may read an approved listing, an owner may read and change only
-- their own application, and the admin function reviews applications with the
-- service key.
--
-- Contact email, proof of qualification and decline reasons sit in a second
-- table that no anonymous visitor can read. Only the owner and the service role
-- can see them.
--
-- The paid listing month gates who may send or change a listing and which
-- approved listings stay public. That helper comes from db/listing.sql, so run
-- db/listing.sql first.
--
-- Safe to run again on a fresh project.

create table if not exists public.market_listings (
  id bigint primary key,
  submitted_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  business text not null,
  phone text not null default '',
  areas text not null default '',
  services text not null default '',
  experience text not null default '',
  insurance text not null default '',
  qualification text not null default '',
  vehicle text not null default '',
  about text not null default '',
  logo text,
  cover text,
  gallery jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists market_listings_by_status
  on public.market_listings (status, submitted_at desc);
create index if not exists market_listings_by_owner
  on public.market_listings (submitted_by, submitted_at desc);

create table if not exists public.market_listing_private (
  listing_id bigint primary key references public.market_listings (id) on delete cascade,
  owner text not null default '',
  email text not null default '',
  -- {name, type, path}: a file in the private pet-docs bucket.
  proof jsonb,
  decline_reason text not null default '',
  created_at timestamptz not null default now()
);

alter table public.market_listings enable row level security;
alter table public.market_listing_private enable row level security;

-- Policies are dropped first so this file can run again unchanged.
drop policy if exists "approved listings are public" on public.market_listings;
drop policy if exists "owners read their own listing" on public.market_listings;
drop policy if exists "owners send a listing" on public.market_listings;
drop policy if exists "owners change a pending listing" on public.market_listings;
drop policy if exists "owners withdraw a pending listing" on public.market_listings;
drop policy if exists "owners read their own details" on public.market_listing_private;
drop policy if exists "owners add their own details" on public.market_listing_private;
drop policy if exists "owners change their own details" on public.market_listing_private;
drop policy if exists "owners remove their own details" on public.market_listing_private;

-- The public card and profile read only approved listings. No sign-in is needed
-- to read one, because a shared Market link should open for anyone.
drop policy if exists "approved listings are public" on public.market_listings;
create policy "approved listings are public" on public.market_listings
  for select to anon, authenticated
  using (status = 'approved' and public.listing_active(submitted_by));

-- An owner sees the application whatever its status, so a pending or declined
-- one still shows on their Market screen.
drop policy if exists "owners read their own listing" on public.market_listings;
create policy "owners read their own listing" on public.market_listings
  for select to authenticated using (submitted_by = auth.uid());

drop policy if exists "owners send a listing" on public.market_listings;
create policy "owners send a listing" on public.market_listings
  for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and status = 'pending'
    and public.listing_active(auth.uid())
  );

-- A declined application can be sent again. It always goes back to pending, so
-- an owner can never approve themselves. Both the old and the new row need an
-- active listing month.
drop policy if exists "owners change a pending listing" on public.market_listings;
create policy "owners change a pending listing" on public.market_listings
  for update to authenticated
  using (
    submitted_by = auth.uid()
    and status in ('pending','rejected')
    and public.listing_active(auth.uid())
  )
  with check (
    submitted_by = auth.uid()
    and status = 'pending'
    and public.listing_active(auth.uid())
  );

drop policy if exists "owners withdraw a pending listing" on public.market_listings;
create policy "owners withdraw a pending listing" on public.market_listings
  for delete to authenticated
  using (submitted_by = auth.uid() and status in ('pending','rejected'));

-- The private details belong to the owner of the listing they point at.
drop policy if exists "owners read their own details" on public.market_listing_private;
create policy "owners read their own details" on public.market_listing_private
  for select to authenticated
  using (exists (
    select 1 from public.market_listings l
    where l.id = listing_id and l.submitted_by = auth.uid()
  ));

drop policy if exists "owners add their own details" on public.market_listing_private;
create policy "owners add their own details" on public.market_listing_private
  for insert to authenticated
  with check (
    public.listing_active(auth.uid())
    and exists (
      select 1 from public.market_listings l
      where l.id = listing_id and l.submitted_by = auth.uid()
    )
  );

drop policy if exists "owners change their own details" on public.market_listing_private;
create policy "owners change their own details" on public.market_listing_private
  for update to authenticated
  using (
    public.listing_active(auth.uid())
    and exists (
      select 1 from public.market_listings l
      where l.id = listing_id and l.submitted_by = auth.uid()
    )
  )
  with check (
    public.listing_active(auth.uid())
    and exists (
      select 1 from public.market_listings l
      where l.id = listing_id and l.submitted_by = auth.uid()
    )
  );

drop policy if exists "owners remove their own details" on public.market_listing_private;
create policy "owners remove their own details" on public.market_listing_private
  for delete to authenticated
  using (exists (
    select 1 from public.market_listings l
    where l.id = listing_id and l.submitted_by = auth.uid()
  ));

grant select on public.market_listings to anon;
grant select, insert, update, delete on public.market_listings to authenticated;
grant select, insert, update, delete on public.market_listing_private to authenticated;
-- The admin function reviews the queue with the service key.
grant select, insert, update, delete on public.market_listings to service_role;
grant select, insert, update, delete on public.market_listing_private to service_role;
