-- PetLyfe: all database changes, in run order.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Every part is safe to run again. Base tables (app_state, launch_waitlist, waitlist) must already exist.

-- =====================================================================
-- FILE: db/plus.sql
-- =====================================================================
-- PetLyfe Plus: one paid plan per account (PetLyfe Care).
--
-- A row is active while `until` is in the future. The app reads its own row to
-- show or hide a paid feature. Only the server writes, so a browser cannot give
-- itself the plan. An account gets its first 3 months free once, through
-- start_care_trial() below. Run this file in the Supabase SQL editor.

create table if not exists public.plus_subs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  since timestamptz not null default now(),
  until timestamptz not null,
  source text not null default 'ozow',
  updated timestamptz not null default now()
);

-- One row per payment that added time, so a repeated notification from Ozow
-- cannot add the same month twice.
create table if not exists public.plus_grants (
  reference text primary key,
  user_id uuid not null,
  created timestamptz not null default now()
);

alter table public.plus_subs enable row level security;

grant select on public.plus_subs to authenticated;
grant select, insert, update, delete on public.plus_subs to service_role;
grant select, insert on public.plus_grants to service_role;

drop policy if exists "read own plan" on public.plus_subs;
create policy "read own plan" on public.plus_subs
  for select to authenticated using (user_id = auth.uid());

-- Add months to a plan. It starts from today, or from the day the current plan
-- ends when that is later, so two payments never lose time.
--
-- A payment reference is recorded first. If the same reference arrives again,
-- the function returns the current end date and adds nothing.
create or replace function public.grant_plus(
  p_user uuid,
  p_months int default 1,
  p_source text default 'ozow',
  p_reference text default null
) returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_until timestamptz;
  v_months int := greatest(coalesce(p_months, 1), 1);
begin
  if p_reference is not null then
    insert into public.plus_grants (reference, user_id)
    values (p_reference, p_user)
    on conflict (reference) do nothing;
    if not found then
      select until into v_until from public.plus_subs where user_id = p_user;
      return v_until;
    end if;
  end if;

  insert into public.plus_subs as plan (user_id, until, source)
  values (p_user, now() + (v_months || ' months')::interval, p_source)
  on conflict (user_id) do update
    set until = greatest(plan.until, now()) + (v_months || ' months')::interval,
        source = excluded.source,
        updated = now()
  returning until into v_until;

  return v_until;
end;
$$;

revoke all on function public.grant_plus(uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.grant_plus(uuid, int, text, text) to service_role;

-- One row per account that started its free first 3 months of PetLyfe Care, so
-- the trial can never be started twice.
create table if not exists public.plus_trials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  started_at timestamptz not null default now()
);

alter table public.plus_trials enable row level security;
grant select, insert, update, delete on public.plus_trials to service_role;

-- The free first 3 months of PetLyfe Care. An account can start it once, and
-- only when it has never had a Care month (free or paid). The account comes
-- from the sign-in, so a browser cannot give the trial to anyone else.
-- Returns started, used or signed-out.
create or replace function public.start_care_trial()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return 'signed-out';
  end if;
  if exists (select 1 from public.plus_subs where user_id = me) then
    return 'used';
  end if;
  insert into public.plus_trials (user_id)
  values (me)
  on conflict (user_id) do nothing;
  if not found then
    return 'used';
  end if;
  insert into public.plus_subs (user_id, since, until, source)
  values (me, now(), now() + interval '3 months', 'trial')
  on conflict (user_id) do nothing;
  if not found then
    return 'used';
  end if;
  return 'started';
end;
$$;

revoke all on function public.start_care_trial() from public, anon;
grant execute on function public.start_care_trial() to authenticated, service_role;

-- To switch the plan on by hand for one account (for example a test account):
--   select public.grant_plus('<user uuid here>', 1, 'manual', null);


-- =====================================================================
-- FILE: db/listing.sql
-- =====================================================================
-- Market listing: a business gets its first 3 months free, then pays for its own
-- listing, separate from PetLyfe Plus.
--
-- A row is active while `until` is in the future. The app reads its own row to
-- show or hide the listing form. Only the server writes, so a browser cannot
-- give itself a month. Run this file in the Supabase SQL editor.
--
-- listing_active() is defined here. The database rules in db/market.sql,
-- db/care.sql and db/launch.sql use it, so run this file before them.

create table if not exists public.listing_subs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  since timestamptz not null default now(),
  until timestamptz not null,
  source text not null default 'ozow',
  updated timestamptz not null default now()
);

-- One row per payment that added time, so a repeated notification from Ozow
-- cannot add the same month twice.
create table if not exists public.listing_grants (
  reference text primary key,
  user_id uuid not null,
  created timestamptz not null default now()
);

-- One row per account that started its free first 3 months, so the trial can
-- never be started twice.
create table if not exists public.listing_trials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  started_at timestamptz not null default now()
);

alter table public.listing_subs enable row level security;
alter table public.listing_trials enable row level security;
grant select on public.listing_subs to authenticated;
grant select, insert, update, delete on public.listing_subs to service_role;
grant select, insert on public.listing_grants to service_role;
grant select, insert, update, delete on public.listing_trials to service_role;

drop policy if exists "read own listing month" on public.listing_subs;
create policy "read own listing month" on public.listing_subs
  for select to authenticated using (user_id = auth.uid());

