import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'

/**
 * Events are published by the admin, not added by pet owners. They live in the
 * PetLyfe database, so an event published once shows on every phone. Anyone may
 * read the list; only an account in public.event_admins may change it.
 *
 * The last copy is cached in this browser so the list still shows with no
 * signal. The cache is never what gets published.
 */
export const EVENTS_KEY = 'petlyfe.events.v2'

export type PetEvent = {
  id: string
  title: string
  /** ISO date, YYYY-MM-DD. */
  date: string
  place: string
}

type EventRow = {
  id: string
  title: string
  event_date: string
  place: string
}

export type EventWrite = { ok: true } | { ok: false; error: string }

function readCache(): PetEvent[] {
  try {
    const raw = localStorage.getItem(EVENTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is PetEvent => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: String(item.id ?? ''),
        title: String(item.title ?? ''),
        date: String(item.date ?? ''),
        place: String(item.place ?? ''),
      }))
      .filter((item) => item.id && item.title && item.date)
  } catch {
    return []
  }
}

function writeCache(next: PetEvent[]): void {
  try {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(next))
  } catch {
    /* storage full or unavailable: the database copy is the real one */
  }
}

let state: PetEvent[] = readCache()
const listeners = new Set<() => void>()

function commit(next: PetEvent[]): void {
  state = next
  writeCache(next)
  listeners.forEach((listener) => listener())
}

export function subscribeEvents(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getEvents = (): PetEvent[] => state

export function useEvents(): PetEvent[] {
  return useSyncExternalStore(subscribeEvents, getEvents, getEvents)
}

let loading = false

/** Reads every event from the database and swaps the cache for it. */
export async function loadEvents(): Promise<void> {
  if (loading) return
  loading = true
  try {
    const { data, error } = await supabase.from('events').select('*')
    if (error || !data) return
    commit(
      (data as EventRow[]).map((row) => ({
        id: row.id,
        title: row.title,
        date: row.event_date,
        place: row.place,
      })),
    )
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
    void loadEvents()
  }, 350)
}

let listening = false

/** A change on another device arrives here instead of waiting for a reload. */
function listen(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  supabase
    .channel('events')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => scheduleReload())
    .subscribe()
  window.addEventListener('online', () => void loadEvents())
}

if (typeof window !== 'undefined') {
  void loadEvents()
  listen()
}

const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

/** Says why the database refused a write, in words an admin can act on. */
function reason(message: string): string {
  if (/row-level security|permission denied|violates row-level/i.test(message)) {
    return 'Only the PetLyfe admin account can publish events. Sign in on the app with that account, then try again.'
  }
  if (/duplicate key/i.test(message)) return 'That event is already published.'
  return 'The event did not save. Check your connection and try again.'
}

export async function addEvent(input: {
  title: string
  date: string
  place: string
}): Promise<EventWrite> {
  const title = input.title.trim()
  const date = input.date.trim()
  if (!title || !date) return { ok: false, error: 'Add a title and a date.' }
  const event: PetEvent = { id: 'event-' + uid(), title, date, place: input.place.trim() }
  // Shows at once, then the reload below replaces it with the database copy.
  commit([...state, event])
  try {
    const { error } = await supabase.from('events').insert({
      id: event.id,
      title: event.title,
      event_date: event.date,
      place: event.place,
    })
    if (error) {
      commit(state.filter((item) => item.id !== event.id))
      return { ok: false, error: reason(error.message) }
    }
    void loadEvents()
    return { ok: true }
  } catch {
    commit(state.filter((item) => item.id !== event.id))
    return { ok: false, error: 'The event did not save. Check your connection and try again.' }
  }
}

export async function removeEvent(id: string): Promise<EventWrite> {
  const before = state
  commit(state.filter((event) => event.id !== id))
  try {
    const { error } = await supabase.from('events').delete().eq('id', id)
    if (error) {
      commit(before)
      return { ok: false, error: reason(error.message) }
    }
    void loadEvents()
    return { ok: true }
  } catch {
    commit(before)
    return { ok: false, error: 'The event did not come off the list. Check your connection and try again.' }
  }
}

/** Events from today on, soonest first. */
export function upcomingEvents(list: PetEvent[], today: string): PetEvent[] {
  return list.filter((event) => event.date >= today).sort((a, b) => a.date.localeCompare(b.date))
}
