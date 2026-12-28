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
