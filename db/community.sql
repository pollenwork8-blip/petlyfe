-- Friends and estate groups: shared between devices.
--
-- Every row is one account's own work, and row-level security says so: anyone
-- may read the feed, but a post, reply, like or membership can only be written
-- or removed by the account that owns it. The open timeline is a single forum
-- row with is_timeline = true and no members.

create table if not exists public.forums (
  id text primary key,
  name text not null,
  estate text not null default '',
  address text not null default '',
  is_timeline boolean not null default false,
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.forum_members (
  forum_id text not null references public.forums (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  address text not null default '',
  joined_at timestamptz not null default now(),
  primary key (forum_id, user_id)
);

-- One estate group per account; the open timeline has no membership at all.
create unique index if not exists forum_members_one_group
  on public.forum_members (user_id)
  where forum_id <> 'petlyfe-timeline';

create table if not exists public.forum_posts (
  id text primary key,
  forum_id text not null references public.forums (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author text not null default '',
  body text not null default '',
  photo text,
  feeling text,
  place text,
  pet_photo text,
  created_at timestamptz not null default now()
);

-- Existing projects: add the post details columns when the table is already there.
alter table public.forum_posts add column if not exists feeling text;
alter table public.forum_posts add column if not exists place text;
alter table public.forum_posts add column if not exists pet_photo text;

create index if not exists forum_posts_forum
  on public.forum_posts (forum_id, created_at desc);

create table if not exists public.forum_likes (
  post_id text not null references public.forum_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.forum_replies (
  id text primary key,
  post_id text not null references public.forum_posts (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author text not null default '',
  body text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists forum_replies_post
  on public.forum_replies (post_id, created_at);

alter table public.forums enable row level security;
alter table public.forum_members enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_likes enable row level security;
alter table public.forum_replies enable row level security;

grant select on public.forums, public.forum_members, public.forum_posts, public.forum_likes, public.forum_replies
  to anon, authenticated;
grant insert, update, delete on public.forums, public.forum_members, public.forum_posts, public.forum_likes, public.forum_replies
  to authenticated;

drop policy if exists "forums are readable" on public.forums;
create policy "forums are readable" on public.forums
  for select to public using (true);
drop policy if exists "start a group" on public.forums;
create policy "start a group" on public.forums
  for insert to authenticated with check (not is_timeline);

drop policy if exists "members are readable" on public.forum_members;
create policy "members are readable" on public.forum_members
  for select to public using (true);
drop policy if exists "join a group" on public.forum_members;
create policy "join a group" on public.forum_members
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "change own membership" on public.forum_members;
create policy "change own membership" on public.forum_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "leave a group" on public.forum_members;
create policy "leave a group" on public.forum_members
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "posts are readable" on public.forum_posts;
create policy "posts are readable" on public.forum_posts
  for select to public using (true);
drop policy if exists "write own post" on public.forum_posts;
create policy "write own post" on public.forum_posts
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "edit own post" on public.forum_posts;
create policy "edit own post" on public.forum_posts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own post" on public.forum_posts;
create policy "delete own post" on public.forum_posts
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "likes are readable" on public.forum_likes;
create policy "likes are readable" on public.forum_likes
  for select to public using (true);
drop policy if exists "like a post" on public.forum_likes;
create policy "like a post" on public.forum_likes
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "unlike a post" on public.forum_likes;
create policy "unlike a post" on public.forum_likes
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "replies are readable" on public.forum_replies;
create policy "replies are readable" on public.forum_replies
  for select to public using (true);
drop policy if exists "write own reply" on public.forum_replies;
create policy "write own reply" on public.forum_replies
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "edit own reply" on public.forum_replies;
create policy "edit own reply" on public.forum_replies
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own reply" on public.forum_replies;
create policy "delete own reply" on public.forum_replies
  for delete to authenticated using (user_id = auth.uid());

insert into public.forums (id, name, estate, is_timeline, created_by_name)
values ('petlyfe-timeline', 'Friends', 'Everyone', true, 'PetLyfe')
on conflict (id) do nothing;

-- One welcome post, written by the app itself (no account owns it).
insert into public.forum_posts (id, forum_id, user_id, author, body)
values (
  'welcome-to-friends',
  'petlyfe-timeline',
  null,
  'PetLyfe',
  'Welcome to Friends. Say hello, share a photo of your pet, or ask the other pet parents a question.'
)
on conflict (id) do nothing;

-- Other devices hear about a new post, like or reply without reloading.
do $$ begin
  alter publication supabase_realtime add table public.forums;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_members;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_posts;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_likes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.forum_replies;
exception when duplicate_object then null; end $$;
