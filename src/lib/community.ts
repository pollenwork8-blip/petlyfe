import { useSyncExternalStore } from 'react'
import type { FileData, Forum, ForumPost, PlaceReview } from '../types'

/**
 * Community content lives outside the per-account data because it belongs to a
 * place or an estate, not to one login. On this device every account reads the
 * same list, which is what makes the forums and reviews user-powered: one
 * neighbour's post shows up for the next account that signs in.
 */
export const COMMUNITY_KEY = 'pawtrack.community.v1'

export type Community = {
  forums: Forum[]
  /** Reviews keyed by place id, newest first. */
  reviews: Record<string, PlaceReview[]>
}

export type NewMember = { email: string; name: string; address: string }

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

/** A person can belong to one estate forum, so this finds *their* forum. */
export const findForumOf = (forums: Forum[], email: string): Forum | undefined =>
  email ? forums.find((forum) => forum.members.some((member) => member.email === email)) : undefined

export function ratingSummary(reviews: PlaceReview[]): { avg: number; count: number } {
  const count = reviews.length
  if (!count) return { avg: 0, count }
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  return { avg: total / count, count }
}

const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const daysAgo = (days: number): string => new Date(Date.now() - days * 86400000).toISOString()

/** Two estate forums and a handful of reviews so a new device is not a ghost town. */
function seed(): Community {
  return {
    forums: [
      {
        id: 'riverbend-estate',
        name: 'Riverbend Estate',
        estate: 'Riverbend Estate, Bryanston',
        address: 'Riverbend Estate, Bryanston',
        created: daysAgo(46),
        createdBy: { email: 'nomsa@example.com', name: 'Nomsa Dlamini' },
        members: [
          {
            email: 'nomsa@example.com',
            name: 'Nomsa Dlamini',
            address: '12 Riverbend Way',
            joined: daysAgo(46),
          },
          {
            email: 'thabo@example.com',
            name: 'Thabo Mokoena',
            address: '4 Willow Close',
            joined: daysAgo(31),
          },
          { email: 'jess@example.com', name: 'Jess Naidoo', address: '9 Heron Bend', joined: daysAgo(12) },
        ],
        posts: [
          {
            id: 'rb-boom-cat',
            author: 'Nomsa Dlamini',
            email: 'nomsa@example.com',
            text: 'Small grey cat sitting by the boom gate since this morning. No collar, very friendly. If she is yours, she is safe on my stoep for now.',
            t: daysAgo(2),
            likes: ['thabo@example.com', 'jess@example.com'],
            replies: [
              {
                id: 'rb-boom-cat-reply',
                author: 'Jess Naidoo',
                email: 'jess@example.com',
                text: 'That is the Bakers’ cat from number 18 — I have let them know. Thank you for keeping her in.',
                t: daysAgo(2),
              },
            ],
          },
          {
            id: 'rb-gate',
            author: 'Thabo Mokoena',
            email: 'thabo@example.com',
            text: 'Gate motor is being repaired tomorrow between 9 and 11. The pedestrian gate stays open, so please keep an eye on the dogs near the road.',
            t: daysAgo(6),
            likes: ['nomsa@example.com'],
            replies: [],
          },
        ],
      },
      {
        id: 'kloofview-gardens',
        name: 'Kloofview Gardens',
        estate: 'Kloofview Gardens, Randburg',
        address: 'Kloofview Gardens, Randburg',
        created: daysAgo(88),
        createdBy: { email: 'lindiwe@example.com', name: 'Lindiwe Khumalo' },
        members: [
          {
            email: 'lindiwe@example.com',
            name: 'Lindiwe Khumalo',
            address: '3 Kloofview Terrace',
            joined: daysAgo(88),
          },
          { email: 'pieter@example.com', name: 'Pieter van Wyk', address: '21 Aloe Lane', joined: daysAgo(64) },
          { email: 'aisha@example.com', name: 'Aisha Patel', address: '8 Fern Walk', joined: daysAgo(27) },
        ],
        posts: [
          {
            id: 'kg-walk',
            author: 'Lindiwe Khumalo',
            email: 'lindiwe@example.com',
            text: 'Starting a Sunday morning walk group at 6:30 from the communal garden. All dogs welcome, leads on until we reach the park.',
            t: daysAgo(4),
            likes: ['pieter@example.com', 'aisha@example.com'],
            replies: [
              {
                id: 'kg-walk-reply',
                author: 'Pieter van Wyk',
                email: 'pieter@example.com',
                text: 'We will be there with our two. Bringing extra water.',
                t: daysAgo(3),
              },
            ],
          },
          {
            id: 'kg-vet',
            author: 'Aisha Patel',
            email: 'aisha@example.com',
            text: 'The mobile vet is in the estate on Thursday. She does microchip checks for free if you book at the office.',
            t: daysAgo(11),
            likes: [],
            replies: [],
          },
        ],
      },
    ],
    reviews: {
      'walkhaven-dog-park': [
        {
          id: 'rv-walkhaven-1',
          placeId: 'walkhaven-dog-park',
          rating: 5,
          text: 'Huge open runs and a dam for the water dogs. Weekday mornings are quiet and the shade near the entrance is a lifesaver in summer.',
          author: 'Thabo Mokoena',
          email: 'thabo@example.com',
          t: daysAgo(9),
        },
        {
          id: 'rv-walkhaven-2',
          placeId: 'walkhaven-dog-park',
          rating: 4,
          text: 'Lovely outing, but the far side has no fence line in places — keep a recall-trained dog close. Bring your own water.',
          author: 'Jess Naidoo',
          email: 'jess@example.com',
          t: daysAgo(21),
        },
      ],
      'delta-park': [
        {
          id: 'rv-delta-1',
          placeId: 'delta-park',
          rating: 4,
          text: 'Shaded paths and lots of friendly regulars. The parking off Road No. 3 fills up fast on weekends.',
          author: 'Lindiwe Khumalo',
          email: 'lindiwe@example.com',
          t: daysAgo(14),
        },
      ],
      'the-wilds': [
        {
          id: 'rv-wilds-1',
          placeId: 'the-wilds',
          rating: 5,
          text: 'Best early-morning walk in the city. Steep in places, so take it slow with older dogs, and keep leads on near the lookout.',
          author: 'Aisha Patel',
          email: 'aisha@example.com',
          t: daysAgo(5),
        },
      ],
      'genius-dog-park': [
        {
          id: 'rv-genius-1',
          placeId: 'genius-dog-park',
          rating: 4,
          text: 'Double gates make it easy to get in without a dash for the road. Small dogs have their own section.',
          author: 'Pieter van Wyk',
          email: 'pieter@example.com',
          t: daysAgo(18),
        },
      ],
    },
  }
}

