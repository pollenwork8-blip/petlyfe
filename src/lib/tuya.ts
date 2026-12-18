import { supabase } from './supabase'

/** One reading from a Tuya-linked tracker. */
export type TuyaReading = {
  device_id: string
  name: string
  online: boolean
  lat: number
  lon: number
  speed: number | null
  protocol: string | null
  report_time: number | null
  battery: number | null
}

export type TuyaInfo = { ready: boolean; missing: string[] }

/** Whether the Tuya test integration is configured on the server. */
export async function tuyaInfo(): Promise<TuyaInfo | null> {
  try {
    const response = await fetch('/api/tuya')
    if (!response.ok) return null
    const body = await response.json().catch(() => null)
    return {
      ready: body?.ready === true,
      missing: Array.isArray(body?.missing) ? body.missing : [],
    }
  } catch {
    return null
  }
}

/** Read one tracker's location and status. */
export async function tuyaLocation(deviceId?: string): Promise<
  | { state: 'ok'; reading: TuyaReading }
  | { state: 'closed' }
  | { state: 'failed'; detail?: string }
> {
  const post = (token: string) =>
    fetch('/api/tuya', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(deviceId ? { device_id: deviceId } : {}),
    })

  try {
    const { data } = await supabase.auth.getSession()
    let token = data.session?.access_token
    // The Tuya route does not require a signed-in user, but send the token
    // when we have one so the request matches the rest of the app.
    const response = token
      ? await post(token)
      : await fetch('/api/tuya', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(deviceId ? { device_id: deviceId } : {}),
        })

    // An old session can be refused. Retry once without the token.
    if (response.status === 401 && token) {
      const again = await supabase.auth.refreshSession()
      token = again.data.session?.access_token
      if (token) {
        const retry = await post(token)
        return parseResponse(retry)
      }
    }

    if (response.status === 503) return { state: 'closed' }
    return parseResponse(response)
  } catch {
    return { state: 'failed' }
  }
}

async function parseResponse(response: Response): Promise<
  | { state: 'ok'; reading: TuyaReading }
  | { state: 'closed' }
  | { state: 'failed'; detail?: string }
> {
  if (response.status === 503) return { state: 'closed' }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = [body?.error, body?.detail]
      .filter((part: unknown): part is string => typeof part === 'string' && part.length > 0)
      .join(': ')
    return { state: 'failed', detail: detail || undefined }
  }
  const body = await response.json().catch(() => null)
  if (!body || typeof body.lat !== 'number' || typeof body.lon !== 'number') {
    return { state: 'failed', detail: 'no location in the answer' }
  }
  return {
    state: 'ok',
    reading: {
      device_id: String(body.device_id ?? ''),
      name: String(body.name ?? ''),
      online: Boolean(body.online),
      lat: body.lat,
      lon: body.lon,
      speed: typeof body.speed === 'number' ? body.speed : null,
      protocol: typeof body.protocol === 'string' ? body.protocol : null,
      report_time: typeof body.report_time === 'number' ? body.report_time : null,
      battery: typeof body.battery === 'number' ? body.battery : null,
    },
  }
}
