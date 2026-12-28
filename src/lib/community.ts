import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import type { FileData, Forum, ForumMember, ForumPost, ForumReply } from '../types'

/**
 * Friends and estate groups belong to the people who use them, not to one
 * browser. They live in the PetLyfe database, so a post written on one phone is
 * there on the next one. Row-level security lets anyone read a feed and lets an
 * account change only its own rows.
 *
 * The last copy is cached in this browser so a feed still opens with no signal.
 * The cache is never what gets published, and a reload replaces it with what the
 * database holds.
 */
export const COMMUNITY_KEY = 'pawtrack.community.v2'

/**
 * The one open feed: every account reads and posts to it, with no estate and no
 * membership. Estate groups sit beside it and are still joined by hand.
 */
export const TIMELINE_ID = 'petlyfe-timeline'

/** A person this account has blocked: their posts and comments are hidden. */
export type BlockedUser = { id: string; name: string }

/** The public face a feed shows for an account: first name, Founding badge and profile picture. */
export type MemberProfile = { id: string; name: string; founding: boolean; photo: string }

export type Community = {
  forums: Forum[]
  /** The signed-in account's id, or null when there is no cloud session. */
  userId: string | null
  /** True once the database has answered at least once. */
  ready: boolean
  /** People this account has blocked, newest last. */
  blocked: BlockedUser[]
  /** First names and Founding badges by account id, for posts and comments. */
  profiles: Record<string, MemberProfile>
}

export type NewMember = { email: string; name: string; address: string }

type ForumRow = {
  id: string
  name: string
  estate: string
  address: string
  is_timeline: boolean
  created_by_name: string
  created_at: string
}

type MemberRow = {
  forum_id: string
  user_id: string
  name: string
  address: string
  joined_at: string
}

type PostRow = {
  id: string
  forum_id: string
  user_id: string | null
  author: string
  body: string
  photo: string | null
  feeling?: string | null
  place?: string | null
  pet_photo?: string | null
  created_at: string
}

type LikeRow = { post_id: string; user_id: string }

type BlockRow = { blocked_id: string; blocked_name: string }

type ProfileRow = {
  user_id: string
  display_name: string | null
  founding_no: number | null
  photo?: string | null
}

type ReplyRow = {
  id: string
  post_id: string
  user_id: string | null
  author: string
  body: string
  created_at: string
}

export const estateKey = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export const findForumByEstate = (forums: Forum[], estate: string): Forum | undefined => {
  const key = estateKey(estate)
  if (!key) return undefined
  const exact = forums.find((forum) => estateKey(forum.estate) === key)
  if (exact) return exact
  // "Riverbend Estate" should find "Riverbend Estate, Bryanston" and the reverse.
  return forums.find((forum) => {
    const forumKey = estateKey(forum.estate)
    return forumKey.startsWith(key + ' ') || key.startsWith(forumKey + ' ')
  })
}

/**
 * A person can belong to one estate group, so this finds *their* group by their
 * account id. Member ids are account ids, never addresses, so a changed email
 * never loses a membership.
 */
export const findForumOf = (forums: Forum[], userId: string): Forum | undefined =>
  userId ? forums.find((forum) => forum.members.some((member) => member.email === userId)) : undefined

const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

/**
 * Tell the server about a new post, comment or like. The server works out who
 * should get an in-app notification or a push and writes the rows; this is
 * best effort, so a failure never blocks the post itself.
 */
async function notifyFriends(
  event: 'post' | 'reply' | 'like',
  payload: { postId: string; replyId?: string },
): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch('/api/enquiries?route=notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify({ event, ...payload }),
    })
  } catch {
    /* the post is saved; the next event catches up */
  }
}

const timelineFallback = (): Forum => ({
  id: TIMELINE_ID,
  name: 'Friends',
  estate: 'Everyone',
  address: '',
  created: new Date().toISOString(),
  createdBy: { email: '', name: 'PetLyfe' },
  members: [],
  posts: [],
})

