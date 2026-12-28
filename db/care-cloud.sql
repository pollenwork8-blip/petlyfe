-- PetLyfe Care covers cloud records, cloud files, email reminders, push phones
-- and sitter links. Friends is free.
--
-- Run this file after the feature files (or just run db/run-all.sql, which
-- includes it at the end). Safe to run again. If a table from an earlier file
-- does not exist yet, that part is skipped instead of stopping the rest, so
-- run db/run-all.sql (or the missing file) to create it and then run this file
-- again.
--
-- Care is on while the account has a plus_subs row whose `until` is in the
-- future (including the free first 3 months). When Care is off:
--   * Cloud saves and uploads stay blocked by db/care.sql.
--   * Push phones and email reminders are locked.
--   * Sitter links stop opening and cannot be made or changed.
-- Friends stays free for every signed-in account: the open feed, estate
-- groups, posts, comments, likes, blocks, reports, place reviews and votes, and
-- the Friends notifications bell. Section 1 below puts those free rules back,
-- so a database that ran the earlier Care-only Friends rules is opened again.
--
-- These rules run in the database, so an old app or a direct call cannot skip
-- them. The server routes use the service key, so they keep working; they check
-- Care themselves where a person opens or changes a Care feature.

-- 1. Friends stays free ------------------------------------------------------
-- Put back the free rules from db/community.sql, db/launch.sql, db/founding.sql
-- and db/notifications.sql. Any earlier rules on these tables are dropped first.

-- 1a. Feeds, groups, posts, likes and replies (db/community.sql)

do $guard$
begin
  if to_regclass('public.forums') is not null then
    execute $sql$
      alter table public.forums enable row level security;
      grant select on public.forums to anon, authenticated;
      grant insert, update, delete on public.forums to authenticated;
      drop policy if exists "care forums read" on public.forums;
      drop policy if exists "forums are readable" on public.forums;
      create policy "forums are readable" on public.forums
        for select to public using (true);
      drop policy if exists "care start a group" on public.forums;
      drop policy if exists "start a group" on public.forums;
      create policy "start a group" on public.forums
        for insert to authenticated with check (not is_timeline);
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_members') is not null then
    execute $sql$
      alter table public.forum_members enable row level security;
      grant select on public.forum_members to anon, authenticated;
      grant insert, update, delete on public.forum_members to authenticated;
      drop policy if exists "care members read" on public.forum_members;
      drop policy if exists "members are readable" on public.forum_members;
      create policy "members are readable" on public.forum_members
        for select to public using (true);
      drop policy if exists "care join a group" on public.forum_members;
      drop policy if exists "join a group" on public.forum_members;
      create policy "join a group" on public.forum_members
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care change own membership" on public.forum_members;
      drop policy if exists "change own membership" on public.forum_members;
      create policy "change own membership" on public.forum_members
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      drop policy if exists "care leave a group" on public.forum_members;
      drop policy if exists "leave a group" on public.forum_members;
      create policy "leave a group" on public.forum_members
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_posts') is not null then
    execute $sql$
      alter table public.forum_posts enable row level security;
      grant select on public.forum_posts to anon, authenticated;
      grant insert, update, delete on public.forum_posts to authenticated;
      drop policy if exists "care posts read" on public.forum_posts;
      drop policy if exists "posts are readable" on public.forum_posts;
      create policy "posts are readable" on public.forum_posts
        for select to public using (true);
      drop policy if exists "care write own post" on public.forum_posts;
      drop policy if exists "write own post" on public.forum_posts;
      create policy "write own post" on public.forum_posts
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care edit own post" on public.forum_posts;
      drop policy if exists "edit own post" on public.forum_posts;
      create policy "edit own post" on public.forum_posts
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      drop policy if exists "care delete own post" on public.forum_posts;
      drop policy if exists "delete own post" on public.forum_posts;
      create policy "delete own post" on public.forum_posts
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_likes') is not null then
    execute $sql$
      alter table public.forum_likes enable row level security;
      grant select on public.forum_likes to anon, authenticated;
      grant insert, update, delete on public.forum_likes to authenticated;
      drop policy if exists "care likes read" on public.forum_likes;
      drop policy if exists "likes are readable" on public.forum_likes;
      create policy "likes are readable" on public.forum_likes
        for select to public using (true);
      drop policy if exists "care like a post" on public.forum_likes;
      drop policy if exists "like a post" on public.forum_likes;
      create policy "like a post" on public.forum_likes
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care unlike a post" on public.forum_likes;
      drop policy if exists "unlike a post" on public.forum_likes;
      create policy "unlike a post" on public.forum_likes
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_replies') is not null then
    execute $sql$
      alter table public.forum_replies enable row level security;
      grant select on public.forum_replies to anon, authenticated;
      grant insert, update, delete on public.forum_replies to authenticated;
      drop policy if exists "care replies read" on public.forum_replies;
      drop policy if exists "replies are readable" on public.forum_replies;
      create policy "replies are readable" on public.forum_replies
        for select to public using (true);
      drop policy if exists "care write own reply" on public.forum_replies;
      drop policy if exists "write own reply" on public.forum_replies;
      create policy "write own reply" on public.forum_replies
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care edit own reply" on public.forum_replies;
      drop policy if exists "edit own reply" on public.forum_replies;
      create policy "edit own reply" on public.forum_replies
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      drop policy if exists "care delete own reply" on public.forum_replies;
      drop policy if exists "delete own reply" on public.forum_replies;
      create policy "delete own reply" on public.forum_replies
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

