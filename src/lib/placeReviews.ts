import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import type { PlaceReview } from '../types'

/**
 * Place reviews and votes belong to the place, not to one browser, so they live
 * in the PetLyfe database: a review written on one phone is there on the next.
 * Row-level security lets anyone read them and lets an account change only its
 * own row. The last list is cached in this browser so the places still show
 * reviews when there is no signal, and the cache is never what gets published.
 */
const CACHE_KEY = 'pawtrack.places.v1'

export type VoteTally = { up: number; down: number; mine: 0 | 1 | -1 }

export type PlaceBoard = {
  reviews: Record<string, PlaceReview[]>
  votes: Record<string, VoteTally>
  /** The signed-in account, or null when this browser holds no cloud session. */
  userId: string | null
  /** True once a fetch has answered, so "no reviews yet" is not shown too early. */
  ready: boolean
}

const EMPTY: PlaceBoard = { reviews: {}, votes: {}, userId: null, ready: false }

function readCache(): PlaceBoard {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<PlaceBoard>
    return {
      reviews: parsed.reviews && typeof parsed.reviews === 'object' ? parsed.reviews : {},
      votes: parsed.votes && typeof parsed.votes === 'object' ? parsed.votes : {},
      userId: null,
      ready: false,
    }
  } catch {
    return EMPTY
  }
}

function writeCache(board: PlaceBoard): void {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ reviews: board.reviews, votes: board.votes }),
    )
  } catch {
    /* storage full or unavailable: the database copy is the real one */
  }
}

let board: PlaceBoard = readCache()
const listeners = new Set<() => void>()

function commit(next: PlaceBoard): void {
  board = next
  writeCache(next)
  listeners.forEach((listener) => listener())
}

export const getPlaceBoard = (): PlaceBoard => board

export function usePlaceBoard(): PlaceBoard {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getPlaceBoard,
    getPlaceBoard,
  )
}

export function ratingSummary(reviews: PlaceReview[]): { avg: number; count: number } {
  const count = reviews.length
  if (!count) return { avg: 0, count }
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  return { avg: total / count, count }
}

type ReviewRow = {
  id: string
  place_id: string
  user_id: string
  author: string
  rating: number
  body: string
  created_at: string
}

type VoteRow = { place_id: string; user_id: string; vote: number }

function tally(rows: VoteRow[], userId: string | null): Record<string, VoteTally> {
  const votes: Record<string, VoteTally> = {}
  for (const row of rows) {
    const entry = (votes[row.place_id] ??= { up: 0, down: 0, mine: 0 })
    if (row.vote === 1) entry.up += 1
    else entry.down += 1
    if (userId && row.user_id === userId) entry.mine = row.vote === 1 ? 1 : -1
  }
  return votes
}

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession()
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

/** The whole board in two queries; the tables are small and read-only here. */
export async function loadPlaceBoard(): Promise<void> {
  const userId = await currentUserId()
  const [reviews, votes] = await Promise.all([
    supabase
      .from('place_reviews')
      .select('id, place_id, user_id, author, rating, body, created_at')
      .order('created_at', { ascending: false })
      .limit(600),
    supabase.from('place_votes').select('place_id, user_id, vote'),
  ])
  // A failed fetch keeps the cached list rather than blanking the screen.
  if (reviews.error || votes.error) {
    commit({ ...board, userId, ready: true })
    return
  }

  const byPlace: Record<string, PlaceReview[]> = {}
  for (const row of (reviews.data ?? []) as ReviewRow[]) {
    const review: PlaceReview = {
      id: row.id,
      placeId: row.place_id,
      rating: row.rating,
      text: row.body,
      author: row.author,
      userId: row.user_id,
      t: row.created_at,
    }
    ;(byPlace[row.place_id] ??= []).push(review)
  }

  commit({
    reviews: byPlace,
    votes: tally((votes.data ?? []) as VoteRow[], userId),
    userId,
    ready: true,
  })
}

export type SaveOutcome = 'saved' | 'signed-out' | 'failed'

/** One review per account per place: saving again replaces the earlier one. */
export async function saveMyReview(input: {
  placeId: string
  rating: number
  text: string
  author: string
}): Promise<SaveOutcome> {
  const userId = await currentUserId()
  if (!userId) return 'signed-out'
  const { error } = await supabase.from('place_reviews').upsert(
    {
      place_id: input.placeId,
      user_id: userId,
      author: input.author,
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      body: input.text,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'place_id,user_id' },
  )
  if (error) return 'failed'
  await loadPlaceBoard()
  return 'saved'
}

export async function removeMyReview(placeId: string): Promise<SaveOutcome> {
  const userId = await currentUserId()
  if (!userId) return 'signed-out'
  const { error } = await supabase
    .from('place_reviews')
    .delete()
    .eq('place_id', placeId)
    .eq('user_id', userId)
  if (error) return 'failed'
  await loadPlaceBoard()
  return 'saved'
}

function bumped(entry: VoteTally | undefined, to: 0 | 1 | -1): VoteTally {
  const next: VoteTally = { up: entry?.up ?? 0, down: entry?.down ?? 0, mine: to }
  if (entry?.mine === 1) next.up -= 1
  if (entry?.mine === -1) next.down -= 1
  if (to === 1) next.up += 1
  if (to === -1) next.down += 1
  return next
}

/** Tapping the same button again takes the vote back. */
export async function setMyVote(placeId: string, vote: 1 | -1): Promise<SaveOutcome> {
  const userId = await currentUserId()
  if (!userId) return 'signed-out'
  const mine = board.votes[placeId]?.mine ?? 0
  const result =
    mine === vote
      ? await supabase
          .from('place_votes')
          .delete()
          .eq('place_id', placeId)
          .eq('user_id', userId)
      : await supabase
          .from('place_votes')
          .upsert({ place_id: placeId, user_id: userId, vote }, { onConflict: 'place_id,user_id' })
  if (result.error) return 'failed'
  // Show the tap at once, then take the database's count.
  commit({
    ...board,
    votes: { ...board.votes, [placeId]: bumped(board.votes[placeId], mine === vote ? 0 : vote) },
  })
  await loadPlaceBoard()
  return 'saved'
}
