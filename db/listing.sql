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
