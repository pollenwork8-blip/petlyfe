/**
 * Starts an Ozow payment for the tracker.
 *
 * The amount comes from the server, never from the browser, so a page cannot
 * ask for a one-rand payment. Ozow's One API creates the payment and returns a
 * hosted checkout link. The row is written here first, and the notification
 * URL confirms it later.
 *
 * Environment:
 *   OZOW_SITE_CODE      site code from dash.ozow.com
 *   OZOW_CLIENT_ID      One API client id
 *   OZOW_CLIENT_SECRET  One API client secret, kept on the server only
 *   OZOW_PRIVATE_KEY    private key, used to check notifications
 *   OZOW_PRICE_ZAR      the tracker price in rand, e.g. 899
 *   OZOW_ENV            "staging" or "production" (default production)
 *   APP_URL             https://www.petlyfe.co.za, for the return and notify URLs
 *   SUPABASE_URL        project URL
 *   SUPABASE_SERVICE_ROLE_KEY  service key, kept on the server only
 */

const PRODUCTION = {
  token: 'https://one.ozow.com/v1/token',
  api: 'https://one.ozow.com/v1',
}
const STAGING = {
  token: 'https://stagingone.ozow.com/v1/token',
  api: 'https://stagingone.ozow.com/v1',
}

const NEEDED = [
  'OZOW_SITE_CODE',
  'OZOW_CLIENT_ID',
  'OZOW_CLIENT_SECRET',
  'OZOW_PRIVATE_KEY',
  'OZOW_PRICE_ZAR',
  'APP_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
]

function env() {
  const test = (process.env.OZOW_ENV ?? '').toLowerCase() === 'staging'
  const price = Number(process.env.OZOW_PRICE_ZAR ?? '')
  return {
    site: process.env.OZOW_SITE_CODE ?? '',
    id: process.env.OZOW_CLIENT_ID ?? '',
    secret: process.env.OZOW_CLIENT_SECRET ?? '',
    price: Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : 0,
    app: (process.env.APP_URL ?? '').replace(/\/+$/, ''),
    base: test ? STAGING : PRODUCTION,
    test,
    url: process.env.SUPABASE_URL ?? '',
    service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  }
}

/** The names of the settings that are still empty. Values never leave here. */
function missingSettings(): string[] {
  const e = env()
  const missing: string[] = []
  const values: Record<string, string> = {
    OZOW_SITE_CODE: e.site,
    OZOW_CLIENT_ID: e.id,
    OZOW_CLIENT_SECRET: e.secret,
    OZOW_PRIVATE_KEY: process.env.OZOW_PRIVATE_KEY ?? '',
    APP_URL: e.app,
    SUPABASE_URL: e.url,
    SUPABASE_SERVICE_ROLE_KEY: e.service,
  }
  for (const name of NEEDED) {
    if (name === 'OZOW_PRICE_ZAR') continue
    if (!values[name]) missing.push(name)
  }
  if (!e.price) missing.push('OZOW_PRICE_ZAR')
  return missing
}

/**
 * The signed-in account behind a request. The app sends its Supabase access
 * token, and the token is checked with Supabase before anything is written, so
 * a payment always belongs to the person who started it.
 */
async function signedInUser(e: ReturnType<typeof env>, token: string): Promise<string> {
  if (!token) return ''
  try {
    const response = await fetch(`${e.url}/auth/v1/user`, {
      headers: { apikey: e.service, Authorization: 'Bearer ' + token },
    })
    if (!response.ok) return ''
    const body = (await response.json()) as { id?: string }
    return body.id ?? ''
  } catch {
    return ''
  }
}

/** A reference the customer, the bank and Ozow all see. Letters and numbers only. */
function newReference(): string {
  return (
    'PL' +
    Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).slice(2, 6).toUpperCase()
  )
}

// One token lasts four hours; the safety margin stops a call at the edge.
let cached: { token: string; until: number } | null = null

/** A short, safe reason from an Ozow answer: no keys and no long body. */
function why(e: ReturnType<typeof env>, raw: string): string {
  let body: { code?: string; title?: string; detail?: string; error?: string; error_description?: string } = {}
  try {
    body = JSON.parse(raw)
  } catch {
    body = {}
  }
  const plain = [body.code ?? body.error ?? '', body.title ?? body.error_description ?? '', body.detail ?? '']
    .map((part) => String(part).trim())
    .filter(Boolean)
    .join(' — ')
  let text = (plain || raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 180)
  if (e.id.length >= 4) text = text.split(e.id).join('***')
  if (e.secret.length >= 4) text = text.split(e.secret).join('***')
  return text
}

async function accessToken(e: ReturnType<typeof env>): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token
  const response = await fetch(e.base.token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': 'PetLyfe/1.0',
    },
    body: new URLSearchParams({
      client_id: e.id,
      client_secret: e.secret,
      scope: 'payments',
      grant_type: 'client_credentials',
    }),
  })
  const raw = await response.text().catch(() => '')
  let body: { access_token?: string; expires_in?: string | number } = {}
  try {
    body = JSON.parse(raw)
  } catch {
    body = {}
  }
  if (!response.ok || !body.access_token) {
    const more = why(e, raw)
    throw new Error('ozow token refused: HTTP ' + response.status + (more ? ' ' + more : ''))
  }
  const seconds = Number(body.expires_in ?? 14400)
  const life = Number.isFinite(seconds) ? Math.max(60, seconds - 300) : 13800
  cached = { token: body.access_token, until: Date.now() + life * 1000 }
  return body.access_token
}