function readCache(): Community {
  try {
    const raw = localStorage.getItem(COMMUNITY_KEY)
    if (!raw) return { forums: [], userId: null, ready: false, blocked: [], profiles: {} }
    const parsed = JSON.parse(raw) as Partial<Community>
    const blocked = (Array.isArray(parsed.blocked) ? parsed.blocked : []).filter(
      (entry): entry is BlockedUser =>
        Boolean(entry) && typeof entry.id === 'string' && entry.id.length > 0,
    )
    const profiles: Record<string, MemberProfile> = {}
    if (parsed.profiles && typeof parsed.profiles === 'object') {
      for (const [id, face] of Object.entries(parsed.profiles as Record<string, MemberProfile>)) {
        profiles[id] = {
          id,
          name: typeof face?.name === 'string' ? face.name : '',
          founding: Boolean(face?.founding),
          photo: typeof face?.photo === 'string' ? face.photo : '',
        }
      }
    }
    const forums = (Array.isArray(parsed.forums) ? parsed.forums : []).map((forum) => ({
      ...forum,
      members: Array.isArray(forum.members) ? forum.members : [],
      posts: (Array.isArray(forum.posts) ? forum.posts : []).map((post) => ({
        ...post,
        likes: Array.isArray(post.likes) ? post.likes : [],
        replies: Array.isArray(post.replies) ? post.replies : [],
      })),
    }))
    return { forums, userId: null, ready: false, blocked, profiles }
  } catch {
    return { forums: [], userId: null, ready: false, blocked: [], profiles: {} }
  }
}

function writeCache(next: Community): void {
  try {
    localStorage.setItem(
      COMMUNITY_KEY,
      JSON.stringify({
        forums: next.forums,
        userId: next.userId,
        ready: true,
        blocked: next.blocked,
        profiles: next.profiles,
      }),
    )
  } catch {
    /* storage full or unavailable: the database copy is the real one */
  }
}

let state: Community = readCache()
const listeners = new Set<() => void>()

function commit(next: Community): void {
  state = next
  writeCache(next)
  listeners.forEach((listener) => listener())
}

