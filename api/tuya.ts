/**
 * Reads a Tuya-linked tracker through the Tuya OpenAPI.
 *
 * This is the simple test path: one cloud project, one Tuya Smart app account
 * linked to it by QR code in the Tuya console, and one device id. It uses
 * simple authorization (client credentials), so no per-customer OAuth is needed
 * to validate the location API. Multi-user authorization comes later.
 *
 * Environment:
 *   TUYA_BASE_URL       data center base URL, e.g. https://openapi.tuyaeu.com
 *   TUYA_CLIENT_ID      Access ID from the Tuya cloud project
 *   TUYA_CLIENT_SECRET  Access Secret, kept on the server only
 *   TUYA_DEVICE_ID      (optional) the tracker device id; can also be passed
 *                      in the request body
 *   TUYA_PROJECT_CODE   (optional) project code shown on the project Overview
 *                      page. Not used by the simple test (simple mode). It is
 *                      kept here for the later multi-user OAuth phase, where it
 *                      initialises API authorisation for a user account.
 */

import crypto from 'crypto'

const NEEDED = ['TUYA_BASE_URL', 'TUYA_CLIENT_ID', 'TUYA_CLIENT_SECRET']

function env() {
  return {
    base: (process.env.TUYA_BASE_URL ?? '').trim().replace(/\/+$/, ''),
    id: (process.env.TUYA_CLIENT_ID ?? '').trim(),
    secret: (process.env.TUYA_CLIENT_SECRET ?? '').trim(),
    device: process.env.TUYA_DEVICE_ID ?? '',
    projectCode: process.env.TUYA_PROJECT_CODE ?? '',
  }
}

function missingSettings(): string[] {
  const e = env()
  const values: Record<string, string> = {
    TUYA_BASE_URL: e.base,
    TUYA_CLIENT_ID: e.id,
    TUYA_CLIENT_SECRET: e.secret,
  }
  const missing: string[] = []
  for (const name of NEEDED) if (!values[name]) missing.push(name)
  return missing
}

function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex')
}

function hmacSha256Hex(text: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(text, 'utf8').digest('hex').toUpperCase()
}

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

/** Build the signature string for a request. */
function stringToSign(method: string, path: string, query: Record<string, string>, body: unknown): string {
  const bodyStr = body === undefined || body === null ? '' : JSON.stringify(body)
  const contentHash = sha256Hex(bodyStr)
  let url = path
  const keys = Object.keys(query).sort()
  if (keys.length) {
    const qs = keys.map((k) => `${k}=${query[k]}`).join('&')
    url = `${path}?${qs}`
  }
  return `${method.toUpperCase()}\n${contentHash}\n\n${url}`
}

function sign(clientId: string, secret: string, token: string | null, t: string, method: string, path: string, query: Record<string, string>, body: unknown, nonce: string = ''): string {
  const sts = stringToSign(method, path, query, body)
  const message = token ? `${clientId}${token}${t}${nonce}${sts}` : `${clientId}${t}${nonce}${sts}`
  return hmacSha256Hex(message, secret)
}

// Token cache for simple mode. One token per process; cold starts fetch again.
let cached: { token: string; until: number } | null = null

function why(raw: string, id: string, secret: string): string {
  let body: { code?: string; msg?: string; message?: string; error?: string } = {}
  try { body = JSON.parse(raw) } catch { body = {} }
  const plain = [body.code ?? body.error ?? '', body.msg ?? body.message ?? ''].map((p) => String(p).trim()).filter(Boolean).join(' — ')
  let text = (plain || raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 180)
  if (id.length >= 4) text = text.split(id).join('***')
  if (secret.length >= 4) text = text.split(secret).join('***')
  return text
}