-- Whether an account has a listing month right now (the free first 3 months or
-- a paid month). With no argument it checks the signed-in account. The public
-- Market rules pass the listing owner, so an expired listing stops showing
-- without being deleted.
create or replace function public.listing_active(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user is not null
    and exists (
      select 1
      from public.listing_subs month
      where month.user_id = p_user
        and month.until > now()
    );
$$;

revoke all on function public.listing_active(uuid) from public;
grant execute on function public.listing_active(uuid) to anon, authenticated, service_role;

-- Add months to a listing. It starts from today, or from the day the current
-- month ends when that is later, so two payments never lose time.
--
-- A payment reference is recorded first. If the same reference arrives again,
-- the function returns the current end date and adds nothing.
create or replace function public.grant_listing(
  p_user uuid,
  p_months int default 1,
  p_source text default 'ozow',
  p_reference text default null
) returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_until timestamptz;
  v_months int := greatest(coalesce(p_months, 1), 1);
begin
  if p_reference is not null then
    insert into public.listing_grants (reference, user_id)
    values (p_reference, p_user)
    on conflict (reference) do nothing;
    if not found then
      select until into v_until from public.listing_subs where user_id = p_user;
      return v_until;
    end if;
  end if;

  insert into public.listing_subs as month (user_id, until, source)
  values (p_user, now() + (v_months || ' months')::interval, p_source)
  on conflict (user_id) do update
    set until = greatest(month.until, now()) + (v_months || ' months')::interval,
        source = excluded.source,
        updated = now()
  returning until into v_until;

  return v_until;
end;
$$;

revoke all on function public.grant_listing(uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.grant_listing(uuid, int, text, text) to service_role;

-- The free first 3 months of a Market listing. An account can start it once,
-- and only when it has never had a listing month (free or paid). The account
-- comes from the sign-in, so a browser cannot give the trial to anyone else.
-- Returns started, used or signed-out.
create or replace function public.start_listing_trial()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return 'signed-out';
  end if;
  if exists (select 1 from public.listing_subs where user_id = me) then
    return 'used';
  end if;
  insert into public.listing_trials (user_id)
  values (me)
  on conflict (user_id) do nothing;
  if not found then
    return 'used';
  end if;
  insert into public.listing_subs (user_id, since, until, source)
  values (me, now(), now() + interval '3 months', 'trial')
  on conflict (user_id) do nothing;
  return 'started';
end;
$$;

revoke all on function public.start_listing_trial() from public, anon;
grant execute on function public.start_listing_trial() to authenticated, service_role;

-- To open one listing month by hand for a business:
--   select public.grant_listing('<user uuid here>', 1, 'manual', null);


-- =====================================================================
-- FILE: db/care.sql
-- =====================================================================
-- PetLyfe Care gate: refuse cloud saves and file uploads when Care is off.
--
-- Run this file in the Supabase SQL editor, after db/plus.sql and
-- db/listing.sql. Safe to run again.
--
-- Care is on while the account has a plus_subs row whose `until` is in the
-- future. These rules run in the database, so an old app or a direct call
-- cannot skip them.

-- Whether the signed-in account has PetLyfe Care right now.
create or replace function public.care_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.plus_subs plan
    where plan.user_id = auth.uid()
      and plan.until > now()
  );
$$;

revoke all on function public.care_active() from public, anon;
grant execute on function public.care_active() to authenticated, service_role;

-- 1. Cloud saves -------------------------------------------------------------
--
-- A trigger guards every write to public.app_state. That includes the
-- save_app_state() function, which runs with elevated rights and would
-- otherwise skip row-level security. The service key stays allowed, so admin
-- tools and server jobs keep working.

create or replace function public.care_guard_app_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if not public.care_active() then
    raise exception 'PetLyfe Care is off for this account' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.care_guard_app_state() from public, anon, authenticated;

drop trigger if exists care_guard_app_state on public.app_state;
create trigger care_guard_app_state
  before insert or update on public.app_state
  for each row execute function public.care_guard_app_state();

-- Replace every write rule on app_state with Care-only rules, so a direct REST
-- write is refused too. Reading your own copy stays open.
do $$
declare pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'app_state'
      and cmd in ('INSERT', 'UPDATE', 'ALL')
  loop
    execute format('drop policy %I on public.app_state', pol.policyname);
  end loop;
end $$;

grant select, insert, update on public.app_state to authenticated;

drop policy if exists "care reads own state" on public.app_state;
create policy "care reads own state" on public.app_state
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "care inserts own state" on public.app_state;
create policy "care inserts own state" on public.app_state
  for insert to authenticated
  with check (user_id = auth.uid() and public.care_active());

drop policy if exists "care updates own state" on public.app_state;
create policy "care updates own state" on public.app_state
  for update to authenticated
  using (user_id = auth.uid() and public.care_active())
  with check (user_id = auth.uid() and public.care_active());

-- 2. File uploads ------------------------------------------------------------
--
-- Uploads to the two file buckets need a paid plan: PetLyfe Care for cloud
-- files, or an active Market listing month for listing photos and proof. Old
-- upload rules that mention these buckets are removed, so a direct call cannot
-- use them to bypass the new rules. Reading and deleting your own files stays
-- open after a plan ends.

do $$
declare pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and cmd in ('INSERT', 'UPDATE', 'ALL')
      and (
        coalesce(qual, '') ~ '(pet-media|pet-docs)'
        or coalesce(with_check, '') ~ '(pet-media|pet-docs)'
      )
  loop
    execute format('drop policy %I on storage.objects', pol.policyname);
  end loop;
end $$;

drop policy if exists "care media upload" on storage.objects;
create policy "care media upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );

drop policy if exists "care media change" on storage.objects;
create policy "care media change" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  )
  with check (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );

drop policy if exists "care doc upload" on storage.objects;
create policy "care doc upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );

drop policy if exists "care doc change" on storage.objects;
create policy "care doc change" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'pet-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  )
  with check (
    bucket_id = 'pet-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );


-- =====================================================================
-- FILE: db/push.sql
-- =====================================================================
-- Push messages: one row per phone that asked for them.
--
-- The app writes a row when the owner turns push on, and removes it when they
-- turn it off. A daily job reads the rows and sends the message, so a reminder
-- arrives even when the app is closed. The endpoint, p256dh and auth values are
-- the phone's own push address; they are not a password to anything else.

create table if not exists public.push_subs (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created timestamptz not null default now()
);

create index if not exists push_subs_by_user on public.push_subs (user_id);

alter table public.push_subs enable row level security;

grant select, insert, update, delete on public.push_subs to authenticated;
-- The server reads every phone with its own key. That role needs the rights
-- too: row level security does not work around a missing table grant.
grant select, insert, update, delete on public.push_subs to service_role;

drop policy if exists "read own push phones" on public.push_subs;
create policy "read own push phones" on public.push_subs
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "add own push phone" on public.push_subs;
create policy "add own push phone" on public.push_subs
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "update own push phone" on public.push_subs;
create policy "update own push phone" on public.push_subs
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "remove own push phone" on public.push_subs;
create policy "remove own push phone" on public.push_subs
  for delete to authenticated using (user_id = auth.uid());


-- =====================================================================
-- FILE: db/market.sql
-- =====================================================================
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


-- =====================================================================
-- FILE: db/ozow.sql
-- =====================================================================
/**
 * Payments started through Ozow.
 *
 * The server writes every row. A signed-in person may read only their own rows,
 * so Billing can show their payments; nobody can mark their own payment paid.
 * Run this file in the Supabase SQL editor.
 */
create table if not exists public.ozow_payments (
  reference text primary key,
  user_id uuid references auth.users (id) on delete set null,
  amount numeric(10, 2) not null check (amount > 0),
  /** What the customer bought, e.g. the collar colour. */
  detail text not null default '',
  /** New, Pending, Complete, Cancelled, Error or Abandoned. */
  status text not null default 'New',
  transaction_id text not null default '',
  is_test boolean not null default false,
  status_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A table made by an older version of this file has no owner column yet.
alter table public.ozow_payments
  add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists ozow_payments_user
  on public.ozow_payments (user_id, created_at desc);

alter table public.ozow_payments enable row level security;

revoke all on public.ozow_payments from anon, authenticated;
grant select on public.ozow_payments to authenticated;
grant all on public.ozow_payments to service_role;

drop policy if exists "read own payments" on public.ozow_payments;
create policy "read own payments" on public.ozow_payments
  for select to authenticated using (user_id = auth.uid());


-- =====================================================================
-- FILE: db/launch.sql
-- =====================================================================
-- Launch work: reports, blocks, email reminders and the file store.
-- Applied to the PetLyfe project (zlcmtkxebwpalrybwrik) on 11 December 2026.
-- Needs db/care.sql and db/listing.sql for the paid upload rules.
-- Safe to run again on a fresh project.

create table if not exists public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  post_id text not null,
  reporter uuid references auth.users (id) on delete set null,
  reason text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.forum_blocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  blocked_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);

create table if not exists public.reminder_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- One row per reminder and day, so a retry cannot mail the same reminder twice.
create table if not exists public.reminder_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_key text not null,
  sent_on date not null default current_date,
  primary key (user_id, item_key, sent_on)
);

alter table public.forum_reports enable row level security;
alter table public.forum_blocks enable row level security;
alter table public.reminder_prefs enable row level security;
alter table public.reminder_sends enable row level security;

grant insert on public.forum_reports to authenticated;
grant select, insert, delete on public.forum_blocks to authenticated;
grant select, insert, update on public.reminder_prefs to authenticated;

