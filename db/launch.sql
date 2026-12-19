-- Launch work: reports, blocks, email reminders and the file store.
-- Applied to the PetLyfe project (zlcmtkxebwpalrybwrik) on 11 December 2026.
-- Needs db/care.sql and db/listing.sql for the paid upload rules.
-- Safe to run again on a fresh project.

create table if not exists public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  post_id text not null,
  reporter uuid references auth.users (id) on delete set null,
  reason text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.forum_blocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  blocked_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);

create table if not exists public.reminder_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- One row per reminder and day, so a retry cannot mail the same reminder twice.
create table if not exists public.reminder_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_key text not null,
  sent_on date not null default current_date,
  primary key (user_id, item_key, sent_on)
);

alter table public.forum_reports enable row level security;
alter table public.forum_blocks enable row level security;
alter table public.reminder_prefs enable row level security;
alter table public.reminder_sends enable row level security;

grant insert on public.forum_reports to authenticated;
grant select, insert, delete on public.forum_blocks to authenticated;
grant select, insert, update on public.reminder_prefs to authenticated;

-- The daily reminder job runs as service_role. Without these grants PostgREST
-- answers 403 ("permission denied for table"), because RLS bypass is not enough.
grant select, insert, update, delete on public.reminder_prefs to service_role;
grant select, insert, update, delete on public.reminder_sends to service_role;
grant select, insert, update, delete on public.app_state to service_role;
grant select on public.forum_reports to service_role;
grant select on public.forum_blocks to service_role;

drop policy if exists "send a report" on public.forum_reports;
create policy "send a report" on public.forum_reports
  for insert to authenticated with check (reporter = auth.uid());
drop policy if exists "see own blocks" on public.forum_blocks;
create policy "see own blocks" on public.forum_blocks
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "add a block" on public.forum_blocks;
create policy "add a block" on public.forum_blocks
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "remove a block" on public.forum_blocks;
create policy "remove a block" on public.forum_blocks
  for delete to authenticated using (user_id = auth.uid());
drop policy if exists "see own reminder prefs" on public.reminder_prefs;
create policy "see own reminder prefs" on public.reminder_prefs
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "set own reminder prefs" on public.reminder_prefs;
create policy "set own reminder prefs" on public.reminder_prefs
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own reminder prefs" on public.reminder_prefs;
create policy "change own reminder prefs" on public.reminder_prefs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Storage: public media for photos that are shared, private documents for the rest.
-- Uploads need a paid plan: PetLyfe Care for cloud files, or an active Market
-- listing month for listing photos and proof. Reading and deleting your own
-- files stays open after a plan ends.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-media', 'pet-media', true, 8388608, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 8388608;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-docs', 'pet-docs', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp','text/plain'])
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "own media upload" on storage.objects;
create policy "own media upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );
drop policy if exists "own media change" on storage.objects;
create policy "own media change" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  )
  with check (
    bucket_id = 'pet-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );
drop policy if exists "own media delete" on storage.objects;
create policy "own media delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pet-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media is public" on storage.objects;
create policy "media is public" on storage.objects
  for select to public using (bucket_id = 'pet-media');
drop policy if exists "own doc upload" on storage.objects;
create policy "own doc upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-docs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.care_active() or public.listing_active())
  );
drop policy if exists "own doc read" on storage.objects;
create policy "own doc read" on storage.objects
  for select to authenticated
  using (bucket_id = 'pet-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own doc delete" on storage.objects;
create policy "own doc delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pet-docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- Market enquiries from the PetLyfe pick cards. Anyone may send one; only the
-- admin account may read the list or mark an entry done.
create table if not exists public.market_enquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  business text not null,
  groomer_id text not null,
  kind text not null default 'enquiry' check (kind in ('enquiry','claim')),
  name text not null,
  contact text not null,
  suburb text not null default '',
  message text not null default '',
  user_email text not null default '',
  status text not null default 'new' check (status in ('new','done'))
);
alter table public.market_enquiries enable row level security;
drop policy if exists "anyone can send an enquiry" on public.market_enquiries;
create policy "anyone can send an enquiry" on public.market_enquiries
  for insert to anon, authenticated with check (true);
drop policy if exists "admin reads enquiries" on public.market_enquiries;
create policy "admin reads enquiries" on public.market_enquiries
  for select to authenticated using ((auth.jwt() ->> 'email') = 'synca@petlyfe.co.za');
drop policy if exists "admin closes enquiries" on public.market_enquiries;
create policy "admin closes enquiries" on public.market_enquiries
  for update to authenticated using ((auth.jwt() ->> 'email') = 'synca@petlyfe.co.za')
  with check ((auth.jwt() ->> 'email') = 'synca@petlyfe.co.za');
grant insert on public.market_enquiries to anon, authenticated;
-- The server routes read the list and save seller signups with the service key.
grant select, insert, update on public.market_enquiries to service_role;

-- A phone that asked for the launch alert without an account. The launch page
-- saves a push address with the email on the waitlist, so the send at launch
-- needs no sign-in. Only the service key writes or reads this table.
create table if not exists public.launch_push (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  email text not null default '',
  endpoint text not null unique,
  p256dh text not null,
  auth text not null
);

alter table public.launch_push enable row level security;
grant select, insert, update, delete on public.launch_push to service_role;
grant usage, select on sequence public.launch_push_id_seq to service_role;

-- The launch send works in bites: it mails and pushes a batch, marks the rows,
-- and the next call carries on. So a long list never runs past the function's
-- time limit, and a second call cannot mail the same name twice.
alter table public.launch_waitlist add column if not exists mailed_at timestamptz;
alter table public.launch_push add column if not exists pushed_at timestamptz;
grant update on public.launch_waitlist to service_role;
