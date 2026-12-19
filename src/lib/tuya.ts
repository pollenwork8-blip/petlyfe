import { supabase } from './supabase'

/** One reading from the Tuya-linked tracker. */
export type TuyaReading = {
  device_id: string
  name: string
  online: boolean | null
  lat: number
  lon: number
  speed: number | null
  protocol: string | null
  report_time: number | null
  battery: number | null
}

export type TuyaInfo = { ready: boolean; missing: string[]; device_set?: boolean }

export type TuyaResult =
  | { state: 'ok'; reading: TuyaReading }
  | { state: 'closed' }
  | { state: 'failed'; code?: string; detail?: string }

const numeric = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/** Whether the tracker integration is configured on the server. */
export async function tuyaInfo(): Promise<TuyaInfo | null> {
  try {
    const response = await fetch('/api/tuya')
    if (!response.ok) return null
    const body = await response.json().catch(() => null)
    return {
      ready: body?.ready === true,
      missing: Array.isArray(body?.missing) ? body.missing : [],
      device_set: body?.device_set === true,
    }
  } catch {
    return null
  }
}

/** Read the linked tracker's location and status. */
export async function tuyaLocation(): Promise<TuyaResult> {
  const post = (token?: string) =>
    fetch('/api/tuya', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: '{}',
    })

  try {
    const { data } = await supabase.auth.getSession()
    let token = data.session?.access_token
    let response = await post(token)

    // An old session can be refused. Refresh once and retry.
    if (response.status === 401 && token) {
      const again = await supabase.auth.refreshSession()
      token = again.data.session?.access_token
      if (token) response = await post(token)
    }

    return parseResponse(response)
  } catch {
    return { state: 'failed', code: 'unavailable' }
  }
}

async function parseResponse(response: Response): Promise<TuyaResult> {
  if (response.status === 503) return { state: 'closed' }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const code = typeof body?.error === 'string' ? body.error : undefined
    const detail = typeof body?.detail === 'string' ? body.detail : undefined
    return { state: 'failed', code, detail }
  }

  const body = await response.json().catch(() => null)
  const lat = numeric(body?.lat)
  const lon = numeric(body?.lon)
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return { state: 'failed', code: 'no_location', detail: 'Tuya returned no usable location.' }
  }

  const report = numeric(body?.report_time)
  const battery = numeric(body?.battery)
  const speed = numeric(body?.speed)

  return {
    state: 'ok',
    reading: {
      device_id: String(body?.device_id ?? ''),
      name: String(body?.name ?? ''),
      online: typeof body?.online === 'boolean' ? body.online : null,
      lat,
      lon,
      speed,
      protocol: typeof body?.protocol === 'string' && body.protocol.trim() ? body.protocol : null,
      report_time: report && report > 0 ? (report < 1e12 ? report * 1000 : report) : null,
      battery: battery !== null && battery >= 0 && battery <= 100 ? Math.round(battery) : null,
    },
  }
}