export function subscribeCommunity(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getCommunity = (): Community => state

export function useCommunity(): Community {
  return useSyncExternalStore(subscribeCommunity, getCommunity, getCommunity)
}

/** Assembles the forums the screens draw: groups, members, posts, likes, replies. */
function build(
  forums: ForumRow[],
  members: MemberRow[],
  posts: PostRow[],
  likes: LikeRow[],
  replies: ReplyRow[],
): Forum[] {
  const assembled = forums.map((forum) => {
    const forumMembers: ForumMember[] = members
      .filter((member) => member.forum_id === forum.id)
      .map((member) => ({
        email: member.user_id,
        name: member.name,
        address: member.address,
        joined: member.joined_at,
      }))
      .sort((a, b) => a.joined.localeCompare(b.joined))

    const forumPosts: ForumPost[] = posts
      .filter((post) => post.forum_id === forum.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((post) => ({
        id: post.id,
        author: post.author,
        // The account id stands where the old local copy used an email address.
        email: post.user_id ?? '',
        text: post.body,
        photo: post.photo
          ? ({ name: 'photo', type: 'image/jpeg', data: post.photo } as FileData)
          : null,
        feeling: post.feeling ?? undefined,
        place: post.place ?? undefined,
        petPhoto: post.pet_photo ?? null,
        t: post.created_at,
        likes: likes.filter((like) => like.post_id === post.id).map((like) => like.user_id),
        replies: replies
          .filter((reply) => reply.post_id === post.id)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map(
            (reply): ForumReply => ({
              id: reply.id,
              author: reply.author,
              email: reply.user_id ?? '',
              text: reply.body,
              t: reply.created_at,
            }),
          ),
      }))

    return {
      id: forum.id,
      name: forum.name,
      estate: forum.estate,
      address: forum.address,
      created: forum.created_at,
      createdBy: { email: '', name: forum.created_by_name },
      members: forumMembers,
      posts: forumPosts,
    }
  })

  // A group closes when its last member leaves, and the open feed always stays.
  const visible = assembled.filter(
    (forum) => forum.id === TIMELINE_ID || forum.members.length > 0,
  )
  if (!visible.some((forum) => forum.id === TIMELINE_ID)) visible.unshift(timelineFallback())
  return visible
}

let loading = false

/**
 * Public feed faces for the accounts in the loaded feed, in chunks so a long
 * feed never makes a URL longer than the server takes. Null when unreadable
 * (offline, or the founding SQL has not been run yet), so the cached copy stays.
 */
async function loadProfiles(ids: string[]): Promise<Record<string, MemberProfile> | null> {
  const unique = Array.from(new Set(ids.filter(Boolean)))
  const out: Record<string, MemberProfile> = {}
  for (let start = 0; start < unique.length; start += 100) {
    const chunk = unique.slice(start, start + 100)
    // Before the profile picture column exists, read the older fields so names
    // and badges still load.
    const full = await supabase
      .from('member_profiles')
      .select('user_id, display_name, founding_no, photo')
      .in('user_id', chunk)
    let rows: ProfileRow[] | null = null
    if (full.error) {
      if (!/photo/i.test(full.error.message ?? '')) return null
      const older = await supabase
        .from('member_profiles')
        .select('user_id, display_name, founding_no')
        .in('user_id', chunk)
      if (older.error) return null
      rows = (older.data ?? []) as ProfileRow[]
    } else {
      rows = (full.data ?? []) as ProfileRow[]
    }
    for (const row of rows) {
      out[row.user_id] = {
        id: row.user_id,
        name: typeof row.display_name === 'string' ? row.display_name : '',
        founding: typeof row.founding_no === 'number',
        photo: typeof row.photo === 'string' ? row.photo : '',
      }
    }
  }
  return out
}

/**
 * Keeps the signed-in account's own feed face in step right after a name
 * change. Returns true when the stored face changed, so the feeds can be read
 * again from the database now that the new name is saved there.
 */
export function rememberProfile(displayName: string, foundingNo: number | null): boolean {
  const me = state.userId
  if (!me) return false
  const prev = state.profiles[me]
  const name = displayName.trim() || prev?.name || ''
  const founding = foundingNo !== null
  if (prev && prev.name === name && prev.founding === founding) return false
  if (!prev && !name && !founding) return false
  commit({
    ...state,
    profiles: { ...state.profiles, [me]: { id: me, name, founding, photo: prev?.photo ?? '' } },
  })
  return true
}

/**
 * Save or clear the signed-in account's own profile picture. The database
 * checks the size and shape and takes the account from the session. On success
 * the cached face changes at once, so posts and comments show it without a
 * reload.
 */
export async function setMemberPhoto(photo: string): Promise<boolean> {
  const me = state.userId
  if (!me) return false
  try {
    const { data, error } = await supabase.rpc('set_member_photo', { p_photo: photo })
    if (error || data !== true) return false
    const prev = state.profiles[me]
    commit({
      ...state,
      profiles: {
        ...state.profiles,
        [me]: {
          id: me,
          name: prev?.name ?? '',
          founding: prev?.founding ?? false,
          photo,
        },
      },
    })
    return true
  } catch {
    return false
  }
}

/** Reads the feeds again soon; a load already running is followed by one more. */
export function refreshCommunity(): void {
  scheduleReload()
}

/** Reads the whole community from the database and swaps the cache for it. */
export async function loadCommunity(): Promise<void> {
  if (loading) return
  loading = true
  try {
    const session = await supabase.auth.getSession()
    const userId = session.data.session?.user.id ?? null
    // Friends is free, so the feed is read for every signed-in account.
    const [forums, members, posts, likes, replies, blocks] = await Promise.all([
      supabase.from('forums').select('*').order('created_at'),
      supabase.from('forum_members').select('*'),
      supabase.from('forum_posts').select('*').order('created_at', { ascending: false }),
      supabase.from('forum_likes').select('post_id, user_id'),
      supabase.from('forum_replies').select('*').order('created_at'),
      // Only signed-in people have a block list; a visitor read returns 401.
      userId
        ? supabase.from('forum_blocks').select('blocked_id, blocked_name').order('created_at')
        : Promise.resolve({ data: [] as BlockRow[], error: null }),
    ])
    if (forums.error || members.error || posts.error || likes.error || replies.error) {
      // Offline: the cached feed stays on screen, and the next visit retries.
      commit({ ...state, userId, ready: true })
      return
    }
    const postRows = (posts.data ?? []) as PostRow[]
    const memberRows = (members.data ?? []) as MemberRow[]
    const replyRows = (replies.data ?? []) as ReplyRow[]
    // Names and Founding badges sit beside the posts, so one lookup covers the feed.
    const profiles = await loadProfiles([
      userId ?? '',
      ...postRows.map((row) => row.user_id ?? ''),
      ...replyRows.map((row) => row.user_id ?? ''),
      ...memberRows.map((row) => row.user_id),
    ])
    commit({
      forums: build(
        (forums.data ?? []) as ForumRow[],
        memberRows,
        postRows,
        (likes.data ?? []) as LikeRow[],
        replyRows,
      ),
      userId,
      ready: true,
      blocked: blocks.error
        ? state.blocked
        : ((blocks.data ?? []) as BlockRow[]).map((row) => ({
            id: row.blocked_id,
            name: row.blocked_name,
          })),
      profiles: profiles ?? state.profiles,
    })
  } catch {
    /* no signal: keep the cached copy */
  } finally {
    loading = false
  }
}

let timer: number | undefined

function scheduleReload(): void {
  if (typeof window === 'undefined') return
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    timer = undefined
    // A reload already running could miss this change, so ask again after it.
    if (loading) {
      scheduleReload()
      return
    }
    void loadCommunity()
  }, 350)
}