/** The database copy of one payment. */
async function write(
  e: ReturnType<typeof env>,
  row: Record<string, unknown>,
  method: 'POST' | 'PATCH',
  filter = '',
): Promise<boolean> {
  try {
    const response = await fetch(`${e.url}/rest/v1/ozow_payments${filter}`, {
      method,
      headers: {
        apikey: e.service,
        Authorization: 'Bearer ' + e.service,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    })
    if (!response.ok) {
      console.error('ozow_payments write failed', method, response.status, (await response.text()).slice(0, 200))
    }
    return response.ok
  } catch {
    return false
  }
}

/**
 * Setup check only: does the stored client get a token from this Ozow
 * environment? It reports the status and Ozow's reason, never the keys.
 */
async function probeToken(
  e: ReturnType<typeof env>,
  base: { token: string; api: string },
): Promise<{ status: number; ok: boolean; reason: string }> {
  try {
    const response = await fetch(base.token, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': 'PetLyfe/1.0',
      },
      body: new URLSearchParams({
        client_id: e.id,
        client_secret: e.secret,
        scope: 'payments',
        grant_type: 'client_credentials',
      }),
    })
    const raw = await response.text().catch(() => '')
    let body: { access_token?: string } = {}
    try {
      body = JSON.parse(raw)
    } catch {
      body = {}
    }
    const ok = response.ok && Boolean(body.access_token)
    return { status: response.status, ok, reason: ok ? '' : why(e, raw) }
  } catch (error) {
    return {
      status: 0,
      ok: false,
      reason: error instanceof Error ? error.message : 'could not reach Ozow',
    }
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const e = env()

  // The app asks this before it shows a pay button, so a shop without keys
  // stays a waitlist instead of failing at the last tap.
  if (req.method === 'GET') {
    const missing = missingSettings()
    const out: Record<string, unknown> = {
      ready: missing.length === 0,
      missing,
      price: e.price || null,
      test: e.test,
    }
    // Setup check: /api/ozow?probe=live or ?probe=staging says whether the
    // stored client works there. It never returns the keys.
    const probe = String(req.query?.probe ?? '')
    if ((probe === 'live' || probe === 'staging') && e.id && e.secret) {
      out.probe = {
        where: probe,
        ...(await probeToken(e, probe === 'live' ? PRODUCTION : STAGING)),
      }
    }
    res.status(200).json(out)
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const missing = missingSettings()
  if (missing.length) {
    res.status(503).json({ error: 'payments are not set up yet', missing })
    return
  }

  const token = String(req.headers?.authorization ?? '').replace(/^Bearer\s+/i, '')
  const userId = await signedInUser(e, token)
  if (!userId) {
    res.status(401).json({ error: 'sign in first' })
    return
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}
  const colour = typeof body.colour === 'string' ? body.colour.trim().slice(0, 40) : ''
  const reference = newReference()
  const amount = e.price

  // Write the row before the payment exists, so a lost response still leaves a
  // record of what was asked for.
  const started = await write(e, {
    reference,
    amount,
    detail: colour,
    status: 'New',
    user_id: userId,
  }, 'POST')
  if (!started) {
    res.status(502).json({ error: 'could not record the payment' })
    return
  }

  let redirectUrl = ''
  let refused = ''
  try {
    const token = await accessToken(e)
    const response = await fetch(`${e.base.api}/payments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        siteCode: e.site,
        amount: { currency: 'ZAR', value: amount },
        merchantReference: reference,
        beneficiaryReference: 'PETLYFE',
        expireAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        returnUrl: `${e.app}/app?tab=shop&ozow=${reference}`,
        notifyUrl: `${e.app}/api/ozow-notify`,
      }),
    })
    const raw = await response.text().catch(() => '')
    let answer: { redirectUrl?: string } = {}
    try {
      answer = JSON.parse(raw)
    } catch {
      answer = {}
    }
    if (response.ok && answer.redirectUrl) {
      redirectUrl = answer.redirectUrl
    } else {
      const more = why(e, raw)
      refused = 'HTTP ' + response.status + (more ? ': ' + more : '')
    }
  } catch (error) {
    refused = error instanceof Error ? error.message : 'could not reach Ozow'
  }

  if (!redirectUrl) {
    console.error('ozow payment refused', reference, refused.slice(0, 240))
    await write(
      e,
      { status: 'Error', status_message: refused.slice(0, 500), updated_at: new Date().toISOString() },
      'PATCH',
      `?reference=eq.${encodeURIComponent(reference)}`,
    )
    res.status(502).json({ error: 'Ozow did not start the payment', detail: refused.slice(0, 240) })
    return
  }

  res.status(200).json({ url: redirectUrl, reference, amount })
}
