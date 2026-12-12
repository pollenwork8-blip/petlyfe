import { joinCloudWaitlist } from './cloud'
import { DEFAULT_COLOUR, TRACKER } from './shop'

/**
 * Someone who wants the launch reminder but is not ready to reserve: the
 * fallback offered at checkout, not a second way to place an order.
 */
export type WaitlistEntry = { email: string; colour: string }

export const WAITLIST_KEY = 'pawtrack.waitlist'

/** Entries were bare email strings before people could pick a colour. */
export function readWaitlist(): WaitlistEntry[] {
  try {
    const raw = localStorage.getItem(WAITLIST_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item): WaitlistEntry[] => {
      if (typeof item === 'string') return [{ email: item, colour: DEFAULT_COLOUR }]
      if (!item || typeof item !== 'object') return []
      const { email, colour } = item as { email?: unknown; colour?: unknown }
      if (typeof email !== 'string' || !email) return []
      const named = TRACKER.colours.some((option) => option.name === colour)
        ? (colour as string)
        : DEFAULT_COLOUR
      return [{ email, colour: named }]
    })
  } catch {
    return []
  }
}

export function saveWaitlist(entries: WaitlistEntry[]) {
  try {
    localStorage.setItem(WAITLIST_KEY, JSON.stringify(entries))
  } catch {
    /* storage unavailable: the confirmation still shows for this session */
  }
}

/** A sign-up from the launch page. The admin reads these behind the admin key. */
export type LaunchSignup = { id: string; email: string; phone: string; created: string }

/** Null means the request was refused: the key is wrong, or the app is offline. */
export async function loadLaunchSignups(adminKey: string): Promise<LaunchSignup[] | null> {
  try {
    const response = await fetch('/api/enquiries?route=waitlist', {
      headers: { 'x-admin-key': adminKey },
      cache: 'no-store',
    })
    if (!response.ok) return null
    const rows = (await response.json()) as {
      id: string
      email: string
      phone: string
      created_at: string
    }[]
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      phone: row.phone,
      created: row.created_at,
    }))
  } catch {
    return null
  }
}

/** One entry per email: joining again moves that entry to the chosen colour. */
export function joinWaitlist(email: string, colour: string): WaitlistEntry {
  const entry = { email: email.trim().toLowerCase(), colour }
  const list = readWaitlist().filter((item) => item.email !== entry.email)
  saveWaitlist([...list, entry])
  void joinCloudWaitlist(entry.email, entry.colour)
  return entry
}
