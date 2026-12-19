-- Pet Friends handles: read the handle that belongs to the signed-in account.
--
-- The public.handles table and claim_handle() already exist in the live
-- project. claim_handle() keeps the handle on the account; this function lets
-- a device with no local copy of the handle (a new phone without Care) read it
-- back. Run this file after public.handles exists.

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
