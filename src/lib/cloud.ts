import { supabase } from './supabase'
import type { StoredUserData } from './storage'
import { normalizeUsername, USERNAME_PATTERN } from './username'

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

/**
 * Remove every file this account has uploaded, in both the public media bucket
 * and the private document bucket. Files sit in a folder named by account id.
 * A failed cleanup does not undo the row cleanup the server already made.
 */
async function clearCloudFiles(): Promise<void> {
  try {
    const id = await ownerId()
    if (!id) return
    for (const bucket of ['pet-media', 'pet-docs']) {
      for (let round = 0; round < 50; round++) {
        const { data, error } = await supabase.storage.from(bucket).list(id, { limit: 100 })
        if (error || !Array.isArray(data) || data.length === 0) break
        const paths = data
          .map((item) => item?.name)
          .filter((name): name is string => typeof name === 'string' && name.length > 0 && !name.endsWith('/'))
          .map((name) => id + '/' + name)
        if (paths.length === 0) break
        const { error: removeError } = await supabase.storage.from(bucket).remove(paths)
        if (removeError) break
        if (data.length < 100) break
      }
    }
  } catch {
    /* keep the account clear even when a file store call fails */
  }
}

/**
 * Replace the account's cloud copy with a blank one, stamped with the server's
 * time so every device adopts it on the next load. The server also removes the
 * account's other online rows, and the uploaded files go with them. Returns the
 * new stamp, or null when the write did not go through.
 */
export async function resetCloudData(
  email: string,
  data: StoredUserData,
): Promise<string | null> {
  try {
    const id = await ownerId()
    if (!id) return null
    const { data: rows, error } = await supabase.rpc('reset_app_state', {
      p_email: email,
      p_data: data,
    })
    if (error) return null
    const row = (Array.isArray(rows) ? rows[0] : rows) as
      | { saved_at?: string; applied?: boolean }
      | null
    if (!(row?.applied && typeof row.saved_at === 'string')) return null
    await clearCloudFiles()
    return row.saved_at
  } catch {
    return null
  }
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

/** What the database said when this account offered a new handle. */
export type ChangeHandleResult = 'changed' | 'taken' | 'invalid' | 'missing' | 'signed-out'

/**
 * Change this account's handle. The account decides, so the new handle cannot
 * belong to anyone else, and the old username becomes free for others.
 */
export async function changeHandle(
  username: string,
): Promise<ChangeHandleResult | 'failed'> {
  try {
    const { data, error } = await supabase.rpc('change_handle', { p_username: username })
    if (error) return 'failed'
    return data as ChangeHandleResult
  } catch {
    return 'failed'
  }
}

/**
 * The handle this account already owns, read from the account. A handle stays
 * on the account after it is claimed, so a new device without Care can get it
 * back here. Returns null when no handle is set or the read fails.
 */
export async function fetchHandle(): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('my_handle')
    if (error || typeof data !== 'string') return null
    const username = normalizeUsername(data)
    return USERNAME_PATTERN.test(username) ? username : null
  } catch {
    return null
  }
}

let queued: { email: string; data: StoredUserData; savedAt: string } | null = null
let timer: number | undefined
let report: ((result: PushResult) => void) | null = null
// Bumped when a waiting save is dropped, so its late answer cannot be reported.
let generation = 0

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
  const sent = generation
  timer = window.setTimeout(() => {
    timer = undefined
    const job = queued
    const notify = report
    queued = null
    report = null
    if (!job) return
    void pushData(job.email, job.data, job.savedAt).then((result) => {
      if (sent !== generation) return
      notify?.(result)
    })
  }, 800)
}

/** Drop a save still waiting to go up, so it cannot land after a reset. */
export function cancelQueuedPush(): void {
  generation += 1
  queued = null
  report = null
  if (timer) {
    window.clearTimeout(timer)
    timer = undefined
  }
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
