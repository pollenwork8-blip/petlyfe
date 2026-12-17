-- Sitter links: a care page for one pet, shared by a long random link. The
-- page is read-only except for Done taps on today's tasks.
--
-- The owner writes and removes their own rows. No anonymous visitor can read
-- this table: the sitter's page asks the server route (api/enquiries.ts,
-- route=sitter) for one link's sheet, and that route holds the service key and
-- returns only an active link. Run this file in the Supabase SQL editor. Safe to
-- run again on a fresh project.

create table if not exists public.sitter_links (
  token text primary key check (token ~ '^[a-f0-9]{48}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  pet_id text not null default '',
  sheet jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sitter_links_by_owner
  on public.sitter_links (user_id, created_at desc);

alter table public.sitter_links enable row level security;

-- Policies are dropped first so this file can run again unchanged.
drop policy if exists "owners read their own sitter links" on public.sitter_links;
drop policy if exists "owners add their own sitter links" on public.sitter_links;
drop policy if exists "owners remove their own sitter links" on public.sitter_links;

drop policy if exists "owners read their own sitter links" on public.sitter_links;
create policy "owners read their own sitter links" on public.sitter_links
  for select to authenticated using (user_id = auth.uid());

-- A link lasts at most 7 days (8 allows for clock drift). There is no update
-- policy: a new link replaces the old one, so an owner cannot extend one.
drop policy if exists "owners add their own sitter links" on public.sitter_links;
create policy "owners add their own sitter links" on public.sitter_links
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and expires_at > now()
    and expires_at <= now() + interval '8 days'
  );

drop policy if exists "owners remove their own sitter links" on public.sitter_links;
create policy "owners remove their own sitter links" on public.sitter_links
  for delete to authenticated
  using (user_id = auth.uid());

-- No anonymous visitor reads the table directly; the sitter's page asks the
-- server route, which holds the service key and checks the link.
revoke all on public.sitter_links from anon;
grant select, insert, delete on public.sitter_links to authenticated;
grant select, delete on public.sitter_links to service_role;

-- Done taps from a sitter link. The server route writes one row after it has
-- checked the link and found the task on today's sheet. The link token is not
-- kept here. Rows stay after a link stops, so the owner still gets taps made
-- while they were away.
create table if not exists public.sitter_ticks (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  pet_id text not null default '',
  tick_date date not null,
  day smallint not null check (day between 0 and 6),
  task_id text not null default '',
  what text not null check (char_length(what) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, pet_id, tick_date, what)
);

create index if not exists sitter_ticks_by_owner
  on public.sitter_ticks (user_id, created_at desc);

alter table public.sitter_ticks enable row level security;

drop policy if exists "owners read their own sitter ticks" on public.sitter_ticks;
create policy "owners read their own sitter ticks" on public.sitter_ticks
  for select to authenticated using (user_id = auth.uid());

-- Only the server route writes a tap, and the owner reads only their own rows.
revoke all on public.sitter_ticks from anon;
grant select on public.sitter_ticks to authenticated;
grant select, insert on public.sitter_ticks to service_role;
