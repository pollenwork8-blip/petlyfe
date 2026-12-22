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
