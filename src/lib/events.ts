import { useSyncExternalStore } from 'react'

/** Events are published by the admin, not added by pet owners. */
export const EVENTS_KEY = 'petlyfe.events.v1'

export type PetEvent = {
  id: string
  title: string
  /** ISO date, YYYY-MM-DD. */
  date: string
  place: string
}

function read(): PetEvent[] {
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

function write(next: PetEvent[]): void {
  try {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(next))
  } catch {
    /* storage full or unavailable: keep the in-memory copy for this session */
  }
}

let state: PetEvent[] = read()
const listeners = new Set<() => void>()

function commit(next: PetEvent[]): void {
  state = next
  write(next)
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

export function addEvent(input: { title: string; date: string; place: string }): void {
  const title = input.title.trim()
  const date = input.date.trim()
  if (!title || !date) return
  commit([
    ...state,
    {
      id: 'event-' + Date.now(),
      title,
      date,
      place: input.place.trim(),
    },
  ])
}

export function removeEvent(id: string): void {
  commit(state.filter((event) => event.id !== id))
}

/** Events from today on, soonest first. */
export function upcomingEvents(list: PetEvent[], today: string): PetEvent[] {
  return list.filter((event) => event.date >= today).sort((a, b) => a.date.localeCompare(b.date))
}

// Another tab editing the same device copy should show up here too.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== EVENTS_KEY) return
    state = read()
    listeners.forEach((listener) => listener())
  })
}
