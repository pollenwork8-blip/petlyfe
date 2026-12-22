-- App downloads, counted when PetLyfe finishes installing.
--
-- Sign up and log in live in the installed app only, so the admin console needs
-- a count of how many devices installed it. One row per finished install, with
-- the platform and the time. The app reports a row through /api/downloads,
-- which holds the service key; no browser writes or reads this table directly.
--
-- Safe to run again on a fresh project.

create table if not exists public.app_downloads (
  id bigserial primary key,
  platform text not null default 'desktop' check (platform in ('ios','android','desktop')),
  created_at timestamptz not null default now()
);

create index if not exists app_downloads_by_time
  on public.app_downloads (created_at desc);

alter table public.app_downloads enable row level security;

-- No policies: only the server function, which uses the service role, reads the
-- count or adds a row.
revoke all on public.app_downloads from anon, authenticated;

-- The server function adds one row per install with the service role. The
-- bigserial key needs its id sequence too, or every insert fails with 403.
grant insert on public.app_downloads to service_role;
grant usage, select on sequence public.app_downloads_id_seq to service_role;
