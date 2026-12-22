import type { AppState, LogEntry } from '../types'
import { age } from './format'
import { PET_TYPES, petTypeOf } from './petTypes'
import { needsInstall, pushSupported } from './push'
import { supabase } from './supabase'

/** How long a new sitter link works before it stops by itself. */
export const SITTER_DAYS = 7

/** The clear label a sitter's Done tap carries in the owner's log. */
export const SITTER_WHO = 'Sitter'
export const SITTER_NOTE_MAX = 400
export const SITTER_PHONE_MAX = 40

const TOKEN_PATTERN = /^[a-f0-9]{48}$/

/**
 * What a sitter link may show. The app builds this copy when the owner makes
 * the link, so nothing else from the account ever reaches the sitter.
 */
/** One weekly task a sitter may see: a weekday (0 is Monday) and its short name. */
export type SitterTask = { id?: number; day: number; what: string }

export type SitterSheet = {
  owner: string
  phone: string
  note: string
  pet: { name: string; type: string; breed: string; age: string; photo: string }
  food: { brand: string; g: string }
  week: SitterTask[]
  vets: { name: string; phone: string }[]
}

export type SitterLink = { token: string; url: string; expiresAt: string }

export type SitterResult =
  | { ok: true; link: SitterLink }
  | { ok: false; reason: 'signed-out' | 'failed' }

export type SitterRead =
  | { state: 'ok'; sheet: SitterSheet; expiresAt: string; done: string[]; day: number | null }
  | { state: 'inactive' }
  | { state: 'failed' }

export type SitterDoneResult = 'ok' | 'inactive' | 'not-today' | 'failed'

/** A Done tap saved by a sitter, as the owner reads it back to merge into the log. */
export type SitterTick = {
  id: number
  petId: string
  at: string
  day: number
  taskId: string
  what: string
}

const clean = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

/** A long random token. No one can guess it or work it out from a pet's name. */
export function newSitterToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const isSitterToken = (value: string): boolean => TOKEN_PATTERN.test(value)

export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** The address the owner sends. The token is the only key to the page. */
export const sitterUrl = (token: string): string =>
  window.location.origin + '/app?share=' + token

/** Keep only the weekly tasks a sitter sheet may hold: a weekday and a short task. */
export function sitterWeek(value: unknown): SitterTask[] {
  if (!Array.isArray(value)) return []
  return value
    .flatMap((task): SitterTask[] => {
      if (!task || typeof task !== 'object') return []
      const item = task as { id?: unknown; day?: unknown; what?: unknown }
      const day = Number(item.day)
      const what = typeof item.what === 'string' ? item.what.trim().slice(0, 60) : ''
      if (!Number.isFinite(day) || day < 0 || day > 6 || !what) return []
      const id = Number(item.id)
      return [
        {
          ...(Number.isFinite(id) ? { id } : {}),
          day: Math.round(day),
          what,
        },
      ]
    })
    .slice(0, 60)
}

/** Copy only the fields the plan allows for a sitter, trimmed and capped. */
export function buildSitterSheet(data: AppState, note: string, phone: string): SitterSheet {
  const kind = petTypeOf(data.pet.emoji)
  const type =
    PET_TYPES.find((option) => option.value === kind)?.label ??
    kind.charAt(0).toUpperCase() + kind.slice(1)
  const photo = data.pet.photo?.data ?? ''
  const week = sitterWeek(data.week)
  const vets = (data.dir ?? [])
    .filter(
      (contact) =>
        contact && typeof contact.name === 'string' && contact.name.trim() && /^vet$/i.test(contact.type ?? ''),
    )
    .slice(0, 8)
    .map((contact) => ({
      name: contact.name.trim().slice(0, 60),
      phone: clean(contact.phone, 40),
    }))
  const grams = clean(data.food?.g, 12)

  return {
    owner: clean(data.acct.owner, 60),
    phone: clean(phone, SITTER_PHONE_MAX),
    note: clean(note, SITTER_NOTE_MAX),
    pet: {
      name: clean(data.pet.name, 40) || 'Your pet',
      type,
      breed: clean(data.pet.breed, 60),
      age: data.pet.birthday ? age(data.pet.birthday) : '',
      // Only a hosted photo can load for a stranger. A device-only copy stays out.
      photo: /^https:\/\//i.test(photo) && photo.length <= 600 ? photo : '',
    },
    food: { brand: clean(data.food?.brand, 60), g: /^\d+(?:[.,]\d+)?$/.test(grams) ? grams : '' },
    week,
    vets,
  }
}

async function cloudUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession()
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

