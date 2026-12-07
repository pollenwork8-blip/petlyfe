import { supabase } from './supabase'
import type { StoredUserData } from './storage'

const STATE_TABLE = 'app_state'
const WAITLIST_TABLE = 'waitlist'

/** One account's record and the moment it was saved, as the database holds it. */
export type CloudCopy = { data: StoredUserData; savedAt: string }

export type PushResult = 'saved' | 'stale' | 'failed'

/** The signed-in account, resolved once per session and dropped on sign-out. */
let owner: string | null = null

async function ownerId(): Promise<string | null> {
  if (owner) return owner
  const { data } = await supabase.auth.getSession()
  owner = data.session?.user.id ?? null
  return owner
}

/** Call after signing in or out, so the next request looks up the new account. */
export function forgetOwner(): void {
  owner = null
}

/**
 * The account's saved record, or null when the cloud has nothing for it yet.
 * Row-level security answers only for the signed-in account, so no email is
 * needed to keep one person's data away from another's.
 */
export async function pullData(): Promise<CloudCopy | null> {
  const id = await ownerId()
  if (!id) return null
  const { data, error } = await supabase
    .from(STATE_TABLE)
    .select('data, saved_at')
    .eq('user_id', id)
    .maybeSingle()
  if (error || !data) return null
  return { data: (data.data ?? {}) as StoredUserData, savedAt: data.saved_at as string }
}

/**
 * Write only when this copy is newer than the one already stored. The compare
 * and the write happen in one statement inside the database, so two devices
 * saving at the same moment cannot leave an older record on top of a newer one.
 * A copy that loses the comparison is reported as stale, not saved.
 */
export async function pushData(
  email: string,
  data: StoredUserData,
  savedAt: string,
): Promise<PushResult> {
  const id = await ownerId()
  if (!id) return 'failed'
  const { data: rows, error } = await supabase.rpc('save_app_state', {
    p_email: email,
    p_data: data,
    p_saved_at: savedAt,
  })
  if (error) return 'failed'
  const row = (Array.isArray(rows) ? rows[0] : rows) as { applied?: boolean } | null
  return row?.applied ? 'saved' : 'stale'
}

/** What the database said when a handle was offered for this account. */
export type HandleResult = 'claimed' | 'taken' | 'locked' | 'invalid' | 'signed-out'

/**
 * Claim a Pet Friends handle at the account, not in this browser. The unique
 * key in the database is what makes it unavailable to every other device.
 */
export async function claimHandle(username: string): Promise<HandleResult | 'failed'> {
  try {
    const { data, error } = await supabase.rpc('claim_handle', { p_username: username })
    if (error) return 'failed'
    return data as HandleResult
  } catch {
    return 'failed'
  }
}

let queued: { email: string; data: StoredUserData; savedAt: string } | null = null
let timer: number | undefined
let report: ((result: PushResult) => void) | null = null

/**
 * Screens save on every keystroke in some forms, so writes are coalesced: only
 * the newest copy goes up, and never more than once a second.
 */
export function queuePush(
  email: string,
  data: StoredUserData,
  savedAt: string,
  onResult?: (result: PushResult) => void,
): void {
  queued = { email, data, savedAt }
  report = onResult ?? null
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    timer = undefined
    const job = queued
    const notify = report
    queued = null
    report = null
    if (!job) return
    void pushData(job.email, job.data, job.savedAt).then((result) => notify?.(result))
  }, 800)
}

/** Send the last queued copy now, e.g. when the tab is being closed. */
export async function flushPush(): Promise<void> {
  if (!queued) return
  const job = queued
  queued = null
  report = null
  if (timer) {
    window.clearTimeout(timer)
    timer = undefined
  }
  await pushData(job.email, job.data, job.savedAt)
}

/**
 * A launch reminder. Anyone may add one — the table accepts inserts from the
 * public key — but no policy lets a visitor read the list back.
 */
export async function joinCloudWaitlist(email: string, colour: string): Promise<void> {
  try {
    // A plain insert: a repeat sign-up trips the unique email constraint, which
    // is the harmless answer — the address is already on the list.
    await supabase.from(WAITLIST_TABLE).insert({ email, colour })
  } catch {
    /* offline or already listed: the local confirmation still shows */
  }
}
