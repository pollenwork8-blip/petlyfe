import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

/**
 * The Market business listing role is open. Sign-up, the listing form and the
 * listing charge are on; Ozow runs with live keys.
 */
export const LISTINGS_OPEN = true

/**
 * A Market business listing on this account: the free first 3 months, or a paid
 * month. This is its own charge, not PetLyfe Care. The database holds the end
 * date; this file reads it and keeps one copy for the Market screen.
 */
export type ListingMonth = {
  active: boolean
  until: string | null
  /** 'trial' for the free first 3 months, 'ozow' for a paid month, 'manual'. */
  source: string
  /** True when this account never had a listing month and can start the 3 free months. */
  trialAvailable: boolean
}

/** The month, and whether the first read has finished. */
export type ListingState = ListingMonth & { ready: boolean }

/** Whether one month can be bought now, and for how much. */
export type ListingInfo = { ready: boolean; price: number | null; test: boolean }

const CACHE_KEY = 'petlyfe.listing.'

let state: ListingState = {
  ready: false,
  active: false,
  until: null,
  source: '',
  trialAvailable: false,
}
const listeners = new Set<() => void>()
let loading: Promise<void> | null = null

const isOn = (until: string | null): boolean =>
  Boolean(until) && new Date(until as string).getTime() > Date.now()

function set(next: ListingState): void {
  state = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The last known end date for this account, so a weak signal still shows it. */
function cached(user: string): string | null {
  try {
    const value = localStorage.getItem(CACHE_KEY + user)
    return value ? value : null
  } catch {
    return null
  }
}

function keep(user: string, until: string | null): void {
  try {
    if (until) localStorage.setItem(CACHE_KEY + user, until)
    else localStorage.removeItem(CACHE_KEY + user)
  } catch {
    /* storage unavailable: the network copy still works */
  }
}

/** Read the listing month again. Calls made together share one read. */
export function refreshListing(): Promise<void> {
  if (loading) return loading
  loading = (async () => {
    try {
      const { data } = await supabase.auth.getSession()
      const id = data.session?.user.id
      if (!id) {
        set({ ready: true, active: false, until: null, source: '', trialAvailable: false })
        return
      }
      const { data: row, error } = await supabase
        .from('listing_subs')
        .select('until, source')
        .eq('user_id', id)
        .maybeSingle()
      if (error) {
        const until = cached(id)
        set({ ready: true, active: isOn(until), until, source: '', trialAvailable: false })
        return
      }
      const until = typeof row?.until === 'string' ? row.until : null
      const source = typeof row?.source === 'string' ? row.source : ''
      keep(id, until)
      // No listing row yet: the account can start its first 3 months free.
      set({ ready: true, active: isOn(until), until, source, trialAvailable: !row })
    } catch {
      set({ ...state, ready: true })
    } finally {
      loading = null
    }
  })()
  return loading
}

/** The listing month for the screen. */
export function useListing(): ListingState {
  const month = useSyncExternalStore(subscribe, () => state, () => state)
  useEffect(() => {
    void refreshListing()
  }, [])
  return month
}

/** Whether a month can be bought now, and the price the server set. */
export async function listingInfo(): Promise<ListingInfo | null> {
  try {
    const response = await fetch('/api/listing')
    if (!response.ok) return null
    const body = await response.json().catch(() => null)
    return {
      ready: body?.ready === true,
      price: typeof body?.price === 'number' ? body.price : null,
      test: body?.test === true,
    }
  } catch {
    return null
  }
}

export type TrialResult = 'started' | 'used' | 'failed'

/**
 * Start the free first 3 months of a Market listing. The database decides: one
 * trial per account, and only before the account ever had a listing month. On
 * success the listing state is read again, so the listing form opens at once.
 */
export async function startListingTrial(): Promise<TrialResult> {
  try {
    const { data, error } = await supabase.rpc('start_listing_trial')
    if (error) return 'failed'
    const answer = String(data ?? '')
    if (answer === 'started') {
      await refreshListing()
      return 'started'
    }
    if (answer === 'used') {
      await refreshListing()
      return 'used'
    }
    return 'failed'
  } catch {
    return 'failed'
  }
}

export type StartResult =
  | { state: 'started'; url: string }
  | { state: 'closed' }
  | { state: 'signed-out' }
  | { state: 'failed'; status?: number; detail?: string }

/** Start one listing month. The browser opens the Ozow link the server returns. */
export async function startListing(): Promise<StartResult> {
  const post = (token: string) =>
    fetch('/api/listing', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
    })

  try {
    const { data } = await supabase.auth.getSession()
    let token = data.session?.access_token
    if (!token) return { state: 'signed-out' }

    let response = await post(token)
    // An old session can be refused. Take a fresh token once, then retry.
    if (response.status === 401) {
      const again = await supabase.auth.refreshSession()
      token = again.data.session?.access_token
      if (token) response = await post(token)
    }

    if (response.status === 503) return { state: 'closed' }
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      const detail = [body?.error, body?.detail]
        .filter((part: unknown): part is string => typeof part === 'string' && part.length > 0)
        .join(': ')
      return { state: 'failed', status: response.status, detail: detail || undefined }
    }
    const body = await response.json().catch(() => null)
    return typeof body?.url === 'string' && body.url
      ? { state: 'started', url: body.url }
      : { state: 'failed', status: response.status }
  } catch {
    return { state: 'failed' }
  }
}