let listening = false

/** A change on another device arrives here instead of waiting for a reload. */
function listen(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  const channel = supabase.channel('community')
  for (const table of ['forums', 'forum_members', 'forum_posts', 'forum_likes', 'forum_replies']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => scheduleReload())
  }
  channel.subscribe()
  supabase.auth.onAuthStateChange(() => {
    void loadCommunity()
  })
  window.addEventListener('online', () => void loadCommunity())
}

if (typeof window !== 'undefined') {
  void loadCommunity()
  listen()
}

export type ForumResult =
  | { ok: true; forum: Forum }
  | { ok: false; reason: 'exists'; forum: Forum }
  | { ok: false; reason: 'taken'; forum: Forum }
  | { ok: false; reason: 'missing' | 'none' }

function patchForums(fn: (forums: Forum[]) => Forum[]): void {
  commit({ ...state, forums: fn(state.forums) })
}

/**
 * Starts the one group for an estate. If the estate already has a group this
 * refuses and hands it back, so the caller can offer to join instead. The row
 * goes up in the background; a refusal from the database reloads the feed.
 */
export function createForum(input: {
  estate: string
  name: string
  address: string
  member: NewMember
}): ForumResult {
  const me = state.userId
  const forums = state.forums
  const mine = me ? findForumOf(forums, me) : undefined
  if (mine) return { ok: false, reason: 'taken', forum: mine }

  const existing = findForumByEstate(forums, input.estate)
  if (existing) return { ok: false, reason: 'exists', forum: existing }

  const estate = input.estate.trim()
  if (!estate) return { ok: false, reason: 'none' }
  if (!me) return { ok: false, reason: 'missing' }

  const now = new Date().toISOString()
  const forum: Forum = {
    id: uid(),
    name: input.name.trim() || estate,
    estate,
    address: input.address.trim(),
    created: now,
    createdBy: { email: me, name: input.member.name },
    members: [
      { email: me, name: input.member.name, address: input.address.trim(), joined: now },
    ],
    posts: [],
  }
  patchForums((list) => [...list, forum])
  void (async () => {
    const { error } = await supabase.from('forums').insert({
      id: forum.id,
      name: forum.name,
      estate: forum.estate,
      address: forum.address,
      created_by_name: input.member.name,
    })
    if (error) {
      await loadCommunity()
      return
    }
    await supabase.from('forum_members').insert({
      forum_id: forum.id,
      user_id: me,
      name: input.member.name,
      address: forum.address,
    })
    await loadCommunity()
  })()
  return { ok: true, forum }
}

/** Joins a group, unless this person is already in a different one. */
export function joinForum(forumId: string, member: NewMember): ForumResult {
  const me = state.userId
  const forums = state.forums
  const target = forums.find((forum) => forum.id === forumId)
  if (!target) return { ok: false, reason: 'missing' }

  const mine = me ? findForumOf(forums, me) : undefined
  if (mine && mine.id !== forumId) return { ok: false, reason: 'taken', forum: mine }
  if (mine?.id === forumId) return { ok: true, forum: target }
  if (!me) return { ok: false, reason: 'missing' }

  const joined = new Date().toISOString()
  const next: Forum = {
    ...target,
    members: [...target.members, { email: me, name: member.name, address: member.address, joined }],
  }
  patchForums((list) => list.map((forum) => (forum.id === forumId ? next : forum)))
  void (async () => {
    await supabase.from('forum_members').insert({
      forum_id: forumId,
      user_id: me,
      name: member.name,
      address: member.address,
    })
    await loadCommunity()
  })()
  return { ok: true, forum: next }
}