function read(): Community {
  try {
    const raw = localStorage.getItem(COMMUNITY_KEY)
    if (!raw) {
      const fresh = seed()
      write(fresh)
      return fresh
    }
    const parsed = JSON.parse(raw) as Partial<Community>
    return {
      forums: (Array.isArray(parsed.forums) ? parsed.forums : []).map((forum) => ({
        ...forum,
        posts: (Array.isArray(forum.posts) ? forum.posts : []).map((post) => ({
          ...post,
          likes: Array.isArray(post.likes) ? post.likes : [],
        })),
      })),
      reviews:
        parsed.reviews && typeof parsed.reviews === 'object' && !Array.isArray(parsed.reviews)
          ? parsed.reviews
          : {},
    }
  } catch {
    return { forums: [], reviews: {} }
  }
}

function write(next: Community): void {
  try {
    localStorage.setItem(COMMUNITY_KEY, JSON.stringify(next))
  } catch {
    /* storage full or unavailable: keep the in-memory copy for this session */
  }
}

let state: Community = read()
const listeners = new Set<() => void>()

function commit(next: Community): void {
  state = next
  write(next)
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

// Another tab editing the same device copy should show up here too.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== COMMUNITY_KEY) return
    state = read()
    listeners.forEach((listener) => listener())
  })
}

export type ForumResult =
  | { ok: true; forum: Forum }
  | { ok: false; reason: 'exists'; forum: Forum }
  | { ok: false; reason: 'taken'; forum: Forum }
  | { ok: false; reason: 'missing' | 'none' }

/**
 * Starts the one forum for an estate. If the estate already has a forum this
 * refuses and hands it back, so the caller can offer to join instead.
 */
export function createForum(input: {
  name: string
  estate: string
  address: string
  member: NewMember
}): ForumResult {
  const forums = state.forums
  const mine = findForumOf(forums, input.member.email)
  if (mine) return { ok: false, reason: 'taken', forum: mine }

  const existing = findForumByEstate(forums, input.estate)
  if (existing) return { ok: false, reason: 'exists', forum: existing }

  const estate = input.estate.trim()
  if (!estate) return { ok: false, reason: 'none' }

  const now = new Date().toISOString()
  const forum: Forum = {
    id: uid(),
    name: input.name.trim() || estate,
    estate,
    address: input.address.trim(),
    created: now,
    createdBy: { email: input.member.email, name: input.member.name },
    members: [{ ...input.member, joined: now }],
    posts: [],
  }
  commit({ ...state, forums: [...forums, forum] })
  return { ok: true, forum }
}

/** Joins a forum, unless this person is already in a different one. */
export function joinForum(forumId: string, member: NewMember): ForumResult {
  const forums = state.forums
  const target = forums.find((forum) => forum.id === forumId)
  if (!target) return { ok: false, reason: 'missing' }

  const mine = findForumOf(forums, member.email)
  if (mine && mine.id !== forumId) return { ok: false, reason: 'taken', forum: mine }
  if (mine?.id === forumId) return { ok: true, forum: target }

  const next: Forum = {
    ...target,
    members: [...target.members, { ...member, joined: new Date().toISOString() }],
  }
  commit({ ...state, forums: forums.map((forum) => (forum.id === forumId ? next : forum)) })
  return { ok: true, forum: next }
}

