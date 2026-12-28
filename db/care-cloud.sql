-- PetLyfe Care covers every cloud feature.
--
-- Run this file after the feature files (or just run db/run-all.sql, which
-- includes it at the end). Safe to run again.
--
-- Care is on while the account has a plus_subs row whose `until` is in the
-- future (including the free first 3 months). When Care is off:
--   * Friends feeds, groups, posts, comments, likes and place reviews are locked.
--   * Notifications, push phones and email reminders are locked.
--   * Sitter links stop opening and cannot be made or changed.
--   * Cloud saves and uploads stay blocked by db/care.sql.
-- Features that stay on the phone (records, cards, poster, phone files, phone
-- reminders) stay free. The Market listing has its own free 3 months and its own
-- monthly charge, so listing uploads still work through listing_active().
--
-- These rules run in the database, so an old app or a direct call cannot skip
-- them. The server routes use the service key, so they keep working; they check
-- Care themselves where a person opens or changes a cloud feature.

-- 1. Friends, estate groups and place reviews --------------------------------

drop policy if exists "forums are readable" on public.forums;
drop policy if exists "care forums read" on public.forums;
create policy "care forums read" on public.forums
  for select to authenticated using (public.care_active());

drop policy if exists "start a group" on public.forums;
drop policy if exists "care start a group" on public.forums;
create policy "care start a group" on public.forums
  for insert to authenticated with check (not is_timeline and public.care_active());

drop policy if exists "members are readable" on public.forum_members;
drop policy if exists "care members read" on public.forum_members;
create policy "care members read" on public.forum_members
  for select to authenticated using (public.care_active());

drop policy if exists "join a group" on public.forum_members;
drop policy if exists "care join a group" on public.forum_members;
create policy "care join a group" on public.forum_members
  for insert to authenticated with check (user_id = auth.uid() and public.care_active());

drop policy if exists "change own membership" on public.forum_members;
drop policy if exists "care change own membership" on public.forum_members;
create policy "care change own membership" on public.forum_members
  for update to authenticated
  using (user_id = auth.uid() and public.care_active())
  with check (user_id = auth.uid() and public.care_active());

drop policy if exists "leave a group" on public.forum_members;
drop policy if exists "care leave a group" on public.forum_members;
create policy "care leave a group" on public.forum_members
  for delete to authenticated using (user_id = auth.uid() and public.care_active());

drop policy if exists "posts are readable" on public.forum_posts;
drop policy if exists "care posts read" on public.forum_posts;
create policy "care posts read" on public.forum_posts
  for select to authenticated using (public.care_active());

drop policy if exists "write own post" on public.forum_posts;
drop policy if exists "care write own post" on public.forum_posts;
create policy "care write own post" on public.forum_posts
  for insert to authenticated with check (user_id = auth.uid() and public.care_active());

drop policy if exists "edit own post" on public.forum_posts;
drop policy if exists "care edit own post" on public.forum_posts;
create policy "care edit own post" on public.forum_posts
  for update to authenticated
  using (user_id = auth.uid() and public.care_active())
  with check (user_id = auth.uid() and public.care_active());

drop policy if exists "delete own post" on public.forum_posts;
drop policy if exists "care delete own post" on public.forum_posts;
create policy "care delete own post" on public.forum_posts
  for delete to authenticated using (user_id = auth.uid() and public.care_active());

drop policy if exists "likes are readable" on public.forum_likes;
drop policy if exists "care likes read" on public.forum_likes;
create policy "care likes read" on public.forum_likes
  for select to authenticated using (public.care_active());

drop policy if exists "like a post" on public.forum_likes;
drop policy if exists "care like a post" on public.forum_likes;
create policy "care like a post" on public.forum_likes
  for insert to authenticated with check (user_id = auth.uid() and public.care_active());

drop policy if exists "unlike a post" on public.forum_likes;
drop policy if exists "care unlike a post" on public.forum_likes;
create policy "care unlike a post" on public.forum_likes
  for delete to authenticated using (user_id = auth.uid() and public.care_active());

drop policy if exists "replies are readable" on public.forum_replies;
drop policy if exists "care replies read" on public.forum_replies;
create policy "care replies read" on public.forum_replies
  for select to authenticated using (public.care_active());