/** A member's display name follows their handle — including everything they posted. */
export function renameMember(name: string): void {
  const me = state.userId
  if (!me) return
  patchForums((forums) =>
    forums.map((forum) => ({
      ...forum,
      members: forum.members.map((member) =>
        member.email === me ? { ...member, name } : member,
      ),
      posts: forum.posts.map((post) => ({
        ...post,
        author: post.email === me ? name : post.author,
        replies: post.replies.map((reply) =>
          reply.email === me ? { ...reply, author: name } : reply,
        ),
      })),
    })),
  )
  void (async () => {
    await supabase.from('forum_members').update({ name }).eq('user_id', me)
    await supabase.from('forum_posts').update({ author: name }).eq('user_id', me)
    await supabase.from('forum_replies').update({ author: name }).eq('user_id', me)
    await loadCommunity()
  })()
}

/** A membership's address follows the profile, so the group never keeps a stale one. */
export function setForumMemberAddress(_email: string, address: string): void {
  const me = state.userId
  const next = address.trim()
  if (!me) return
  const current = state.forums.some((forum) =>
    forum.members.some((member) => member.email === me && member.address === next),
  )
  if (current) return
  patchForums((forums) =>
    forums.map((forum) => ({
      ...forum,
      members: forum.members.map((member) =>
        member.email === me ? { ...member, address: next } : member,
      ),
    })),
  )
  void (async () => {
    await supabase.from('forum_members').update({ address: next }).eq('user_id', me)
    await loadCommunity()
  })()
}

/** Leaving a group frees the person to join another one. Empty groups close. */
export function leaveForum(forumId: string, _email: string): void {
  const me = state.userId
  if (!me) return
  patchForums((forums) =>
    forums
      .map((forum) =>
        forum.id === forumId
          ? { ...forum, members: forum.members.filter((member) => member.email !== me) }
          : forum,
      )
      .filter((forum) => forum.members.length > 0 || forum.id === TIMELINE_ID),
  )
  void (async () => {
    await supabase.from('forum_members').delete().eq('forum_id', forumId).eq('user_id', me)
    await loadCommunity()
  })()
}

export function addForumPost(
  forumId: string,
  input: {
    author: string
    email: string
    text: string
    photo?: FileData
    feeling?: string
    place?: string
    petPhoto?: string | null
  },
): void {
  const me = state.userId
  if (!me) return
  const post: ForumPost = {
    id: uid(),
    author: input.author,
    email: me,
    text: input.text,
    photo: input.photo ?? null,
    feeling: input.feeling,
    place: input.place,
    petPhoto: input.petPhoto ?? null,
    t: new Date().toISOString(),
    replies: [],
    likes: [],
  }
  patchForums((forums) =>
    forums.map((forum) =>
      forum.id === forumId ? { ...forum, posts: [post, ...forum.posts].slice(0, 100) } : forum,
    ),
  )
  void (async () => {
    const base = {
      id: post.id,
      forum_id: forumId,
      user_id: me,
      author: input.author,
      body: input.text,
      photo: input.photo?.data ?? null,
    }
    let { error } = await supabase.from('forum_posts').insert({
      ...base,
      feeling: input.feeling ?? null,
      place: input.place ?? null,
      pet_photo: input.petPhoto ?? null,
    })
    // Before the post-details SQL has run, the post still saves without them.
    if (
      error &&
      (error.code === 'PGRST204' || /column .* does not exist/i.test(error.message))
    ) {
      const retry = await supabase.from('forum_posts').insert(base)
      error = retry.error
    }
    if (error) await loadCommunity()
    else void notifyFriends('post', { postId: post.id })
  })()
}

