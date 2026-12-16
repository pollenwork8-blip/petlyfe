-- Online account reset: replace the signed-in account's cloud copy with a blank
-- one, stamped with the server's time so every device adopts it on the next
-- load. Only the signed-in account can reset its own row, and the timestamp
-- cannot be refused by a slow phone clock. Run this file in the Supabase SQL
-- editor. Safe to run again.

create or replace function public.reset_app_state(p_email text, p_data jsonb)
returns table(saved_at timestamptz, applied boolean)
language plpgsql
set search_path = public
as $$
declare
  uid uuid := auth.uid();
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

  return query
    select a.saved_at, true
    from public.app_state a
    where a.user_id = uid;
end;
$$;

revoke all on function public.reset_app_state(text, jsonb) from public, anon;
grant execute on function public.reset_app_state(text, jsonb) to authenticated;