/**
 * Push the owner's latest weekly tasks to the active sitter link for this pet.
 * The server route checks the owner's access token, updates the link, and sends
 * a push to the sitter phones that asked for updates. Quiet when offline or
 * when there is no active link; the next change or reconnect tries again.
 */
export async function syncSitterWeek(petId: string, week: unknown): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession()
    const access = data.session?.access_token
    if (!access) return false
    const response = await fetch('/api/enquiries?route=sitter-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: 'Bearer ' + access,
      },
      body: JSON.stringify({ petId, week: sitterWeek(week) }),
    })
    return response.ok
  } catch {
    return false
  }
}

export type SitterPushResult =
  | 'on'
  | 'denied'
  | 'blocked'
  | 'needs-install'
  | 'unsupported'
  | 'inactive'
  | 'failed'

/** Is this browser already taking plan-update pushes for a sitter page? */
export async function sitterPushOn(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    const sub = await registration?.pushManager.getSubscription()
    return Boolean(sub)
  } catch {
    return false
  }
}

/**
 * Ask this phone for plan-update pushes on one sitter link. The sitter does not
 * sign in: the link token and the phone's push address go to the server route.
 */
export async function enableSitterPush(token: string): Promise<SitterPushResult> {
  if (!isSitterToken(token)) return 'inactive'
  if (!pushSupported()) return 'unsupported'
  if (needsInstall()) return 'needs-install'

  // Ask the phone first, while the tap is still fresh.
  let granted = Notification.permission
  if (granted === 'denied') return 'denied'
  if (granted !== 'granted') granted = await Notification.requestPermission()
  if (granted === 'denied') return 'denied'
  if (granted !== 'granted') return 'blocked'

  try {
    await navigator.serviceWorker.register('/sw.js')
    const registration = await navigator.serviceWorker.ready
    const response = await fetch('/api/push-key')
    if (!response.ok) return 'failed'
    const body = (await response.json().catch(() => null)) as { key?: unknown } | null
    const key = typeof body?.key === 'string' ? body.key : ''
    if (!key) return 'failed'
    const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'))
    const serverKey = new Uint8Array(raw.length)
    for (let index = 0; index < raw.length; index++) serverKey[index] = raw.charCodeAt(index)

    let sub = await registration.pushManager.getSubscription()
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: serverKey,
      })
    }
    const json = sub.toJSON()
    const endpoint = typeof json.endpoint === 'string' ? json.endpoint : ''
    const p256dh = json.keys?.p256dh ?? ''
    const authKey = json.keys?.auth ?? ''
    if (!endpoint || !p256dh || !authKey) return 'failed'

    const watch = await fetch('/api/enquiries?route=sitter-watch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ token, subscription: { endpoint, keys: { p256dh, auth: authKey } } }),
    })
    if (watch.status === 404) return 'inactive'
    return watch.ok ? 'on' : 'failed'
  } catch {
    return 'failed'
  }
}

/** The active link for this pet, if the owner already made one. */
export async function activeSitterLink(petId: string): Promise<SitterLink | null> {
  const userId = await cloudUserId()
  if (!userId) return null
  try {
    const { data, error } = await supabase
      .from('sitter_links')
      .select('token, expires_at')
      .eq('user_id', userId)
      .eq('pet_id', petId)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error || !data || typeof data.token !== 'string' || typeof data.expires_at !== 'string') {
      return null
    }
    return { token: data.token, url: sitterUrl(data.token), expiresAt: data.expires_at }
  } catch {
    return null
  }
}