-- 1b. Reports and blocks (db/launch.sql)

do $guard$
begin
  if to_regclass('public.forum_reports') is not null then
    execute $sql$
      drop policy if exists "care send a report" on public.forum_reports;
      drop policy if exists "send a report" on public.forum_reports;
      create policy "send a report" on public.forum_reports
        for insert to authenticated with check (reporter = auth.uid());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.forum_blocks') is not null then
    execute $sql$
      drop policy if exists "care see own blocks" on public.forum_blocks;
      drop policy if exists "see own blocks" on public.forum_blocks;
      create policy "see own blocks" on public.forum_blocks
        for select to authenticated using (user_id = auth.uid());
      drop policy if exists "care add a block" on public.forum_blocks;
      drop policy if exists "add a block" on public.forum_blocks;
      create policy "add a block" on public.forum_blocks
        for insert to authenticated with check (user_id = auth.uid());
      drop policy if exists "care remove a block" on public.forum_blocks;
      drop policy if exists "remove a block" on public.forum_blocks;
      create policy "remove a block" on public.forum_blocks
        for delete to authenticated using (user_id = auth.uid());
    $sql$;
  end if;
end
$guard$;

-- 1c. Feed faces: first names and Founding badges (db/founding.sql)

do $guard$
begin
  if to_regclass('public.member_profiles') is not null then
    execute $sql$
      drop policy if exists "care member profiles read" on public.member_profiles;
      drop policy if exists "member profiles are readable by signed-in people" on public.member_profiles;
      create policy "member profiles are readable by signed-in people" on public.member_profiles
        for select to authenticated using (true);
    $sql$;
  end if;
end
$guard$;

-- 1d. Friends notifications bell (db/notifications.sql)

do $guard$
begin
  if to_regclass('public.notifications') is not null then
    execute $sql$
      drop policy if exists "care read notifications" on public.notifications;
      drop policy if exists "people read their own notifications" on public.notifications;
      create policy "people read their own notifications" on public.notifications
        for select to authenticated using (user_id = auth.uid());
      drop policy if exists "care change notifications" on public.notifications;
      drop policy if exists "people mark their own notifications read" on public.notifications;
      create policy "people mark their own notifications read" on public.notifications
        for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      revoke all on public.notifications from anon;
      grant select, update on public.notifications to authenticated;
    $sql$;
  end if;
end
$guard$;

-- 1e. Place reviews and votes ------------------------------------------------
-- These tables live on the project from an earlier launch step, so they are
-- touched only when they exist. Anyone can read; a signed-in account changes
-- only its own row.

do $$
declare
  tbl text;
  pol record;
