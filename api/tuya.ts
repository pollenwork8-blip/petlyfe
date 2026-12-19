/**
 * Reads the PetLyfe tracker through the Tuya OpenAPI.
 *
 * This is the single-tracker launch path: one cloud project, one Tuya app
 * account linked to it by QR code, and one device id set on the server.
 * The browser never chooses the device id, so the endpoint cannot be used to
 * look up other devices on the linked account.
 *
 * Environment:
 *   TUYA_BASE_URL       data center base URL, e.g. https://openapi.tuyaeu.com
 *   TUYA_CLIENT_ID      Access ID from the Tuya cloud project
 *   TUYA_CLIENT_SECRET  Access Secret, kept on the server only
 *   TUYA_DEVICE_ID      the tracker device id
 *   TUYA_PROJECT_CODE   (optional) project code shown on the project Overview
 *                       page. Kept for the later multi-user OAuth phase.
 */

import crypto from 'crypto'

const NEEDED = ['TUYA_BASE_URL', 'TUYA_CLIENT_ID', 'TUYA_CLIENT_SECRET']

function env() {
  return {
    base: (process.env.TUYA_BASE_URL ?? '').trim().replace(/\/+$/, ''),
    id: (process.env.TUYA_CLIENT_ID ?? '').trim(),
    secret: (process.env.TUYA_CLIENT_SECRET ?? '').trim(),
    device: (process.env.TUYA_DEVICE_ID ?? '').trim(),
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

function sign(clientId: string, secret: string, token: string | null, t: string, method: string, path: string, query: Record<string, string>, body: unknown): string {
  const sts = stringToSign(method, path, query, body)
  const message = token ? `${clientId}${token}${t}${sts}` : `${clientId}${t}${sts}`
  return hmacSha256Hex(message, secret)
}

// Token cache for simple mode. One token per process; cold starts fetch again.
let cached: { token: string; until: number } | null = null

class TuyaError extends Error {
  status: number
  code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'TuyaError'
    this.status = status
    this.code = code
  }
}

function why(raw: string, id: string, secret: string): string {
  let body: { code?: string | number; msg?: string; message?: string; error?: string } = {}
  try { body = JSON.parse(raw) } catch { body = {} }
  const code = body.code !== undefined && body.code !== null ? String(body.code) : body.error ?? ''
  const plain = [code, body.msg ?? body.message ?? ''].map((p) => String(p).trim()).filter(Boolean).join(' — ')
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
  const sig = sign(e.id, e.secret, null, t, 'GET', path, query, null)
  const qs = 'grant_type=1'
  const response = await fetch(`${e.base}${path}?${qs}`, {
    method: 'GET',
    headers: {
      client_id: e.id,
      sign: sig,
      sign_method: 'HMAC-SHA256',
      t,
      lang: 'en',
    },
  })
  const raw = await response.text().catch(() => '')
  let body: { result?: { access_token?: string; expire_time?: number }; success?: boolean; code?: number; msg?: string } = {}
  try { body = JSON.parse(raw) } catch { body = {} }
  if (!response.ok || !body?.result?.access_token) {
    const more = why(raw, e.id, e.secret)
    throw new Error('tuya token refused: HTTP ' + response.status + (more ? ' ' + more : ''))
  }
  const expire = Number(body.result.expire_time ?? 7200)
  const lifeMs = expire > 1e12 ? expire - Date.now() : expire * 1000
  const safe = Math.max(60000, lifeMs - 300000)
  cached = { token: body.result.access_token, until: Date.now() + safe }
  return cached.token
}

async function tuyaGet(e: ReturnType<typeof env>, token: string, path: string, query: Record<string, string>): Promise<any> {
  const t = Date.now().toString()
  const sig = sign(e.id, e.secret, token, t, 'GET', path, query, null)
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
      lang: 'en',
    },
  })
  const raw = await response.text().catch(() => '')
  let body: any = {}
  try { body = JSON.parse(raw) } catch { body = {} }
  if (!response.ok || body?.success === false) {
    const more = why(raw, e.id, e.secret)
    const code = body?.code !== undefined && body?.code !== null ? String(body.code) : ''
    throw new TuyaError(
      'tuya request failed (' + path + '): HTTP ' + response.status + (more ? ' ' + more : ''),
      response.status,
      code,
    )
  }
  return body
}