-- The daily reminder job runs as service_role. Without these grants PostgREST
-- answers 403 ("permission denied for table"), because RLS bypass is not enough.
grant select, insert, update, delete on public.reminder_prefs to service_role;
grant select, insert, update, delete on public.reminder_sends to service_role;
grant select, insert, update, delete on public.app_state to service_role;
grant select on public.forum_reports to service_role;
grant select on public.forum_blocks to service_role;

drop policy if exists "send a report" on public.forum_reports;
create policy "send a report" on public.forum_reports
  for insert to authenticated with check (reporter = auth.uid());
drop policy if exists "see own blocks" on public.forum_blocks;
create policy "see own blocks" on public.forum_blocks
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "add a block" on public.forum_blocks;
create policy "add a block" on public.forum_blocks
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "remove a block" on public.forum_blocks;
create policy "remove a block" on public.forum_blocks
  for delete to authenticated using (user_id = auth.uid());
drop policy if exists "see own reminder prefs" on public.reminder_prefs;
create policy "see own reminder prefs" on public.reminder_prefs
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "set own reminder prefs" on public.reminder_prefs;
create policy "set own reminder prefs" on public.reminder_prefs
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own reminder prefs" on public.reminder_prefs;
create policy "change own reminder prefs" on public.reminder_prefs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Storage: public media for photos that are shared, private documents for the rest.
-- Uploads need a paid plan: PetLyfe Care for cloud files, or an active Market
-- listing month for listing photos and proof. Reading and deleting your own
-- files stays open after a plan ends.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-media', 'pet-media', true, 8388608, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 8388608;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-docs', 'pet-docs', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','text/plain'])
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "own media upload" on storage.objects;
create policy "own media upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );
drop policy if exists "own media change" on storage.objects;
create policy "own media change" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  )
  with check (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );
drop policy if exists "own media delete" on storage.objects;
create policy "own media delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pet-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media is public" on storage.objects;
create policy "media is public" on storage.objects
  for select to public using (bucket_id = 'pet-media');
drop policy if exists "own doc upload" on storage.objects;
create policy "own doc upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );
drop policy if exists "own doc read" on storage.objects;
create policy "own doc read" on storage.objects
  for select to authenticated
  using (bucket_id = 'pet-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own doc delete" on storage.objects;
create policy "own doc delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pet-docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- Market enquiries from the PetLyfe pick cards. Anyone may send one; only the
-- admin account may read the list or mark an entry done.
create table if not exists public.market_enquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  business text not null,
  groomer_id text not null,
  kind text not null default 'enquiry' check (kind in ('enquiry','claim')),
  name text not null,
  contact text not null,
  suburb text not null default '',
  message text not null default '',
  user_email text not null default '',
  status text not null default 'new' check (status in ('new','done'))
);
alter table public.market_enquiries enable row level security;
drop policy if exists "anyone can send an enquiry" on public.market_enquiries;
create policy "anyone can send an enquiry" on public.market_enquiries
  for insert to anon, authenticated with check (true);
drop policy if exists "admin reads enquiries" on public.market_enquiries;
create policy "admin reads enquiries" on public.market_enquiries
  for select to authenticated using ((auth.jwt() ->> 'email') = 'synca@petlyfe.co.za');
drop policy if exists "admin closes enquiries" on public.market_enquiries;
create policy "admin closes enquiries" on public.market_enquiries
  for update to authenticated using ((auth.jwt() ->> 'email') = 'synca@petlyfe.co.za')
  with check ((auth.jwt() ->> 'email') = 'synca@petlyfe.co.za');
grant insert on public.market_enquiries to anon, authenticated;
-- The server routes read the list and save seller signups with the service key.
grant select, insert, update on public.market_enquiries to service_role;

-- A phone that asked for the launch alert without an account. The launch page
-- saves a push address with the email on the waitlist, so the send at launch
-- needs no sign-in. Only the service key writes or reads this table.
create table if not exists public.launch_push (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  email text not null default '',
  endpoint text not null unique,
  p256dh text not null,
  auth text not null
);

alter table public.launch_push enable row level security;
grant select, insert, update, delete on public.launch_push to service_role;
grant usage, select on sequence public.launch_push_id_seq to service_role;

-- The launch send works in bites: it mails and pushes a batch, marks the rows,
-- and the next call carries on. So a long list never runs past the function's
-- time limit, and a second call cannot mail the same name twice.
alter table public.launch_waitlist add column if not exists mailed_at timestamptz;
alter table public.launch_push add column if not exists pushed_at timestamptz;
grant update on public.launch_waitlist to service_role;


-- =====================================================================
-- FILE: db/community.sql
-- =====================================================================
-- Friends and estate groups: shared between devices.
--
-- Every row is one account's own work, and row-level security says so: anyone
-- may read the feed, but a post, reply, like or membership can only be written
-- or removed by the account that owns it. The open timeline is a single forum
-- row with is_timeline = true and no members.

