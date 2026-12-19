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