function num(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/** Tuya reports milliseconds, but some payloads use seconds or numeric text. */
function reportTimeMs(value: unknown): number | null {
  const time = num(value)
  if (time === null || time <= 0) return null
  const ms = time < 1e12 ? time * 1000 : time
  return Number.isFinite(new Date(ms).getTime()) ? Math.round(ms) : null
}

function percent(value: unknown): number | null {
  const raw = typeof value === 'string' ? value.replace('%', '').trim() : value
  const parsed = num(raw)
  if (parsed === null || parsed < 0 || parsed > 100) return null
  return Math.round(parsed)
}

/** The battery data point has different names across Tuya tracker models. */
function batteryFromStatus(status: unknown): number | null {
  if (!Array.isArray(status)) return null
  const found: { score: number; value: number }[] = []
  for (const item of status) {
    const code = String(item?.code ?? '').toLowerCase()
    if (!code.includes('batt')) continue
    if (/state|status|charging|charge|low|alarm/.test(code)) continue
    const value = percent(item?.value)
    if (value === null) continue
    const score =
      code === 'battery_percentage' ? 4 : code === 'battery_level' ? 3 : code === 'battery' ? 2 : 1
    found.push({ score, value })
  }
  found.sort((a, b) => b.score - a.score)
  return found.length ? found[0].value : null
}

async function safe<T>(promise: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await promise }
  } catch (error) {
    return { ok: false, error }
  }
}

function errorText(error: unknown, fallback: string): string {
  return (error instanceof Error ? error.message : fallback).slice(0, 240)
}

function locationList(result: any): any[] {
  if (Array.isArray(result)) return result
  const list = result?.device_location_list ?? result?.deviceLocationList ?? result?.list
  return Array.isArray(list) ? list : []
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const e = env()

  if (req.method === 'GET') {
    const missing = missingSettings()
    res.status(200).json({ ready: missing.length === 0, missing, device_set: Boolean(e.device) })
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

  if (!e.device) {
    res.status(400).json({ error: 'no_device', detail: 'Set TUYA_DEVICE_ID to the tracker device ID.' })
    return
  }

  const deviceId = e.device
  const pathId = encodeURIComponent(deviceId)

  try {
    const token = await accessToken(e)

    // Read detail, battery status and location together. Detail and battery
    // are optional; location is the reading the app needs.
    const [detailCall, statusCall, locationCall] = await Promise.all([
      safe(tuyaGet(e, token, `/v1.0/devices/${pathId}`, {})),
      safe(tuyaGet(e, token, `/v1.0/devices/${pathId}/status`, {})),
      safe(
        tuyaGet(e, token, '/v2.0/iot-01/tracks/location', {
          device_ids: deviceId,
          coord_type: 'WGS84',
        }),
      ),
    ])

    if (!locationCall.ok) {
      const error = locationCall.error
      const code = error instanceof TuyaError ? error.code : ''
      const detail = errorText(error, 'could not read Tuya location')
      console.error('tuya location failed', code, detail)

      // 60009001: API not in the permission package. 28841106: service not
      // subscribed. Both need a change in the Tuya Cloud project.
      if (code === '60009001' || code === '28841106') {
        res.status(502).json({
          error: 'location_not_enabled',
          detail,
        })
        return
      }
      if (code === '1106') {
        res.status(502).json({
          error: 'device_not_linked',
          detail,
        })
        return
      }
      res.status(502).json({ error: 'unavailable', detail })
      return
    }

    const location = locationCall.value
    const list = locationList(location?.result)
    const point =
      list.find((item) => String(item?.device_id ?? item?.deviceId ?? '') === deviceId) ?? list[0] ?? null

    const lat = num(point?.lat)
    const lon = num(point?.lon)
    // A 0,0 reading means the tracker has no GPS fix yet, not a real place.
    if (
      !point ||
      lat === null ||
      lon === null ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180 ||
      (lat === 0 && lon === 0)
    ) {
      res.status(404).json({
        error: 'no_location',
        detail: 'Tuya returned no usable location point for this tracker.',
      })
      return
    }

    let name = ''
    let online: boolean | null = null
    if (detailCall.ok) {
      const detail = detailCall.value?.result ?? {}
      name = String(detail?.name ?? detail?.custom_name ?? '').trim()
      online = typeof detail?.online === 'boolean' ? detail.online : null
    } else {
      console.error('tuya detail failed', errorText(detailCall.error, 'unknown error'))
    }

    let battery: number | null = percent(point?.battery)
    if (battery === null && statusCall.ok) {
      battery = batteryFromStatus(statusCall.value?.result)
    } else if (!statusCall.ok) {
      console.error('tuya status failed', errorText(statusCall.error, 'unknown error'))
    }

    const speed = num(point?.speed)
    const protocol =
      typeof point?.protocol === 'string' && point.protocol.trim() ? point.protocol.trim().toUpperCase() : null

    res.status(200).json({
      device_id: String(point?.device_id ?? point?.deviceId ?? deviceId),
      name,
      online,
      lat,
      lon,
      speed,
      protocol,
      report_time: reportTimeMs(point?.report_time ?? point?.timestamp),
      battery,
    })
  } catch (error) {
    const detail = errorText(error, 'could not reach Tuya')
    console.error('tuya read failed', detail)
    res.status(502).json({ error: 'unavailable', detail })
  }
}
