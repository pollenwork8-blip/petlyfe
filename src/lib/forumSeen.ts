import { useSyncExternalStore } from 'react'
import type { Forum, ForumPost } from '../types'

/**
 * How far each member has read each estate group's feed. It sits beside the
 * community content on this device, but it belongs to one login: a marker is
 * never shared, and it is never written into the group's own data.
 */
export const SEEN_KEY = 'pawtrack.community.seen.v1'

type Seen = Record<string, string>

const seenId = (email: string, forumId: string): string => email + '::' + forumId

function read(): Seen {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const entries = Object.entries(parsed).filter(
      ([, at]) => typeof at === 'string' && !Number.isNaN(Date.parse(at)),
    )
    return Object.fromEntries(entries) as Seen
  } catch {
    return {}
  }
}

function write(next: Seen): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(next))
  } catch {
    /* storage full or unavailable: the markers still hold for this session */
  }
}

let state: Seen = read()
const listeners = new Set<() => void>()

function commit(next: Seen): void {
  state = next
  write(next)
  listeners.forEach((listener) => listener())
}

export const getForumSeen = (): Seen => state

export function subscribeForumSeen(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useForumSeen(): Seen {
  return useSyncExternalStore(subscribeForumSeen, getForumSeen, getForumSeen)
}

// Another tab reading the same group moves the same markers, so its badge clears too.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== SEEN_KEY) return
    state = read()
    listeners.forEach((listener) => listener())
  })
}

/** The moment this member last opened the group, or null if they never have. */
export function forumSeenAt(seen: Seen, email: string, forumId: string): string | null {
  if (!email || !forumId) return null
  return seen[seenId(email, forumId)] ?? null
}

/** Only ever moves forward, so a stale tab cannot make read posts new again. */
export function markForumSeen(email: string, forumId: string, at: string): void {
  if (!email || !forumId) return
  const moment = Date.parse(at)
  if (Number.isNaN(moment)) return
  const key = seenId(email, forumId)
  const previous = state[key]
  if (previous && Date.parse(previous) >= moment) return
  commit({ ...state, [key]: new Date(moment).toISOString() })
}

/**
 * What other members posted in a group since `since`. Your own posts never
 * count, and a first visit has nothing to compare against, so it shows nothing:
 * the badge only ever counts activity the member was actually away for.
 */
export function postsSince(
  forum: Forum | undefined,
  email: string,
  since: string | null,
): ForumPost[] {
  const after = since ? Date.parse(since) : NaN
  if (!forum || !email || Number.isNaN(after)) return []
  return forum.posts.filter((post) => post.email !== email && Date.parse(post.t) > after)
}