/** A member's display name follows their handle — including everything they posted. */
export function renameForumMember(forumId: string, email: string, name: string): void {
  const forums = state.forums.map((forum) =>
    forum.id !== forumId
      ? forum
      : {
          ...forum,
          members: forum.members.map((member) =>
            member.email === email ? { ...member, name } : member,
          ),
          posts: forum.posts.map((post) => ({
            ...post,
            author: post.email === email ? name : post.author,
            replies: post.replies.map((reply) =>
              reply.email === email ? { ...reply, author: name } : reply,
            ),
          })),
        },
  )
  commit({ ...state, forums })
}

/** A membership's address follows the profile, so the group never keeps a stale one. */
export function setForumMemberAddress(email: string, address: string): void {
  const next = address.trim()
  if (!email) return
  let changed = false
  const forums = state.forums.map((forum) => {
    const member = forum.members.find((item) => item.email === email)
    if (!member || member.address === next) return forum
    changed = true
    return {
      ...forum,
      members: forum.members.map((item) =>
        item.email === email ? { ...item, address: next } : item,
      ),
    }
  })
  if (changed) commit({ ...state, forums })
}

/** Leaving a forum frees the person to join another one. Empty forums close. */
export function leaveForum(forumId: string, email: string): void {
  const forums = state.forums
    .map((forum) =>
      forum.id === forumId
        ? { ...forum, members: forum.members.filter((member) => member.email !== email) }
        : forum,
    )
    .filter((forum) => forum.members.length > 0)
  commit({ ...state, forums })
}

export function addForumPost(
  forumId: string,
  input: { author: string; email: string; text: string; photo?: FileData },
): void {
  const post: ForumPost = {
    id: uid(),
    author: input.author,
    email: input.email,
    text: input.text,
    photo: input.photo ?? null,
    t: new Date().toISOString(),
    replies: [],
    likes: [],
  }
  const forums = state.forums.map((forum) =>
    forum.id === forumId ? { ...forum, posts: [post, ...forum.posts].slice(0, 100) } : forum,
  )
  commit({ ...state, forums })
}

/** Likes are per member, and tapping again removes yours. */
export function toggleForumLike(forumId: string, postId: string, email: string): void {
  if (!email) return
  const forums = state.forums.map((forum) =>
    forum.id !== forumId
      ? forum
      : {
          ...forum,
          posts: forum.posts.map((post) =>
            post.id !== postId
              ? post
              : {
                  ...post,
                  likes: post.likes.includes(email)
                    ? post.likes.filter((item) => item !== email)
                    : [...post.likes, email],
                },
          ),
        },
  )
  commit({ ...state, forums })
}

export function addForumReply(
  forumId: string,
  postId: string,
  input: { author: string; email: string; text: string },
): void {
  const forums = state.forums.map((forum) => {
    if (forum.id !== forumId) return forum
    return {
      ...forum,
      posts: forum.posts.map((post) =>
        post.id === postId
          ? {
              ...post,
              replies: [
                ...post.replies,
                { id: uid(), ...input, t: new Date().toISOString() },
              ],
            }
          : post,
      ),
    }
  })
  commit({ ...state, forums })
}

export function removeForumPost(forumId: string, postId: string): void {
  const forums = state.forums.map((forum) =>
    forum.id === forumId
      ? { ...forum, posts: forum.posts.filter((post) => post.id !== postId) }
      : forum,
  )
  commit({ ...state, forums })
}

export function removeForumReply(forumId: string, postId: string, replyId: string): void {
  const forums = state.forums.map((forum) => {
    if (forum.id !== forumId) return forum
    return {
      ...forum,
      posts: forum.posts.map((post) =>
        post.id === postId
          ? { ...post, replies: post.replies.filter((reply) => reply.id !== replyId) }
          : post,
      ),
    }
  })
  commit({ ...state, forums })
}

/** One review per person per place: posting again updates their review. */
export function addPlaceReview(
  placeId: string,
  input: { rating: number; text: string; author: string; email: string },
): void {
  const review: PlaceReview = {
    id: uid(),
    placeId,
    rating: Math.min(5, Math.max(1, Math.round(input.rating))),
    text: input.text,
    author: input.author,
    email: input.email,
    t: new Date().toISOString(),
  }
  const list = state.reviews[placeId] ?? []
  const next = [review, ...list.filter((item) => item.email !== input.email)]
  commit({ ...state, reviews: { ...state.reviews, [placeId]: next } })
}

export function removePlaceReview(placeId: string, email: string): void {
  const reviews = { ...state.reviews }
  const list = (reviews[placeId] ?? []).filter((item) => item.email !== email)
  if (list.length) reviews[placeId] = list
  else delete reviews[placeId]
  commit({ ...state, reviews })
}