begin
  foreach tbl in array array['place_reviews', 'place_votes'] loop
    if to_regclass('public.' || tbl) is not null then
      for pol in
        select policyname
        from pg_policies
        where schemaname = 'public' and tablename = tbl
      loop
        execute format('drop policy %I on public.%I', pol.policyname, tbl);
      end loop;
      execute format('alter table public.%I enable row level security', tbl);
      execute format('grant select on public.%I to anon, authenticated', tbl);
      execute format('grant insert, update, delete on public.%I to authenticated', tbl);
      execute format(
        'create policy "read %s" on public.%I for select to anon, authenticated using (true)',
        tbl, tbl
      );
      execute format(
        'create policy "add own %s" on public.%I for insert to authenticated with check (user_id = auth.uid())',
        tbl, tbl
      );
      execute format(
        'create policy "change own %s" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
        tbl, tbl
      );
      execute format(
        'create policy "remove own %s" on public.%I for delete to authenticated using (user_id = auth.uid())',
        tbl, tbl
      );
    end if;
  end loop;
end $$;

-- 2. Push phones and email reminders (PetLyfe Care) ---------------------------

do $guard$
begin
  if to_regclass('public.push_subs') is not null then
    execute $sql$
      drop policy if exists "read own push phones" on public.push_subs;
      drop policy if exists "care read push phones" on public.push_subs;
      create policy "care read push phones" on public.push_subs
        for select to authenticated using (user_id = auth.uid() and public.care_active());
      drop policy if exists "add own push phone" on public.push_subs;
      drop policy if exists "care add push phone" on public.push_subs;
      create policy "care add push phone" on public.push_subs
        for insert to authenticated with check (user_id = auth.uid() and public.care_active());
      drop policy if exists "update own push phone" on public.push_subs;
      drop policy if exists "care update push phone" on public.push_subs;
      create policy "care update push phone" on public.push_subs
        for update to authenticated
        using (user_id = auth.uid() and public.care_active())
        with check (user_id = auth.uid() and public.care_active());
      drop policy if exists "remove own push phone" on public.push_subs;
      drop policy if exists "care remove push phone" on public.push_subs;
      create policy "care remove push phone" on public.push_subs
        for delete to authenticated using (user_id = auth.uid() and public.care_active());
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.reminder_prefs') is not null then
    execute $sql$
      drop policy if exists "see own reminder prefs" on public.reminder_prefs;
      drop policy if exists "care read reminder prefs" on public.reminder_prefs;
      create policy "care read reminder prefs" on public.reminder_prefs
        for select to authenticated using (user_id = auth.uid() and public.care_active());
      drop policy if exists "set own reminder prefs" on public.reminder_prefs;
      drop policy if exists "care set reminder prefs" on public.reminder_prefs;
      create policy "care set reminder prefs" on public.reminder_prefs
        for insert to authenticated with check (user_id = auth.uid() and public.care_active());
      drop policy if exists "change own reminder prefs" on public.reminder_prefs;
      drop policy if exists "care change reminder prefs" on public.reminder_prefs;
      create policy "care change reminder prefs" on public.reminder_prefs
        for update to authenticated
        using (user_id = auth.uid() and public.care_active())
        with check (user_id = auth.uid() and public.care_active());
    $sql$;
  end if;
end
$guard$;

-- 3. Sitter links (PetLyfe Care) ----------------------------------------------
-- Reading an active link and making a new one need Care. Removing a link stays
-- open, so an owner can always revoke one. The server routes (api/enquiries.ts)
-- also check the owner's Care before serving or changing a sitter page.

do $guard$
begin
  if to_regclass('public.sitter_links') is not null then
    execute $sql$
      drop policy if exists "owners read their own sitter links" on public.sitter_links;
      drop policy if exists "care read sitter links" on public.sitter_links;
      create policy "care read sitter links" on public.sitter_links
        for select to authenticated using (user_id = auth.uid() and public.care_active());
      drop policy if exists "owners add their own sitter links" on public.sitter_links;
      drop policy if exists "care add sitter links" on public.sitter_links;
      create policy "care add sitter links" on public.sitter_links
        for insert to authenticated
        with check (
          user_id = auth.uid()
          and public.care_active()
          and expires_at > now()
          and expires_at <= now() + interval '8 days'
        );
    $sql$;
  end if;
end
$guard$;

do $guard$
begin
  if to_regclass('public.sitter_ticks') is not null then
    execute $sql$
      drop policy if exists "owners read their own sitter ticks" on public.sitter_ticks;
      drop policy if exists "care read sitter ticks" on public.sitter_ticks;
      create policy "care read sitter ticks" on public.sitter_ticks
        for select to authenticated using (user_id = auth.uid() and public.care_active());
    $sql$;
  end if;
end
$guard$;
