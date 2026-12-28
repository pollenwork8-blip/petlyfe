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
