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