/** Make a new link for this pet. Any older link for the same pet is removed. */
export async function createSitterLink(
  data: AppState,
  petId: string,
  note: string,
  phone: string,
): Promise<SitterResult> {
  const userId = await cloudUserId()
  if (!userId) return { ok: false, reason: 'signed-out' }

  try {
    const token = newSitterToken()
    const expiresAt = new Date(Date.now() + SITTER_DAYS * 864e5).toISOString()
    const { error } = await supabase.from('sitter_links').insert({
      token,
      user_id: userId,
      pet_id: petId,
      sheet: buildSitterSheet(data, note, phone),
      expires_at: expiresAt,
    })
    if (error) return { ok: false, reason: 'failed' }

    // Remove the older link only after the new one is saved, so a failed save
    // leaves the link the owner already sent working.
    const clear = await supabase
      .from('sitter_links')
      .delete()
      .eq('user_id', userId)
      .eq('pet_id', petId)
      .neq('token', token)
    if (clear.error) {
      await supabase.from('sitter_links').delete().eq('token', token).eq('user_id', userId)
      return { ok: false, reason: 'failed' }
    }
    return { ok: true, link: { token, url: sitterUrl(token), expiresAt } }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** Stop a link now. The sitter's next open shows that it is not active. */
export async function stopSitterLink(token: string): Promise<boolean> {
  const userId = await cloudUserId()
  if (!userId) return false
  try {
    const { error } = await supabase
      .from('sitter_links')
      .delete()
      .eq('token', token)
      .eq('user_id', userId)
    return !error
  } catch {
    return false
  }
}

/** Read the care page for a token through the server function. */
export async function fetchSitterSheet(token: string): Promise<SitterRead> {
  if (!isSitterToken(token)) return { state: 'inactive' }
  try {
    const response = await fetch('/api/enquiries?route=sitter&token=' + encodeURIComponent(token), {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    if (response.status === 404) return { state: 'inactive' }
    if (!response.ok) return { state: 'failed' }
    const body = (await response.json().catch(() => null)) as {
      sheet?: SitterSheet
      expiresAt?: string
      done?: unknown
      day?: unknown
    } | null
    if (
      !body ||
      !body.sheet ||
      typeof body.sheet !== 'object' ||
      Array.isArray(body.sheet) ||
      typeof body.expiresAt !== 'string'
    ) {
      return { state: 'failed' }
    }
    const day =
      typeof body.day === 'number' && Number.isInteger(body.day) && body.day >= 0 && body.day <= 6
        ? body.day
        : null
    const done = Array.isArray(body.done)
      ? body.done.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : []
    return { state: 'ok', sheet: body.sheet, expiresAt: body.expiresAt, done, day }
  } catch {
    return { state: 'failed' }
  }
}

/** Tap Done on one of today's tasks. Only the server can write the tap. */
export async function submitSitterDone(token: string, task: string): Promise<SitterDoneResult> {
  if (!isSitterToken(token)) return 'inactive'
  try {
    const response = await fetch('/api/enquiries?route=sitter&token=' + encodeURIComponent(token), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ task }),
    })
    if (response.status === 404) return 'inactive'
    if (response.status === 400) return 'not-today'
    return response.ok ? 'ok' : 'failed'
  } catch {
    return 'failed'
  }
}

/** Pull the owner's own sitter Done taps. Row-level security limits this to their account. */
export async function pullSitterTicks(): Promise<SitterTick[]> {
  const userId = await cloudUserId()
  if (!userId) return []
  try {
    const { data, error } = await supabase
      .from('sitter_ticks')
      .select('id,pet_id,created_at,day,task_id,what')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(500)
    if (error || !Array.isArray(data)) return []
    return data.flatMap((row): SitterTick[] => {
      if (!row || typeof row !== 'object') return []
      const saved = row as Record<string, unknown>
      const id = Number(saved.id)
      const at = typeof saved.created_at === 'string' ? saved.created_at : ''
      const what = typeof saved.what === 'string' ? saved.what.trim() : ''
      const day = Number(saved.day)
      if (
        !Number.isFinite(id) ||
        !at ||
        Number.isNaN(new Date(at).getTime()) ||
        !what ||
        !Number.isFinite(day) ||
        day < 0 ||
        day > 6
      ) {
        return []
      }
      return [
        {
          id,
          petId: typeof saved.pet_id === 'string' ? saved.pet_id : '',
          at,
          day: Math.round(day),
          taskId: typeof saved.task_id === 'string' ? saved.task_id : '',
          what,
        },
      ]
    })
  } catch {
    return []
  }
}

/**
 * Put sitter Done taps into the pet's log with the Sitter label. Answers false
 * when every tap was already there, so the app does not save or sync again.
 */
export function mergeSitterTicks(data: AppState, ticks: SitterTick[]): boolean {
  let changed = false
  for (const tick of ticks) {
    const slot = data.pets.find((item) => item.id === tick.petId)
    if (!slot) continue
    const log = Array.isArray(slot.log) ? slot.log : []
    if (log.some((entry) => entry.tickId === tick.id)) continue
    const week = Array.isArray(slot.week) ? slot.week : []
    const task =
      (tick.taskId ? week.find((item) => String(item.id) === tick.taskId) : undefined) ??
      week.find((item) => item.day === tick.day && item.what === tick.what)
    const entry: LogEntry = {
      t: tick.at,
      who: SITTER_WHO,
      what: tick.what,
      ...(task ? { task: task.id } : {}),
      tickId: tick.id,
    }
    slot.log = [...log, entry].sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0))
    changed = true
  }
  if (changed) {
    const active = data.pets.find((item) => item.id === data.active)
    if (active) data.log = active.log
  }
  return changed
}
