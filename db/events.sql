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