create table if not exists public.forums (
  id text primary key,
  name text not null,
  estate text not null default '',
  address text not null default '',
  is_timeline boolean not null default false,
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.forum_members (
  forum_id text not null references public.forums (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  address text not null default '',
  joined_at timestamptz not null default now(),
  primary key (forum_id, user_id)
);

-- One estate group per account; the open timeline has no membership at all.
create unique index if not exists forum_members_one_group
  on public.forum_members (user_id)
  where forum_id <> 'petlyfe-timeline';

create table if not exists public.forum_posts (
  id text primary key,
  forum_id text not null references public.forums (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author text not null default '',
  body text not null default '',
  photo text,
  feeling text,
  place text,
  pet_photo text,
  created_at timestamptz not null default now()
);

-- Existing projects: add the post details columns when the table is already there.
alter table public.forum_posts add column if not exists feeling text;
alter table public.forum_posts add column if not exists place text;
alter table public.forum_posts add column if not exists pet_photo text;

create index if not exists forum_posts_forum
  on public.forum_posts (forum_id, created_at desc);

create table if not exists public.forum_likes (
  post_id text not null references public.forum_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.forum_replies (
  id text primary key,
  post_id text not null references public.forum_posts (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author text not null default '',
  body text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists forum_replies_post
  on public.forum_replies (post_id, created_at);

alter table public.forums enable row level security;
alter table public.forum_members enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_likes enable row level security;
alter table public.forum_replies enable row level security;

grant select on public.forums, public.forum_members, public.forum_posts, public.forum_likes, public.forum_replies
  to anon, authenticated;
grant insert, update, delete on public.forums, public.forum_members, public.forum_posts, public.forum_likes, public.forum_replies
  to authenticated;

drop policy if exists "forums are readable" on public.forums;
create policy "forums are readable" on public.forums
  for select to public using (true);
drop policy if exists "start a group" on public.forums;
create policy "start a group" on public.forums
  for insert to authenticated with check (not is_timeline);

drop policy if exists "members are readable" on public.forum_members;
create policy "members are readable" on public.forum_members
  for select to public using (true);
drop policy if exists "join a group" on public.forum_members;
create policy "join a group" on public.forum_members
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own membership" on public.forum_members;
create policy "change own membership" on public.forum_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "leave a group" on public.forum_members;
create policy "leave a group" on public.forum_members
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "posts are readable" on public.forum_posts;
create policy "posts are readable" on public.forum_posts
  for select to public using (true);
drop policy if exists "write own post" on public.forum_posts;
create policy "write own post" on public.forum_posts
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "edit own post" on public.forum_posts;
create policy "edit own post" on public.forum_posts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own post" on public.forum_posts;
create policy "delete own post" on public.forum_posts
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "likes are readable" on public.forum_likes;
create policy "likes are readable" on public.forum_likes
  for select to public using (true);
drop policy if exists "like a post" on public.forum_likes;
create policy "like a post" on public.forum_likes
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "unlike a post" on public.forum_likes;
create policy "unlike a post" on public.forum_likes
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "replies are readable" on public.forum_replies;
create policy "replies are readable" on public.forum_replies
  for select to public using (true);
drop policy if exists "write own reply" on public.forum_replies;
create policy "write own reply" on public.forum_replies
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "edit own reply" on public.forum_replies;
create policy "edit own reply" on public.forum_replies
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own reply" on public.forum_replies;
create policy "delete own reply" on public.forum_replies
  for delete to authenticated using (user_id = auth.uid());

insert into public.forums (id, name, estate, is_timeline, created_by_name)
values ('petlyfe-timeline', 'Friends', 'Everyone', true, 'PetLyfe')
on conflict (id) do nothing;

-- One welcome post, written by the app itself (no account owns it).
insert into public.forum_posts (id, forum_id, user_id, author, body)
values (
  'welcome-to-friends',
  'petlyfe-timeline',
  null,
  'PetLyfe',
  'Welcome to Friends. Say hello, share a photo of your pet, or ask the other pet parents a question.'
)
on conflict (id) do nothing;

-- Other devices hear about a new post, like or reply without reloading.
do $$ begin
  alter publication supabase_realtime add table public.forums;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_members;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_posts;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_likes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_replies;
exception when duplicate_object then null; end $$;


-- =====================================================================
-- FILE: db/handles.sql
-- =====================================================================
-- Pet Friends handles: one username per account, claimed once and changed in Account.
--
-- The unique keys make a handle unavailable to every device, and the format
-- check matches USERNAME_PATTERN in the app: start with a letter, then 2 to 19
-- letters, numbers or underscores. Run this file in the Supabase SQL editor.

create table if not exists public.handles (
  username text primary key
    constraint handles_username_format check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.handles enable row level security;
revoke all on public.handles from anon, authenticated;
grant select, insert, update, delete on public.handles to service_role;

-- Claim the first handle for the signed-in account. Returns what the app
-- expects: claimed, taken, locked, invalid or signed-out. An account with a
-- handle keeps it here; change_handle() below changes it later.
create or replace function public.claim_handle(p_username text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return 'signed-out';
  end if;
  if p_username is null or p_username !~ '^[a-z][a-z0-9_]{2,19}$' then
    return 'invalid';
  end if;
  if exists (select 1 from public.handles where user_id = me) then
    return 'locked';
  end if;
  begin
    insert into public.handles (username, user_id)
    values (p_username, me);
  exception
    when unique_violation then
      if exists (select 1 from public.handles where user_id = me) then
        return 'locked';
      end if;
      return 'taken';
  end;
  return 'claimed';
end;
$$;

revoke all on function public.claim_handle(text) from public;
grant execute on function public.claim_handle(text) to authenticated, service_role;

-- Change the signed-in account's handle. The account must already have one
-- (claim_handle sets it). The old username becomes free for others.
-- Returns changed, taken, invalid, missing or signed-out.
create or replace function public.change_handle(p_username text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return 'signed-out';
  end if;
  if p_username is null or p_username !~ '^[a-z][a-z0-9_]{2,19}$' then
    return 'invalid';
  end if;
  if not exists (select 1 from public.handles where user_id = me) then
    return 'missing';
  end if;
  begin
    update public.handles
    set username = p_username
    where user_id = me;
  exception
    when unique_violation then
      return 'taken';
  end;
  return 'changed';
end;
$$;

revoke all on function public.change_handle(text) from public;
grant execute on function public.change_handle(text) to authenticated, service_role;

-- Read the handle that belongs to the signed-in account.
--
-- claim_handle() and change_handle() keep the handle on the account; this
-- function lets a device with no local copy of the handle (a new phone
-- without Care) read it back.
create or replace function public.my_handle()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select username
  from public.handles
  where user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.my_handle() from public;
grant execute on function public.my_handle() to authenticated, service_role;


-- =====================================================================
-- FILE: db/events.sql
-- =====================================================================
-- Events: published by the PetLyfe admin, read by every user.
--
-- Events used to live in one browser's storage, so only the admin could see
-- them. They now live in this database: anyone may read the list, and only an
-- account in public.event_admins may add or remove an event.

create table if not exists public.events (
  id text primary key,
  title text not null,
  event_date date not null,
  place text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists events_by_date on public.events (event_date);

-- The accounts allowed to publish. Start with the PetLyfe owner account.
create table if not exists public.event_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.events enable row level security;
alter table public.event_admins enable row level security;

grant select on public.events to anon, authenticated;
grant insert, delete on public.events to authenticated;
grant select on public.event_admins to authenticated;

drop policy if exists "events are readable" on public.events;
create policy "events are readable" on public.events
  for select to public using (true);
drop policy if exists "admin publishes an event" on public.events;
create policy "admin publishes an event" on public.events
  for insert to authenticated
  with check (exists (select 1 from public.event_admins where user_id = auth.uid()));
drop policy if exists "admin removes an event" on public.events;
create policy "admin removes an event" on public.events
  for delete to authenticated
  using (exists (select 1 from public.event_admins where user_id = auth.uid()));

-- A signed-in account may read its own admin row, which is all the check above needs.
drop policy if exists "read own admin row" on public.event_admins;
create policy "read own admin row" on public.event_admins
  for select to authenticated using (user_id = auth.uid());

insert into public.event_admins (user_id)
values ('95897a04-b306-4281-ac25-4af69d1509b7')
on conflict (user_id) do nothing;

-- A new event reaches open screens without a reload.
do $$ begin
  alter publication supabase_realtime add table public.events;
exception when duplicate_object then null; end $$;


-- =====================================================================
-- FILE: db/downloads.sql
-- =====================================================================
-- App downloads, counted when PetLyfe finishes installing.
--
-- Sign up and log in live in the installed app only, so the admin console needs
-- a count of how many devices installed it. One row per finished install, with
-- the platform and the time. The app reports a row through /api/downloads,
-- which holds the service key; no browser writes or reads this table directly.
--
-- Safe to run again on a fresh project.

create table if not exists public.app_downloads (
  id bigserial primary key,
  platform text not null default 'desktop' check (platform in ('ios','android','desktop')),
  created_at timestamptz not null default now()
);

create index if not exists app_downloads_by_time
  on public.app_downloads (created_at desc);

alter table public.app_downloads enable row level security;

-- No policies: only the server function, which uses the service role, reads the
-- count or adds a row.
revoke all on public.app_downloads from anon, authenticated;

-- The server function adds one row per install with the service role. The
-- bigserial key needs its id sequence too, or every insert fails with 403.
grant insert on public.app_downloads to service_role;
grant usage, select on sequence public.app_downloads_id_seq to service_role;


-- =====================================================================
-- FILE: db/sitter.sql
-- =====================================================================
-- Sitter links: a care page for one pet, shared by a long random link. The
-- page is read-only except for Done taps on today's tasks.
--
-- The owner writes and removes their own rows. No anonymous visitor can read
-- this table: the sitter's page asks the server route (api/enquiries.ts,
-- route=sitter) for one link's sheet, and that route holds the service key and
-- returns only an active link. The server route route=sitter-sync also keeps
-- the active link's weekly tasks in step with the owner's own plan, and
-- route=sitter-watch saves a sitter phone for plan-update pushes.
-- Run this file in the Supabase SQL editor. Safe to run again on a fresh project.

create table if not exists public.sitter_links (
  token text primary key check (token ~ '^[a-f0-9]{48}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  pet_id text not null default '',
  sheet jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sitter_links_by_owner
  on public.sitter_links (user_id, created_at desc);

alter table public.sitter_links enable row level security;

-- Policies are dropped first so this file can run again unchanged.
drop policy if exists "owners read their own sitter links" on public.sitter_links;
drop policy if exists "owners add their own sitter links" on public.sitter_links;
drop policy if exists "owners remove their own sitter links" on public.sitter_links;

drop policy if exists "owners read their own sitter links" on public.sitter_links;
create policy "owners read their own sitter links" on public.sitter_links
  for select to authenticated using (user_id = auth.uid());

-- A link lasts at most 7 days (8 allows for clock drift). There is no owner
-- update policy: a new link replaces the old one, so an owner cannot extend one.
-- Only the server route (route=sitter-sync) updates the weekly tasks in a sheet.
drop policy if exists "owners add their own sitter links" on public.sitter_links;
create policy "owners add their own sitter links" on public.sitter_links
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and expires_at > now()
    and expires_at <= now() + interval '8 days'
  );

drop policy if exists "owners remove their own sitter links" on public.sitter_links;
create policy "owners remove their own sitter links" on public.sitter_links
  for delete to authenticated
  using (user_id = auth.uid());

-- No anonymous visitor reads the table directly; the sitter's page asks the
-- server route, which holds the service key and checks the link.
revoke all on public.sitter_links from anon;
grant select, insert, delete on public.sitter_links to authenticated;
-- The server route updates sheet.week when the owner changes the weekly plan.
grant select, delete, update on public.sitter_links to service_role;

-- Done taps from a sitter link. The server route writes one row after it has
-- checked the link and found the task on today's sheet. The link token is not
-- kept here. Rows stay after a link stops, so the owner still gets taps made
-- while they were away.
create table if not exists public.sitter_ticks (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  pet_id text not null default '',
  tick_date date not null,
  day smallint not null check (day between 0 and 6),
  task_id text not null default '',
  what text not null check (char_length(what) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, pet_id, tick_date, what)
);

create index if not exists sitter_ticks_by_owner
  on public.sitter_ticks (user_id, created_at desc);

alter table public.sitter_ticks enable row level security;

drop policy if exists "owners read their own sitter ticks" on public.sitter_ticks;
create policy "owners read their own sitter ticks" on public.sitter_ticks
  for select to authenticated using (user_id = auth.uid());

-- Only the server route writes a tap, and the owner reads only their own rows.
revoke all on public.sitter_ticks from anon;
grant select on public.sitter_ticks to authenticated;
grant select, insert on public.sitter_ticks to service_role;

-- Sitter phones that asked for a push when the owner changes the weekly tasks.
-- A row belongs to one link token and goes away when the link goes away. Only
-- the server routes read or write this table; no browser has direct access.
create table if not exists public.sitter_push_subs (
  id bigint generated by default as identity primary key,
  token text not null references public.sitter_links (token) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists sitter_push_subs_by_token
  on public.sitter_push_subs (token);

alter table public.sitter_push_subs enable row level security;
revoke all on public.sitter_push_subs from anon, authenticated;
grant select, insert, update, delete on public.sitter_push_subs to service_role;
grant usage, select on sequence public.sitter_push_subs_id_seq to service_role;


-- =====================================================================
-- FILE: db/reset.sql
-- =====================================================================
-- Online account reset: replace the signed-in account's cloud copy with a blank
-- one, stamped with the server's time so every device adopts it on the next
-- load. Also remove the account's other online rows, such as the Market listing,
-- sitter links, Friends posts and reminders, so nothing old stays behind. The
-- account itself, its permanent handle, its paid time and its admin role stay.
-- Only the signed-in account can reset its own rows, and the timestamp cannot be
-- refused by a slow phone clock. Run this file in the Supabase SQL editor. Safe
-- to run again.

create or replace function public.reset_app_state(p_email text, p_data jsonb)
returns table(saved_at timestamptz, applied boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  tbl text;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.app_state (user_id, email, data, saved_at, updated_at)
  values (uid, p_email, p_data, now(), now())
  on conflict (user_id) do update
    set email = excluded.email,
        data = excluded.data,
        saved_at = excluded.saved_at,
        updated_at = now();

  -- Account-owned rows keyed by user_id. Tables from optional features are
  -- touched only when they exist, so this file still runs on an older project.
  foreach tbl in array array[
    'sitter_links',
    'sitter_ticks',
    'forum_members',
    'forum_posts',
    'forum_likes',
    'forum_replies',
    'forum_blocks',
    'place_reviews',
    'place_votes',
    'reminder_prefs',
    'reminder_sends',
    'push_subs',
    'notifications'
  ] loop
    if to_regclass('public.' || tbl) is not null then
      execute format('delete from public.%I where user_id = $1', tbl) using uid;
    end if;
  end loop;

  -- Market listings use submitted_by. The private details cascade with them.
  if to_regclass('public.market_listings') is not null then
    delete from public.market_listings where submitted_by = uid;
  end if;

  -- Reports this account sent to PetLyfe use reporter.
  if to_regclass('public.forum_reports') is not null then
    delete from public.forum_reports where reporter = uid;
  end if;

  return query
    select a.saved_at, true
    from public.app_state a
    where a.user_id = uid;
end;
$$;

revoke all on function public.reset_app_state(text, jsonb) from public, anon;
grant execute on function public.reset_app_state(text, jsonb) to authenticated;


-- =====================================================================
-- FILE: db/admin.sql
-- =====================================================================
-- The Super admin dashboard reads and writes through api/admin.ts.
--
-- That function uses the service key, so this file gives that role the rights
-- it needs on the tables the dashboard shows. Row level security is bypassed
-- for the service role, but a missing table grant still refuses a read.
--
-- Run this file once in the Supabase SQL editor. Safe to run again.

grant select on public.app_state to service_role;
grant select on public.plus_subs to service_role;
grant select on public.push_subs to service_role;
grant select on public.app_downloads to service_role;
grant select on public.ozow_payments to service_role;
grant select on public.launch_waitlist to service_role;
-- The shop's tracker waitlist: the admin reads it, no browser can.
grant select on public.waitlist to service_role;
grant select, insert, delete on public.events to service_role;
grant select, insert on public.market_enquiries to service_role;

-- A manual plan month uses the same function the payment notification uses.
grant execute on function public.grant_plus(uuid, int, text, text) to service_role;

-- To end a plan from the dashboard, the delete must be allowed.
grant delete on public.plus_subs to service_role;


-- =====================================================================
-- FILE: db/notifications.sql
-- =====================================================================
-- Friends notifications: the in-app bell and the pushes that go with it.
--
-- A row belongs to one recipient and records one piece of Friends activity:
--   group_post  someone posted in the recipient's estate group
--   comment     someone commented on the recipient's post
--   like        one or more people liked the recipient's post (batched)
--
-- Each account reads only its own rows and can mark them read. The server
-- route (api/enquiries.ts, route=notify) writes the rows and sends the push to
-- the saved phones. No browser can insert a row.
-- Run this file in the Supabase SQL editor. Safe to run again.

create table if not exists public.notifications (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('group_post', 'comment', 'like')),
  actor_id uuid not null references auth.users (id) on delete cascade,
  actor_name text not null default '',
  actor_ids uuid[] not null default '{}',
  actor_count integer not null default 1 check (actor_count between 1 and 10000),
  post_id text not null default '',
  forum_id text not null default '',
  title text not null default '',
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);

create index if not exists notifications_by_user
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_like_batch
  on public.notifications (user_id, post_id, kind)
  where read_at is null;

alter table public.notifications enable row level security;

drop policy if exists "people read their own notifications" on public.notifications;
create policy "people read their own notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "people mark their own notifications read" on public.notifications;
create policy "people mark their own notifications read" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.notifications from anon;
grant select, update on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;
grant usage, select on sequence public.notifications_id_seq to service_role;

-- The bell updates while the app is open, without a reload.
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;


-- =====================================================================
-- FILE: db/founding.sql
-- =====================================================================
-- PetLyfe Founding members: the first 30 accounts, a first name for feeds,
-- and the day count behind the one-time "second day" sheet.
--
-- Every account gets one row in public.member_profiles. It holds:
--   display_name      the first name shown on posts and comments (max 24 chars)
--   photo             the member's own profile picture (a small data address)
--   founding_no       1..30 for the first 30 accounts, else null
--   open_days         days the app was opened (at most once per local day)
--   last_open_on      the local day last counted
--   founding_seen_at  when the member closed the founding sheet (null = not yet)
--   founding_mailed_at when the Founding member mail was sent (null = not yet)
--
-- The owner's account is left out of the 30. Every part is safe to run again.
-- Run this file in the Supabase SQL editor, or run db/run-all.sql.

create table if not exists public.member_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  photo text not null default '',
  founding_no smallint unique,
  open_days integer not null default 0,
  last_open_on date,
  founding_seen_at timestamptz,
  founding_mailed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint member_profiles_founding_no_range
    check (founding_no is null or founding_no between 1 and 30)
);

-- A run before this marker existed keeps its rows and gains the column.
alter table public.member_profiles
  add column if not exists founding_mailed_at timestamptz;

alter table public.member_profiles
  add column if not exists photo text not null default '';

-- One number per founding account. Numbers come from the sequence, so a number
-- is never handed out twice and a deleted account does not free its spot.
create sequence if not exists public.founding_no_seq
  as bigint minvalue 1 start with 1 increment by 1 cache 1;

-- Accounts that never count as Founding members: the owner's own account.
-- Add other owner or test addresses here and run this file again to fill any
-- spots that are still open (numbers already given out never change).
create or replace function public.founding_owner_excluded(p_email text)
returns boolean
language sql
immutable
as $$
  select lower(coalesce(p_email, '')) = 'pollenwork8@gmail.com'
$$;

-- A new account gets a profile row straight away. The first 30 non-owner
-- accounts get the next founding number; later accounts get none.
-- The display name starts as the first word of the sign-up name.
create or replace function public.member_profile_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text;
  v_no smallint;
  v_seq bigint;
begin
  v_first := trim(split_part(
    regexp_replace(coalesce(new.raw_user_meta_data ->> 'name', ''), '[[:space:]]+', ' ', 'g'),
    ' ',
    1
  ));
  if v_first = '' then
    v_first := split_part(coalesce(new.email, ''), '@', 1);
  end if;

  if not public.founding_owner_excluded(new.email) then
    v_seq := nextval('public.founding_no_seq');
    if v_seq <= 30 then
      v_no := v_seq::smallint;
    end if;
  end if;

  insert into public.member_profiles (user_id, display_name, founding_no)
  values (new.id, left(v_first, 24), v_no)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

-- Called by the app when it opens (and when the owner name is saved):
--   p_day   the phone's local date, YYYY-MM-DD
--   p_name  the first name to show on posts (empty keeps the saved one)
-- Returns the founding number and whether the founding sheet should show now.
-- The day is counted once per local day, so a reload or a second device on the
-- same day never counts twice. The sheet shows from the second counted day.
create or replace function public.member_open(p_day date default null, p_name text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_day date;
  v_name text;
  v_row public.member_profiles%rowtype;
begin
  if me is null then
    return jsonb_build_object('founding_no', null, 'celebrate', false);
  end if;

  -- A far-future day could skip the count ahead, so keep it near today.
  v_day := least(coalesce(p_day, current_date), current_date + 1);
  v_name := trim(split_part(
    regexp_replace(coalesce(p_name, ''), '[[:space:]]+', ' ', 'g'),
    ' ',
    1
  ));
  v_name := left(v_name, 24);

  insert into public.member_profiles (user_id, display_name)
  values (me, v_name)
  on conflict (user_id) do update
    set display_name = case
      when v_name <> '' then v_name
      else public.member_profiles.display_name
    end;

  update public.member_profiles
  set open_days = open_days + 1, last_open_on = v_day
  where user_id = me
    and (last_open_on is null or last_open_on < v_day);

  select * into v_row from public.member_profiles where user_id = me;

  return jsonb_build_object(
    'founding_no', v_row.founding_no,
    'celebrate', (
      v_row.founding_no is not null
      and v_row.founding_seen_at is null
      and v_row.open_days >= 2
    )
  );
end;
$$;

-- Called once, when the member closes the founding sheet.
create or replace function public.mark_founding_seen()
returns void
language sql
security definer
set search_path = public
as $$
  update public.member_profiles
  set founding_seen_at = now()
  where user_id = auth.uid()
    and founding_no is not null
    and founding_seen_at is null;
$$;

-- Save or clear the signed-in account's own profile picture. p_photo is a
-- small square JPEG data address (data:image/jpeg;base64,...), or empty text to
-- remove the picture. The account comes from the sign-in, so nobody can change
-- someone else's picture, and Friends stays free (no Care check here).
create or replace function public.set_member_photo(p_photo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_photo text := coalesce(p_photo, '');
begin
  if me is null then
    return false;
  end if;
  if v_photo <> '' and (
    char_length(v_photo) > 120000
    or v_photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'
  ) then
    return false;
  end if;
  insert into public.member_profiles (user_id, photo)
  values (me, v_photo)
  on conflict (user_id) do update
    set photo = v_photo;
  return true;
end;
$$;

revoke all on function public.set_member_photo(text) from public, anon;
grant execute on function public.set_member_photo(text) to authenticated, service_role;

-- Feeds read only the public fields: account id, first name, founding badge and
-- profile picture. Email, open count and dates stay private; the only write is
-- set_member_photo() above.
alter table public.member_profiles enable row level security;

drop policy if exists "member profiles are readable by signed-in people" on public.member_profiles;
create policy "member profiles are readable by signed-in people" on public.member_profiles
  for select to authenticated using (true);

revoke all on public.member_profiles from anon, authenticated;
grant select (user_id, display_name, founding_no, photo) on public.member_profiles to authenticated;
grant select, insert, update, delete on public.member_profiles to service_role;

revoke all on sequence public.founding_no_seq from public, anon, authenticated;
grant usage, select on sequence public.founding_no_seq to service_role;

revoke all on function public.founding_owner_excluded(text) from public, anon, authenticated;
revoke all on function public.member_profile_new_user() from public, anon, authenticated;
revoke all on function public.member_open(date, text) from public, anon;
grant execute on function public.member_open(date, text) to authenticated, service_role;
revoke all on function public.mark_founding_seen() from public, anon;
grant execute on function public.mark_founding_seen() to authenticated, service_role;

-- Backfill the accounts that already exist.
--
-- 1. A profile row for every existing account, with the first word of the
--    name given at sign-up (or the start of the email address).
-- 2. Make the sequence agree with numbers already handed out, and never lower
--    it, so a deleted founding account cannot hand its number to someone else.
-- 3. Founding numbers 1..30 to the oldest accounts, skipping the owner's
--    account and anyone who already has a number. A second run fills any open
--    spots with the next oldest accounts; once 30 numbers are out, none follow.
-- 4. Existing Founding members have already used the app, so their next open
--    on a new day is their second day and shows the sheet.
do $$
declare
  r record;
  v_first text;
  v_seq bigint;
  v_max bigint;
  v_last bigint;
  v_called boolean;
begin
  for r in
    select u.id, u.email, u.raw_user_meta_data, u.created_at
    from auth.users u
    order by u.created_at asc, u.id asc
  loop
    v_first := trim(split_part(
      regexp_replace(coalesce(r.raw_user_meta_data ->> 'name', ''), '[[:space:]]+', ' ', 'g'),
      ' ',
      1
    ));
    if v_first = '' then
      v_first := split_part(coalesce(r.email, ''), '@', 1);
    end if;
    insert into public.member_profiles (user_id, display_name, created_at)
    values (r.id, left(v_first, 24), r.created_at)
    on conflict (user_id) do nothing;
  end loop;

  select coalesce(max(founding_no), 0) into v_max from public.member_profiles;
  select last_value, is_called into v_last, v_called from public.founding_no_seq;
  if v_max + 1 > (case when v_called then v_last + 1 else v_last end) then
    perform setval('public.founding_no_seq', v_max + 1, false);
  end if;

  for r in
    select u.id
    from auth.users u
    where not public.founding_owner_excluded(u.email)
    order by u.created_at asc, u.id asc
  loop
    exit when (
      select case when is_called then last_value + 1 else last_value end
      from public.founding_no_seq
    ) > 30;
    continue when exists (
      select 1 from public.member_profiles
      where user_id = r.id and founding_no is not null
    );
    v_seq := nextval('public.founding_no_seq');
    update public.member_profiles
    set founding_no = v_seq::smallint
    where user_id = r.id;
  end loop;

  update public.member_profiles
  set open_days = 1, last_open_on = current_date - 1
  where founding_no is not null
    and open_days = 0
    and created_at < current_date;
end;
$$;

-- New sign-ups count from here on.
drop trigger if exists on_auth_user_created_member_profile on auth.users;
create trigger on_auth_user_created_member_profile
  after insert on auth.users
  for each row execute function public.member_profile_new_user();


-- =====================================================================
-- FILE: db/care-cloud.sql
-- =====================================================================
-- PetLyfe Care covers cloud records, cloud files, email reminders, push phones
-- and sitter links. Friends is free.
--
-- Run this file after the feature files (or just run db/run-all.sql, which
-- includes it at the end). Safe to run again. If a table from an earlier file
-- does not exist yet, that part is skipped instead of stopping the rest, so
-- run db/run-all.sql (or the missing file) to create it and then run this file
-- again.
--
-- Care is on while the account has a plus_subs row whose `until` is in the
-- future (including the free first 3 months). When Care is off:
--   * Cloud saves and uploads stay blocked by db/care.sql.
--   * Push phones and email reminders are locked.
--   * Sitter links stop opening and cannot be made or changed.
-- Friends stays free for every signed-in account: the open feed, estate
-- groups, posts, comments, likes, blocks, reports, place reviews and votes, and
-- the Friends notifications bell. Section 1 below puts those free rules back,
-- so a database that ran the earlier Care-only Friends rules is opened again.
--
-- These rules run in the database, so an old app or a direct call cannot skip
-- them. The server routes use the service key, so they keep working; they check
-- Care themselves where a person opens or changes a Care feature.

-- 1. Friends stays free ------------------------------------------------------
-- Put back the free rules from db/community.sql, db/launch.sql, db/founding.sql
-- and db/notifications.sql. Any earlier rules on these tables are dropped first.

-- 1a. Feeds, groups, posts, likes and replies (db/community.sql)

do $guard$
begin
  if to_regclass('public.forums') is not null then
    execute $sql$
      alter table public.forums enable row level security;
      grant select on public.forums to anon, authenticated;
      grant insert, update, delete on public.forums to authenticated;
      drop policy if exists "care forums read" on public.forums;
      drop policy if exists "forums are readable" on public.forums;
      create policy "forums are readable" on public.forums
        for select to public using (true);
      drop policy if exists "care start a group" on public.forums;
      drop policy if exists "start a group" on public.forums;
      create policy "start a group" on public.forums
        for insert to authenticated with check (not is_timeline);
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_members') is not null then
    execute $sql$
      alter table public.forum_members enable row level security;
      grant select on public.forum_members to anon, authenticated;
      grant insert, update, delete on public.forum_members to authenticated;
      drop policy if exists "care members read" on public.forum_members;
      drop policy if exists "members are readable" on public.forum_members;
      create policy "members are readable" on public.forum_members
        for select to public using (true);
      drop policy if exists "care join a group" on public.forum_members;
      drop policy if exists "join a group" on public.forum_members;
      create policy "join a group" on public.forum_members
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care change own membership" on public.forum_members;
      drop policy if exists "change own membership" on public.forum_members;
      create policy "change own membership" on public.forum_members
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      drop policy if exists "care leave a group" on public.forum_members;
      drop policy if exists "leave a group" on public.forum_members;
      create policy "leave a group" on public.forum_members
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_posts') is not null then
    execute $sql$
      alter table public.forum_posts enable row level security;
      grant select on public.forum_posts to anon, authenticated;
      grant insert, update, delete on public.forum_posts to authenticated;
      drop policy if exists "care posts read" on public.forum_posts;
      drop policy if exists "posts are readable" on public.forum_posts;
      create policy "posts are readable" on public.forum_posts
        for select to public using (true);
      drop policy if exists "care write own post" on public.forum_posts;
      drop policy if exists "write own post" on public.forum_posts;
      create policy "write own post" on public.forum_posts
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care edit own post" on public.forum_posts;
      drop policy if exists "edit own post" on public.forum_posts;
      create policy "edit own post" on public.forum_posts
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      drop policy if exists "care delete own post" on public.forum_posts;
      drop policy if exists "delete own post" on public.forum_posts;
      create policy "delete own post" on public.forum_posts
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_likes') is not null then
    execute $sql$
      alter table public.forum_likes enable row level security;
      grant select on public.forum_likes to anon, authenticated;
      grant insert, update, delete on public.forum_likes to authenticated;
      drop policy if exists "care likes read" on public.forum_likes;
      drop policy if exists "likes are readable" on public.forum_likes;
      create policy "likes are readable" on public.forum_likes
        for select to public using (true);
      drop policy if exists "care like a post" on public.forum_likes;
      drop policy if exists "like a post" on public.forum_likes;
      create policy "like a post" on public.forum_likes
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care unlike a post" on public.forum_likes;
      drop policy if exists "unlike a post" on public.forum_likes;
      create policy "unlike a post" on public.forum_likes
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_replies') is not null then
    execute $sql$
      alter table public.forum_replies enable row level security;
      grant select on public.forum_replies to anon, authenticated;
      grant insert, update, delete on public.forum_replies to authenticated;
      drop policy if exists "care replies read" on public.forum_replies;
      drop policy if exists "replies are readable" on public.forum_replies;
      create policy "replies are readable" on public.forum_replies
        for select to public using (true);
      drop policy if exists "care write own reply" on public.forum_replies;
      drop policy if exists "write own reply" on public.forum_replies;
      create policy "write own reply" on public.forum_replies
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care edit own reply" on public.forum_replies;
      drop policy if exists "edit own reply" on public.forum_replies;
      create policy "edit own reply" on public.forum_replies
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      drop policy if exists "care delete own reply" on public.forum_replies;
      drop policy if exists "delete own reply" on public.forum_replies;
      create policy "delete own reply" on public.forum_replies
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

-- 1b. Reports and blocks (db/launch.sql)

do $guard$
begin
  if to_regclass('public.forum_reports') is not null then
    execute $sql$
      drop policy if exists "care send a report" on public.forum_reports;
      drop policy if exists "send a report" on public.forum_reports;
      create policy "send a report" on public.forum_reports
        for insert to authenticated with check (reporter = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_blocks') is not null then
    execute $sql$
      drop policy if exists "care see own blocks" on public.forum_blocks;
      drop policy if exists "see own blocks" on public.forum_blocks;
      create policy "see own blocks" on public.forum_blocks
        for select to authenticated using (user_id = auth.uid());
      drop policy if exists "care add a block" on public.forum_blocks;
      drop policy if exists "add a block" on public.forum_blocks;
      create policy "add a block" on public.forum_blocks
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care remove a block" on public.forum_blocks;
      drop policy if exists "remove a block" on public.forum_blocks;
      create policy "remove a block" on public.forum_blocks
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

-- 1c. Feed faces: first names and Founding badges (db/founding.sql)

do $guard$
begin
  if to_regclass('public.member_profiles') is not null then
    execute $sql$
      drop policy if exists "care member profiles read" on public.member_profiles;
      drop policy if exists "member profiles are readable by signed-in people" on public.member_profiles;
      create policy "member profiles are readable by signed-in people" on public.member_profiles
        for select to authenticated using (true);
    $sql$;
  end if;
end
$guard$;

-- 1d. Friends notifications bell (db/notifications.sql)

do $guard$
begin
  if to_regclass('public.notifications') is not null then
    execute $sql$
      drop policy if exists "care read notifications" on public.notifications;
      drop policy if exists "people read their own notifications" on public.notifications;
      create policy "people read their own notifications" on public.notifications
        for select to authenticated using (user_id = auth.uid());
      drop policy if exists "care change notifications" on public.notifications;
      drop policy if exists "people mark their own notifications read" on public.notifications;
      create policy "people mark their own notifications read" on public.notifications
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      revoke all on public.notifications from anon;
      grant select, update on public.notifications to authenticated;
    $sql$;
  end if;
end
$guard$;

-- 1e. Place reviews and votes ------------------------------------------------
-- These tables live on the project from an earlier launch step, so they are
-- touched only when they exist. Anyone can read; a signed-in account changes
-- only its own row.

do $$
declare
  tbl text;
  pol record;
begin
  foreach tbl in array array['place_reviews', 'place_votes'] loop
    if to_regclass('public.' || tbl) is not null then
      for pol in
        select policyname
        from pg_policies
        where schemaname = 'public' and tablename = tbl
      loop
        execute format('drop policy %I on public.%I', pol.policyname, tbl);
      end loop;
      execute format('alter table public.%I enable row level security', tbl);
      execute format('grant select on public.%I to anon, authenticated', tbl);
      execute format('grant insert, update, delete on public.%I to authenticated', tbl);
      execute format(
        'create policy "read %s" on public.%I for select to anon, authenticated using (true)',
        tbl, tbl
      );
      execute format(
        'create policy "add own %s" on public.%I for insert to authenticated with check (user_id = auth.uid())',
        tbl, tbl
      );
      execute format(
        'create policy "change own %s" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
        tbl, tbl
      );
      execute format(
        'create policy "remove own %s" on public.%I for delete to authenticated using (user_id = auth.uid())',
        tbl, tbl
      );
    end if;
  end loop;
end $$;

-- 2. Push phones and email reminders (PetLyfe Care) ---------------------------

do $guard$
begin
  if to_regclass('public.push_subs') is not null then
    execute $sql$
      drop policy if exists "read own push phones" on public.push_subs;
      drop policy if exists "care read push phones" on public.push_subs;
      create policy "care read push phones" on public.push_subs
        for select to authenticated using (user_id = auth.uid() and public.care_active());
      drop policy if exists "add own push phone" on public.push_subs;
      drop policy if exists "care add push phone" on public.push_subs;
      create policy "care add push phone" on public.push_subs
        for insert to authenticated with check (user_id = auth.uid() and public.care_active());
      drop policy if exists "update own push phone" on public.push_subs;
      drop policy if exists "care update push phone" on public.push_subs;
      create policy "care update push phone" on public.push_subs
        for update to authenticated
        using (user_id = auth.uid() and public.care_active())
        with check (user_id = auth.uid() and public.care_active());
      drop policy if exists "remove own push phone" on public.push_subs;
      drop policy if exists "care remove push phone" on public.push_subs;
      create policy "care remove push phone" on public.push_subs
        for delete to authenticated using (user_id = auth.uid() and public.care_active());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.reminder_prefs') is not null then
    execute $sql$
      drop policy if exists "see own reminder prefs" on public.reminder_prefs;
      drop policy if exists "care read reminder prefs" on public.reminder_prefs;
      create policy "care read reminder prefs" on public.reminder_prefs
        for select to authenticated using (user_id = auth.uid() and public.care_active());
      drop policy if exists "set own reminder prefs" on public.reminder_prefs;
      drop policy if exists "care set reminder prefs" on public.reminder_prefs;
      create policy "care set reminder prefs" on public.reminder_prefs
        for insert to authenticated with check (user_id = auth.uid() and public.care_active());
      drop policy if exists "change own reminder prefs" on public.reminder_prefs;
      drop policy if exists "care change reminder prefs" on public.reminder_prefs;
      create policy "care change reminder prefs" on public.reminder_prefs
        for update to authenticated
        using (user_id = auth.uid() and public.care_active())
        with check (user_id = auth.uid() and public.care_active());
    $sql$;
  end if;
end
$guard$;

-- 3. Sitter links (PetLyfe Care) ----------------------------------------------
-- Reading an active link and making a new one need Care. Removing a link stays
-- open, so an owner can always revoke one. The server routes (api/enquiries.ts)
-- also check the owner's Care before serving or changing a sitter page.

do $guard$
begin
  if to_regclass('public.sitter_links') is not null then
    execute $sql$
      drop policy if exists "owners read their own sitter links" on public.sitter_links;
      drop policy if exists "care read sitter links" on public.sitter_links;
      create policy "care read sitter links" on public.sitter_links
        for select to authenticated using (user_id = auth.uid() and public.care_active());
      drop policy if exists "owners add their own sitter links" on public.sitter_links;
      drop policy if exists "care add sitter links" on public.sitter_links;
      create policy "care add sitter links" on public.sitter_links
        for insert to authenticated
        with check (
          user_id = auth.uid()
          and public.care_active()
          and expires_at > now()
          and expires_at <= now() + interval '8 days'
        );
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.sitter_ticks') is not null then
    execute $sql$
      drop policy if exists "owners read their own sitter ticks" on public.sitter_ticks;
      drop policy if exists "care read sitter ticks" on public.sitter_ticks;
      create policy "care read sitter ticks" on public.sitter_ticks
        for select to authenticated using (user_id = auth.uid() and public.care_active());
    $sql$;
  end if;
end
$guard$;


-- =====================================================================
-- FILE: db/shop.sql
-- =====================================================================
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

