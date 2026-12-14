import { supabase } from './supabase'

/**
 * Push messages on this phone. The app asks the phone for permission, takes the
 * phone's push address, and saves it to the account. A daily job then sends the
 * message, so a reminder arrives even when the app is closed.
 */
export type PushResult =
  | 'on'
  | 'off'
  | 'blocked'
  | 'denied'
  | 'needs-install'
  | 'unsupported'
  | 'signed-out'
  | 'failed'

/** Push needs a service worker, the Push API and the Notification API. */
export const pushSupported = (): boolean =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

/** On iPhone the app must sit on the Home Screen first, or the phone says no. */
export const needsInstall = (): boolean => {
  if (typeof navigator === 'undefined') return false
  const mac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || mac
  if (!ios) return false
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches)
  return !standalone
}

/** The service worker that takes the message, or null when none is running. */
async function worker(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null
  } catch {
    return null
  }
}

async function accountId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession()
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

const base64 = (buffer: ArrayBuffer | null): string => {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

/** The server's public key, as bytes the phone accepts. */
const keyBytes = (key: string): Uint8Array => {
  const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(raw.length)
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index)
  return bytes
}

const serverKey = async (): Promise<string | null> => {
  try {
    const response = await fetch('/api/push-key')
    if (!response.ok) return null
    const body = await response.json()
    return typeof body?.key === 'string' && body.key ? body.key : null
  } catch {
    return null
  }
}

/** Is this phone subscribed now? */
export async function loadPush(): Promise<{ on: boolean; allowed: boolean }> {
  const allowed = pushSupported() && Notification.permission === 'granted'
  const registration = await worker()
  if (!registration) return { on: false, allowed }
  try {
    const sub = await registration.pushManager.getSubscription()
    return { on: Boolean(sub), allowed }
  } catch {
    return { on: false, allowed }
  }
}

/** Ask the phone for permission, subscribe, and save the address. */
export async function enablePush(): Promise<PushResult> {
  if (!pushSupported()) return 'unsupported'
  if (needsInstall()) return 'needs-install'

  // Ask the phone first. Some browsers ignore the question when the tap is old,
  // and a wait for the network makes the tap old.
  let granted = Notification.permission
  if (granted === 'denied') return 'denied'
  if (granted !== 'granted') granted = await Notification.requestPermission()
  if (granted === 'denied') return 'denied'
  if (granted !== 'granted') return 'blocked'

  const userId = await accountId()
  if (!userId) return 'signed-out'
  const registration = await worker()
  if (!registration) return 'failed'
  const key = await serverKey()
  if (!key) return 'failed'

  let sub: PushSubscription | null = null
  try {
    sub = await registration.pushManager.getSubscription()
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(key),
      })
    }
    const { error } = await supabase.from('push_subs').upsert(
      {
        user_id: userId,
        endpoint: sub.endpoint,
        p256dh: base64(sub.getKey('p256dh')),
        auth: base64(sub.getKey('auth')),
      },
      { onConflict: 'endpoint' },
    )
    if (error) return 'failed'
    // One phone has one row. Drop the older addresses of this account, so the
    // Account screen counts one phone and the phone gets one message.
    await supabase.from('push_subs').delete().eq('user_id', userId).neq('endpoint', sub.endpoint)
  } catch {
    return 'failed'
  }
  return 'on'
}

/**
 * Send one test message now, so the owner can see push work.
 * The status number comes back on a failure, so the owner can say what broke.
 */
export type TestResult = {
  state: 'sent' | 'none' | 'signed-out' | 'refused' | 'failed'
  status?: number
  /** The words the server sent, so the owner can read them on screen. */
  title?: string
  body?: string
  /** True when no date was due, so one sample date was used. */
  sample?: boolean
}

/** The kind of test words: the short test, a care date, or a pet day. */
export type TestKind = 'test' | 'care' | 'day'

export async function sendTestPush(kind: TestKind = 'test'): Promise<TestResult> {
  const post = (token: string) =>
    fetch('/api/push-test', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind }),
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

    if (!response.ok) return { state: 'failed', status: response.status }
    const body = await response.json().catch(() => null)
    if (typeof body?.sent !== 'number') return { state: 'failed', status: response.status }
    const words = {
      title: typeof body?.title === 'string' ? body.title : undefined,
      body: typeof body?.body === 'string' ? body.body : undefined,
      sample: body?.sample === true,
    }
    if (body.sent > 0) return { state: 'sent', ...words }
    if (typeof body?.failed === 'number' && body.failed > 0) {
      return {
        state: 'refused',
        status: typeof body?.lastStatus === 'number' ? body.lastStatus : 0,
        ...words,
      }
    }
    return { state: 'none', ...words }
  } catch {
    return { state: 'failed' }
  }
}

/** How many phones of this account the server has saved. Null means unknown. */
export async function savedPhones(): Promise<number | null> {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return null
    const response = await fetch('/api/push-test', {
      headers: { Authorization: 'Bearer ' + token },
    })
    if (!response.ok) return null
    const body = await response.json().catch(() => null)
    return typeof body?.saved === 'number' ? body.saved : null
  } catch {
    return null
  }
}

/** Drop the row, then let the phone forget the subscription. */
export async function disablePush(): Promise<PushResult> {
  const registration = await worker()
  if (!registration) return 'off'
  try {
    const sub = await registration.pushManager.getSubscription()
    if (!sub) return 'off'
    const userId = await accountId()
    if (userId) {
      await supabase.from('push_subs').delete().eq('user_id', userId).eq('endpoint', sub.endpoint)
    }
    await sub.unsubscribe()
    return 'off'
  } catch {
    return 'failed'
  }
}
