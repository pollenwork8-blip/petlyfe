import { supabase } from './supabase'

/**
 * The tracker can be bought through Ozow when the server has its keys. The
 * price comes from the server, never from the browser, and the payment opens
 * on Ozow's own page. The shop waits for the customer to come back, then checks
 * the payment row for the account.
 */
export type TrackerInfo = { ready: boolean; price: number | null; test: boolean }

/** Whether the tracker can be bought now, and the price the server set. */
export async function trackerInfo(): Promise<TrackerInfo | null> {
  try {
    const response = await fetch('/api/ozow')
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
  | { state: 'started'; url: string; reference: string }
  | { state: 'closed' }
  | { state: 'signed-out' }
  | { state: 'failed'; status?: number; detail?: string }

/** Start one tracker payment in the picked colour. The browser opens the Ozow link. */
export async function startTracker(colour: string): Promise<StartResult> {
  const post = (token: string) =>
    fetch('/api/ozow', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ colour }),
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
      ? { state: 'started', url: body.url, reference: String(body.reference ?? '') }
      : { state: 'failed', status: response.status }
  } catch {
    return { state: 'failed' }
  }
}
