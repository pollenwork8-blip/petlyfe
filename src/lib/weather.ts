/**
 * Current weather for the Today card, from Open-Meteo (free, no key).
 * The last reading and the last known location stay on the phone, so the card
 * still shows weather when the phone is offline.
 */
export type WeatherNow = {
  /** Degrees Celsius. */
  temp: number
  /** WMO weather code from Open-Meteo. */
  code: number
  isDay: boolean
  /** City and country for the reading, e.g. "Cape Town, South Africa". Empty if unknown. */
  place?: string
  /** When this reading was fetched, in ms. */
  at: number
}

export type WeatherKind =
  | 'sun'
  | 'partly'
  | 'cloud'
  | 'fog'
  | 'rain'
  | 'snow'
  | 'storm'
  | 'moon'
  | 'moon-cloud'

type Place = { lat: number; lon: number; place: string; at: number }

const WX_KEY = 'petlyfe.wx'
const PLACE_KEY = 'petlyfe.wx.place'
/** A reading younger than this is shown without asking the network again. */
const FRESH_MS = 30 * 60 * 1000
/** A saved place this young is reused without asking the phone again. */
const PLACE_MAX_MS = 24 * 60 * 60 * 1000

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: weather stays in memory for this visit */
  }
}

/** The last weather saved on this phone, if any. */
export function cachedWeather(): WeatherNow | null {
  const saved = read<WeatherNow>(WX_KEY)
  if (!saved || typeof saved.temp !== 'number' || typeof saved.code !== 'number') return null
  return saved
}

/**
 * Find a rough place from the network address, so the phone never asks the
 * owner for location permission. The result is saved, so the lookup runs at
 * most once a day.
 */
async function place(): Promise<Place> {
  const saved = read<Place>(PLACE_KEY)
  if (saved && saved.place && Date.now() - saved.at < PLACE_MAX_MS) return saved
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 6000)
  try {
    const res = await fetch('https://ipwho.is/?fields=success,latitude,longitude,city,country', {
      signal: stop.signal,
    })
    if (!res.ok) throw new Error('place lookup failed')
    const data = (await res.json()) as {
      success?: boolean
      latitude?: number
      longitude?: number
      city?: string
      country?: string
    }
    if (data.success === false || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
      throw new Error('no place')
    }
    const placeName = [data.city, data.country]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean)
      .join(', ')
    const next: Place = { lat: data.latitude, lon: data.longitude, place: placeName, at: Date.now() }
    write(PLACE_KEY, next)
    return next
  } catch (err) {
    if (saved) return saved
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Fetch fresh weather when the saved reading is old, then save it.
 * Returns the saved reading if the network or location is not available.
 */
export async function refreshWeather(): Promise<WeatherNow | null> {
  const old = cachedWeather()
  if (old && old.place && Date.now() - old.at < FRESH_MS) return old
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return old
  try {
    const { lat, lon, place: placeName } = await place()
    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=' +
      lat.toFixed(3) +
      '&longitude=' +
      lon.toFixed(3) +
      '&current=temperature_2m,weather_code,is_day&timezone=auto'
    const res = await fetch(url)
    if (!res.ok) return old
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; is_day?: number }
    }
    const cur = data.current
    if (!cur || typeof cur.temperature_2m !== 'number' || typeof cur.weather_code !== 'number') {
      return old
    }
    const now: WeatherNow = {
      temp: cur.temperature_2m,
      code: cur.weather_code,
      isDay: cur.is_day !== 0,
      place: placeName,
      at: Date.now(),
    }
    write(WX_KEY, now)
    return now
  } catch {
    return old
  }
}

/** Short words for the weather code. */
export function weatherLabel(code: number): string {
  if (code === 0) return 'Clear sky'
  if (code === 1) return 'Mostly clear'
  if (code === 2) return 'Partly cloudy'
  if (code === 3) return 'Cloudy'
  if (code === 45 || code === 48) return 'Fog'
  if (code >= 51 && code <= 57) return 'Drizzle'
  if (code >= 61 && code <= 67) return 'Rain'
  if (code >= 71 && code <= 77) return 'Snow'
  if (code >= 80 && code <= 82) return 'Showers'
  if (code === 85 || code === 86) return 'Snow showers'
  if (code >= 95) return 'Thunderstorm'
  return 'Weather'
}

/** Which drawing fits this weather code and time of day. */
export function weatherKind(code: number, isDay: boolean): WeatherKind {
  if (code >= 95) return 'storm'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if (code === 45 || code === 48) return 'fog'
  if (code === 3) return 'cloud'
  if (code === 1 || code === 2) return isDay ? 'partly' : 'moon-cloud'
  return isDay ? 'sun' : 'moon'
}
