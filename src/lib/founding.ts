import { useSyncExternalStore } from 'react'
import { refreshCommunity, rememberProfile } from './community'
import { ymd } from './format'
import { supabase } from './supabase'

/** This account's Founding member status. `no` is the member number, 1..30. */
export type FoundingState = { ready: boolean; no: number | null }

/** What one app open tells the app: the member number and whether to celebrate now. */
export type FoundingOpen = { no: number | null; celebrate: boolean }

/** The sheet was closed on this device for this account, so it never nags again. */
const SEEN_PREFIX = 'petlyfe.founding.seen.'

let state: FoundingState = { ready: false, no: null }
let lastUid: string | null = null
const listeners = new Set<() => void>()

function commit(next: FoundingState): void {
  if (state.ready === next.ready && state.no === next.no) return
  state = next
  listeners.forEach((listener) => listener())
}

export function subscribeFounding(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getFounding = (): FoundingState => state

export function useFounding(): FoundingState {
  return useSyncExternalStore(subscribeFounding, getFounding, getFounding)
}

/** First word of a name, on one line, at most 24 characters. */
export function firstNameOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)[0]
      ?.slice(0, 24) ?? ''
  )
}

function seenLocally(uid: string): boolean {
  try {
    return localStorage.getItem(SEEN_PREFIX + uid) === '1'
  } catch {
    return false
  }
}

async function currentUid(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession()
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

/**
 * Count today's app open and keep the first name on posts in step with the
 * owner name. Returns null when signed out or when the call cannot be made
 * (offline, or the founding SQL has not been run yet); the app then simply
 * shows no badge. `celebrate` is true only from the second counted day and
 * only until the sheet is closed on this device.
 */
export async function syncFounding(ownerName: string): Promise<FoundingOpen | null> {
  const uid = await currentUid()
  if (!uid) {
    lastUid = null
    commit({ ready: true, no: null })
    return null
  }
  if (uid !== lastUid) {
    lastUid = uid
    commit({ ready: false, no: null })
  }
  const name = firstNameOf(ownerName)
  try {
    const { data, error } = await supabase.rpc('member_open', {
      p_day: ymd(new Date()),
      p_name: name,
    })
    if (error || !data || typeof data !== 'object') return null
    const row = data as { founding_no?: unknown; celebrate?: unknown }
    const no = typeof row.founding_no === 'number' ? row.founding_no : null
    commit({ ready: true, no })
    // The name on posts follows the owner name; after a change, read the feed
    // again once the new name is saved, so old posts show it too.
    if (name && rememberProfile(name, no)) refreshCommunity()
    return { no, celebrate: row.celebrate === true && !seenLocally(uid) }
  } catch {
    return null
  }
}

/**
 * Ask the server to send the Founding member mail. Runs in the background the
 * first time the sheet shows: the session token proves whose address it is,
 * and the server claims the one send, so a second call cannot mail twice.
 */
export async function requestFoundingMail(): Promise<void> {
  const uid = await currentUid()
  if (!uid) return
  try {
    const { data } = await supabase.auth.getSession()
    const access = data.session?.access_token ?? ''
    if (!access) return
    await fetch('/api/founding', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + access },
      keepalive: true,
    })
  } catch {
    /* offline: the sheet still shows, and the next call can still send it */
  }
}

/**
 * Close the founding sheet: mark it seen on this device at once, then tell the
 * server so it never shows on another phone. If the signal is down, the local
 * mark still keeps the sheet closed on this device.
 */
export async function markFoundingSeen(): Promise<void> {
  const uid = await currentUid()
  if (uid) {
    try {
      localStorage.setItem(SEEN_PREFIX + uid, '1')
    } catch {
      /* storage unavailable: the server mark still applies */
    }
  }
  try {
    await supabase.rpc('mark_founding_seen')
  } catch {
    /* offline: the local mark keeps the sheet closed here */
  }
}
