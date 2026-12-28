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