/** Likes are per account, and tapping again removes yours. */
export function toggleForumLike(_forumId: string, postId: string, _email: string): void {
  const me = state.userId
  if (!me) return
  const mine = state.forums
    .flatMap((forum) => forum.posts)
    .find((post) => post.id === postId)
    ?.likes.includes(me)
  patchForums((forums) =>
    forums.map((forum) => ({
      ...forum,
      posts: forum.posts.map((post) =>
        post.id !== postId
          ? post
          : {
              ...post,
              likes: mine ? post.likes.filter((id) => id !== me) : [...post.likes, me],
            },
      ),
    })),
  )
  void (async () => {
    const query = mine
      ? supabase.from('forum_likes').delete().eq('post_id', postId).eq('user_id', me)
      : supabase.from('forum_likes').insert({ post_id: postId, user_id: me })
    const { error } = await query
    if (error) await loadCommunity()
    else if (!mine) void notifyFriends('like', { postId })
  })()
}

export function addForumReply(
  _forumId: string,
  postId: string,
  input: { author: string; email: string; text: string },
): void {
  const me = state.userId
  if (!me) return
  const reply: ForumReply = {
    id: uid(),
    author: input.author,
    email: me,
    text: input.text,
    t: new Date().toISOString(),
  }
  patchForums((forums) =>
    forums.map((forum) => ({
      ...forum,
      posts: forum.posts.map((post) =>
        post.id === postId ? { ...post, replies: [...post.replies, reply] } : post,
      ),
    })),
  )
  void (async () => {
    const { error } = await supabase.from('forum_replies').insert({
      id: reply.id,
      post_id: postId,
      user_id: me,
      author: input.author,
      body: input.text,
    })
    if (error) await loadCommunity()
    else void notifyFriends('reply', { postId, replyId: reply.id })
  })()
}

/** True when this account has blocked the person who wrote a post or reply. */
export const isBlocked = (community: Community, userId: string): boolean =>
  Boolean(userId) && community.blocked.some((entry) => entry.id === userId)

/** Posts from people this account blocked stay out of the feed, and so do their comments. */
export const visiblePosts = (community: Community, posts: ForumPost[]): ForumPost[] =>
  posts.filter((post) => !isBlocked(community, post.email))

/**
 * A report goes to PetLyfe and not back to the app: the table has no read
 * policy, so the reporter cannot see reports, and neither can anyone else.
 */
export async function reportPost(
  postId: string,
  reason: string,
  note = '',
): Promise<boolean> {
  const me = state.userId
  if (!me) return false
  try {
    const { error } = await supabase
      .from('forum_reports')
      .insert({ post_id: postId, reporter: me, reason, note })
    return !error
  } catch {
    return false
  }
}

/** Blocking hides every post and comment from one account, on this device at once. */
export function blockUser(blockedId: string, name: string): void {
  const me = state.userId
  if (!me || !blockedId || blockedId === me) return
  if (state.blocked.some((entry) => entry.id === blockedId)) return
  commit({ ...state, blocked: [...state.blocked, { id: blockedId, name }] })
  void (async () => {
    const { error } = await supabase
      .from('forum_blocks')
      .insert({ user_id: me, blocked_id: blockedId, blocked_name: name })
    if (error && error.code !== '23505') await loadCommunity()
  })()
}

export function unblockUser(blockedId: string): void {
  const me = state.userId
  if (!me) return
  commit({ ...state, blocked: state.blocked.filter((entry) => entry.id !== blockedId) })
  void (async () => {
    await supabase.from('forum_blocks').delete().eq('user_id', me).eq('blocked_id', blockedId)
    await loadCommunity()
  })()
}

export function removeForumPost(_forumId: string, postId: string): void {
  if (!state.userId) return
  patchForums((forums) =>
    forums.map((forum) => ({
      ...forum,
      posts: forum.posts.filter((post) => post.id !== postId),
    })),
  )
  void (async () => {
    await supabase.from('forum_posts').delete().eq('id', postId)
    await loadCommunity()
  })()
}

export function removeForumReply(_forumId: string, _postId: string, replyId: string): void {
  if (!state.userId) return
  patchForums((forums) =>
    forums.map((forum) => ({
      ...forum,
      posts: forum.posts.map((post) => ({
        ...post,
        replies: post.replies.filter((reply) => reply.id !== replyId),
      })),
    })),
  )
  void (async () => {
    await supabase.from('forum_replies').delete().eq('id', replyId)
    await loadCommunity()
  })()
}