drop policy if exists "write own reply" on public.forum_replies;
drop policy if exists "care write own reply" on public.forum_replies;
create policy "care write own reply" on public.forum_replies
  for insert to authenticated with check (user_id = auth.uid() and public.care_active());

drop policy if exists "edit own reply" on public.forum_replies;
drop policy if exists "care edit own reply" on public.forum_replies;
create policy "care edit own reply" on public.forum_replies
  for update to authenticated
  using (user_id = auth.uid() and public.care_active())
  with check (user_id = auth.uid() and public.care_active());

drop policy if exists "delete own reply" on public.forum_replies;
drop policy if exists "care delete own reply" on public.forum_replies;
create policy "care delete own reply" on public.forum_replies
  for delete to authenticated using (user_id = auth.uid() and public.care_active());

drop policy if exists "send a report" on public.forum_reports;
drop policy if exists "care send a report" on public.forum_reports;
create policy "care send a report" on public.forum_reports
  for insert to authenticated with check (reporter = auth.uid() and public.care_active());

drop policy if exists "see own blocks" on public.forum_blocks;
drop policy if exists "care see own blocks" on public.forum_blocks;
create policy "care see own blocks" on public.forum_blocks
  for select to authenticated using (user_id = auth.uid() and public.care_active());

drop policy if exists "add a block" on public.forum_blocks;
drop policy if exists "care add a block" on public.forum_blocks;
create policy "care add a block" on public.forum_blocks
  for insert to authenticated with check (user_id = auth.uid() and public.care_active());

drop policy if exists "remove a block" on public.forum_blocks;
drop policy if exists "care remove a block" on public.forum_blocks;
create policy "care remove a block" on public.forum_blocks
  for delete to authenticated using (user_id = auth.uid() and public.care_active());

-- Feed faces (first names and Founding badges) are read by the feeds only.
drop policy if exists "member profiles are readable by signed-in people" on public.member_profiles;
drop policy if exists "care member profiles read" on public.member_profiles;
create policy "care member profiles read" on public.member_profiles
  for select to authenticated using (public.care_active());

-- 2. Notifications, push phones and email reminders ---------------------------

drop policy if exists "people read their own notifications" on public.notifications;
drop policy if exists "care read notifications" on public.notifications;
create policy "care read notifications" on public.notifications
  for select to authenticated using (user_id = auth.uid() and public.care_active());

drop policy if exists "people mark their own notifications read" on public.notifications;
drop policy if exists "care change notifications" on public.notifications;
create policy "care change notifications" on public.notifications
  for update to authenticated
  using (user_id = auth.uid() and public.care_active())
  with check (user_id = auth.uid() and public.care_active());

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

-- 3. Sitter links -------------------------------------------------------------
-- Reading an active link and making a new one need Care. Removing a link stays
-- open, so an owner can always revoke one. The server routes (api/enquiries.ts)
-- also check the owner's Care before serving or changing a sitter page.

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

drop policy if exists "owners read their own sitter ticks" on public.sitter_ticks;
drop policy if exists "care read sitter ticks" on public.sitter_ticks;
create policy "care read sitter ticks" on public.sitter_ticks
  for select to authenticated using (user_id = auth.uid() and public.care_active());

-- 4. Place reviews and votes --------------------------------------------------
-- These tables live on the project from an earlier launch step, so they are
-- touched only when they exist.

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
      execute format('revoke all on public.%I from anon', tbl);
      execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
      execute format(
        'create policy "care read %s" on public.%I for select to authenticated using (public.care_active())',
        tbl, tbl
      );
      execute format(
        'create policy "care add %s" on public.%I for insert to authenticated with check (user_id = auth.uid() and public.care_active())',
        tbl, tbl
      );
      execute format(
        'create policy "care change %s" on public.%I for update to authenticated using (user_id = auth.uid() and public.care_active()) with check (user_id = auth.uid() and public.care_active())',
        tbl, tbl
      );
      execute format(
        'create policy "care remove %s" on public.%I for delete to authenticated using (user_id = auth.uid() and public.care_active())',
        tbl, tbl
      );
    end if;
  end loop;
end $$;
