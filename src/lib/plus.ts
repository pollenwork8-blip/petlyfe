import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

/**
 * PetLyfe Care on this account. The database holds the end date; this file
 * reads it and keeps one copy for every screen. Care covers every cloud
 * feature: cloud saving, cloud files, email reminders, Friends, sitter links and
 * notifications. Each account gets its first 3 months free once (source
 * 'trial'); after that Care is bought by the month. The server checks the plan
 * again before it accepts anything in the cloud, so this copy decides what the
 * screens show and when a save or upload goes to the cloud.
 */
export type Plan = { active: boolean; until: string | null; source: string }

/** The plan, whether the first read has finished, and whether the free trial can start. */
export type PlanState = Plan & { ready: boolean; trialAvailable: boolean }

/** Whether one month can be bought now, and for how much. */
export type PlusInfo = { ready: boolean; price: number | null; test: boolean }

/** The answer from the free 3-month trial request. */
export type CareTrialResult = 'started' | 'used' | 'failed'

const CACHE_KEY = 'petlyfe.plus.'

let state: PlanState = {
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

function set(next: PlanState): void {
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

/** Read the plan again. Calls made together share one read. */
export function refreshPlan(): Promise<void> {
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
        .from('plus_subs')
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
      // No row yet means the free first 3 months can still be started.
      set({ ready: true, active: isOn(until), until, source, trialAvailable: !row })
    } catch {
      set({ ...state, ready: true })
    } finally {
      loading = null
    }
  })()
  return loading
}

/** The plan for the screens. Every screen that asks shares one read. */
export function usePlan(): PlanState {
  const plan = useSyncExternalStore(subscribe, () => state, () => state)
  useEffect(() => {
    void refreshPlan()
  }, [])
  return plan
}

/**
 * Whether PetLyfe Care is on for this account. Reads the plan again first, so
 * a save or upload never goes to the cloud on a guess.
 */
export async function careActive(): Promise<boolean> {
  await refreshPlan()
  return state.active
}

/**
 * Start the free first 3 months of PetLyfe Care. The database allows it once
 * per account and only when the account never had a Care month. On success the
 * plan is read again so every screen shows Care as on.
 */
export async function startCareTrial(): Promise<CareTrialResult> {
  try {
    const { data, error } = await supabase.rpc('start_care_trial')
    const answer = typeof data === 'string' ? data : ''
    if (error || (answer !== 'started' && answer !== 'used')) return 'failed'
    await refreshPlan()
    return answer
  } catch {
    return 'failed'
  }
}

/** Whether a month can be bought now, and the price the server set. */
export async function plusInfo(): Promise<PlusInfo | null> {
  try {
    const response = await fetch('/api/plus')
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

export type StartResult =
  | { state: 'started'; url: string }
  | { state: 'closed' }
  | { state: 'signed-out' }
  | { state: 'failed'; status?: number; detail?: string }

/** Start one month. The browser opens the Ozow link the server returns. */
export async function startPlan(): Promise<StartResult> {
  const post = (token: string) =>
    fetch('/api/plus', {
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