async function accessToken(e: ReturnType<typeof env>): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token
  const path = '/v1.0/token'
  const query = { grant_type: '1' }
  const t = Date.now().toString()
  const n = uuid()
  const sig = sign(e.id, e.secret, null, t, 'GET', path, query, null, n)
  const qs = 'grant_type=1'
  const response = await fetch(`${e.base}${path}?${qs}`, {
    method: 'GET',
    headers: {
      client_id: e.id,
      sign: sig,
      sign_method: 'HMAC-SHA256',
      t,
      nonce: n,
      lang: 'en',
    },
  })
  const raw = await response.text().catch(() => '')
  let body: { result?: { access_token?: string; expire_time?: number }; success?: boolean; code?: number; msg?: string } = {}
  try { body = JSON.parse(raw) } catch { body = {} }
  if (!response.ok || !body?.result?.access_token) {
    throw new Error('tuya token refused: HTTP ' + response.status + (why(raw, e.id, e.secret) ? ' ' + why(raw, e.id, e.secret) : ''))
  }
  const expire = Number(body.result.expire_time ?? 7200)
  const lifeMs = expire > 1e12 ? expire - Date.now() : expire * 1000
  const safe = Math.max(60000, lifeMs - 300000)
  cached = { token: body.result.access_token, until: Date.now() + safe }
  return cached.token
}

async function tuyaGet(e: ReturnType<typeof env>, token: string, path: string, query: Record<string, string>): Promise<any> {
  const t = Date.now().toString()
  const n = uuid()
  const sig = sign(e.id, e.secret, token, t, 'GET', path, query, null, n)
  const keys = Object.keys(query).sort()
  const qs = keys.map((k) => `${k}=${encodeURIComponent(query[k])}`).join('&')
  const url = `${e.base}${path}${qs ? '?' + qs : ''}`
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      client_id: e.id,
      access_token: token,
      sign: sig,
      sign_method: 'HMAC-SHA256',
      t,
      nonce: n,
      lang: 'en',
    },
  })
  const raw = await response.text().catch(() => '')
  let body: any = {}
  try { body = JSON.parse(raw) } catch { body = {} }
  if (!response.ok || body?.success === false) {
    throw new Error('tuya request failed: HTTP ' + response.status + (why(raw, e.id, e.secret) ? ' ' + why(raw, e.id, e.secret) : ''))
  }
  return body
}

function batteryFromStatus(status: any[]): number | null {
  if (!Array.isArray(status)) return null
  for (const item of status) {
    const code = String(item?.code ?? '').toLowerCase()
    if (code.includes('battery')) {
      const value = item?.value
      const num = typeof value === 'number' ? value : Number(value)
      if (Number.isFinite(num)) return num
    }
  }
  return null
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const e = env()

  if (req.method === 'GET') {
    const missing = missingSettings()
    res.status(200).json({ ready: missing.length === 0, missing })
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const missing = missingSettings()
  if (missing.length) {
    res.status(503).json({ error: 'tuya is not set up yet', missing })
    return
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}
  const deviceId = (typeof body?.device_id === 'string' && body.device_id.trim()) || e.device
  if (!deviceId) {
    res.status(400).json({ error: 'no device id: set TUYA_DEVICE_ID or pass device_id' })
    return
  }

  try {
    const token = await accessToken(e)

    // Device details (name, online).
    let name = ''
    let online = false
    try {
      const detail = await tuyaGet(e, token, `/v1.0/devices/${encodeURIComponent(deviceId)}`, {})
      const r = detail?.result ?? {}
      name = r?.name ?? r?.custom_name ?? ''
      online = Boolean(r?.online)
    } catch {
      // keep going; location may still work
    }

    // Battery status.
    let battery: number | null = null
    try {
      const status = await tuyaGet(e, token, `/v1.0/devices/${encodeURIComponent(deviceId)}/status`, {})
      battery = batteryFromStatus(status?.result)
    } catch {
      // battery optional
    }

    // Real-time location.
    const loc = await tuyaGet(e, token, '/v2.0/iot-01/tracks/location', { device_ids: deviceId })
    const list = loc?.result?.device_location_list
    const point = Array.isArray(list) && list.length ? list[0] : null
    if (!point) {
      res.status(502).json({ error: 'tuya returned no location for this device', detail: loc?.msg ?? loc?.message ?? '' })
      return
    }

    res.status(200).json({
      device_id: point.device_id ?? deviceId,
      name,
      online,
      lat: point.lat,
      lon: point.lon,
      speed: point.speed,
      protocol: point.protocol,
      report_time: point.report_time ?? point.timestamp,
      battery,
    })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'could not reach Tuya'
    res.status(502).json({ error: 'tuya read failed', detail: msg.slice(0, 240) })
  }
}
