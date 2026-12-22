import { supabase } from './supabase'
import { SESSION_KEY } from './storage'

const encoder = new TextEncoder()

const toHex = (bytes: Uint8Array): string =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')

export function newSalt(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return toHex(bytes)
}

/**
 * Salted SHA-256. The cloud account is the real password store now; this copy
 * is only checked when the app is opened without a signal.
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(salt + ':' + password))
  return toHex(new Uint8Array(digest))
}

/**
 * Where the app itself lives. The site root is the marketing homepage, so a
 * link that came back to the origin would land there and leave its session
 * unused; every sign-in, confirmation and reset link has to return to /app.
 */
const appUrl = (): string => `${window.location.origin}/app`

export const normaliseEmail = (email: string): string => email.trim().toLowerCase()

export const isEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

/**
 * The signed-in account's email, mirrored locally so a reload opens the same
 * screen at once while the cloud session is checked in the background.
 */
export function readSession(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

export function writeSession(email: string | null): void {
  try {
    if (email) localStorage.setItem(SESSION_KEY, email)
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* storage unavailable: session lasts for this page view */
  }
}

/** Returned when the request never reached Supabase, so the local check applies. */
export const OFFLINE = 'offline'

export type CloudOutcome =
  | { ok: true; needsConfirmation?: boolean }
  | { ok: false; message: string; offline?: boolean }

function failed(error: { message?: string; status?: number; code?: string } | null): CloudOutcome {
  const message = error?.message ?? ''
  const code = (error?.code ?? '').toLowerCase()
  const status = error?.status ?? 0

  // The request never got an answer, so the form falls back to the copy on this device.
  if (status === 0 || /failed to fetch|networkerror|load failed|timed out/i.test(message)) {
    return { ok: false, message: OFFLINE, offline: true }
  }

  // New accounts are switched off at the project, or email sign-in as a whole.
  if (code === 'signup_disabled' || /signups? (not allowed|disabled|closed|are disabled)/i.test(message)) {
    return { ok: false, message: 'New sign-ups are closed just now. Try again later.' }
  }
  if (
    code === 'email_provider_disabled' ||
    code === 'provider_disabled' ||
    /email logins? (are|is) (disabled|not enabled)|provider is not enabled/i.test(message)
  ) {
    return { ok: false, message: 'Email sign-in is turned off just now. Try again later.' }
  }

  // Supabase's per-address cooldown reads "For security purposes, you can only
  // request this after 58 seconds" — name the wait instead of hiding it.
  const wait = message.match(/request this after\s+(\d+)\s+seconds?/i)
  if (wait) {
    return { ok: false, message: `Too many attempts just now. Wait ${wait[1]} seconds, then try again.` }
  }
  if (
    status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    code === 'over_sms_send_rate_limit' ||
    /for security purposes|rate limit|too many|email rate/i.test(message)
  ) {
    return { ok: false, message: 'Too many attempts just now. Wait a minute, then try again.' }
  }

  if (/invalid login credentials/i.test(message) || code === 'invalid_credentials') {
    return { ok: false, message: 'That email and password do not match.' }
  }
  if (/email not confirmed/i.test(message) || code === 'email_not_confirmed') {
    return {
      ok: false,
      message: 'Confirm your email first — open the link we sent you, then sign in.',
    }
  }
  if (
    /already registered|already been registered|already exists/i.test(message) ||
    code === 'user_already_exists' ||
    code === 'email_exists'
  ) {
    return { ok: false, message: 'That email already has an account. Sign in instead.' }
  }
  if (/weak password|password is too weak|password should|password must/i.test(message) || code === 'weak_password') {
    return { ok: false, message: 'That password is too weak. Use a stronger password.' }
  }
  if (
    /invalid.*email|email.*invalid|unable to validate email/i.test(message) ||
    code === 'email_address_invalid'
  ) {
    return { ok: false, message: 'Enter a valid email address.' }
  }
  if (/banned/i.test(message) || code === 'user_banned') {
    return { ok: false, message: 'This account is blocked. Contact PetLyfe for help.' }
  }
  if (/error sending|failed to send|smtp|mailer/i.test(message)) {
    return { ok: false, message: 'The email could not be sent just now. Try again in a minute.' }
  }

  // Supabase answered, so this is not a connection problem. Do not blame the connection.
  if (status >= 500) {
    return { ok: false, message: 'PetLyfe had a problem just now. Try again in a minute.' }
  }
  if (status >= 400) {
    // A refusal we have no friendly wording for: show what Supabase said.
    const reason = message.trim().replace(/[.!?]+$/, '')
    return {
      ok: false,
      message: reason
        ? `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`
        : 'PetLyfe could not do that just now. Try again in a minute.',
    }
  }
  return { ok: false, message: 'PetLyfe could not be reached. Check your connection and try again.' }
}

/** The account behind the cloud session, if this browser holds one. */
export async function cloudUser(): Promise<{ email: string; name: string } | null> {
  try {
    const { data } = await supabase.auth.getSession()
    const user = data.session?.user
    if (!user?.email) return null
    const name = user.user_metadata?.name
    return { email: normaliseEmail(user.email), name: typeof name === 'string' ? name : '' }
  } catch {
    return null
  }
}

/**
 * A confirmation or reset link signs the account in at Supabase before the app
 * sees the page. Both carry their tokens in the address bar, so the app can
 * open on the account instead of asking for the password again.
 */
export function isRecoveryLink(): boolean {
  const parts = [window.location.hash.replace(/^#/, ''), window.location.search.replace(/^\?/, '')]
  return parts.some((part) => new URLSearchParams(part).get('type') === 'recovery')
}

/**
 * True when the page carries the result of an emailed confirmation, reset or
 * email change link. A mail app always opens a browser, so the install gate
 * lets these links through once: the link has to finish somewhere.
 */
export function emailLink(): boolean {
  const parts = [window.location.hash.replace(/^#/, ''), window.location.search.replace(/^\?/, '')]
  const keys = ['access_token', 'refresh_token', 'code', 'token_hash']
  return parts.some((part) => {
    const params = new URLSearchParams(part)
    return keys.some((key) => params.has(key))
  })
}

/** An expired or already-used link reports itself in the address bar too. */
export function linkError(): string | null {
  const parts = [window.location.hash.replace(/^#/, ''), window.location.search.replace(/^\?/, '')]
  const description = parts
    .map((part) => new URLSearchParams(part).get('error_description'))
    .find((value): value is string => Boolean(value))
  if (!description) return null
  const text = description.replace(/\+/g, ' ')
  if (/expired|invalid/i.test(text)) {
    return 'That link has expired. Request a new one and open it soon after it arrives.'
  }
  return 'That link could not be used. Request a new one from the sign-in screen.'
}

/** The values a link leaves behind, in the hash or in the query. */
const LINK_PARAMS = [
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'type',
  'provider_token',
  'provider_refresh_token',
  'code',
  'error',
  'error_code',
  'error_description',
]

/**
 * Drop the tokens a link left in the address bar once they are in use, so a
 * reload cannot replay them and a copied address carries no session.
 */
export function clearAuthHash(): void {
  let url: URL
  try {
    url = new URL(window.location.href)
  } catch {
    return
  }
  const hadHash = Boolean(url.hash)
  if (hadHash) url.hash = ''
  let hadParam = false
  for (const key of LINK_PARAMS) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key)
      hadParam = true
    }
  }
  if (!hadHash && !hadParam) return
  try {
    history.replaceState(null, '', url.pathname + url.search)
  } catch {
    /* history unavailable: the app still works, the tokens just stay in the URL */
  }
}

/**
 * Ask the server to send the welcome mail for the account that was just made.
 * The session token proves whose address it is. This runs in the background:
 * a mail that fails must never undo a sign-up.
 */
function requestWelcome(accessToken: string): void {
  if (!accessToken) return
  void fetch('/api/welcome', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken },
    keepalive: true,
  }).catch(() => undefined)
}

/** Create the account, or report that the confirmation email has to be opened first. */
export async function cloudSignUp(
  email: string,
  password: string,
  name: string,
): Promise<CloudOutcome> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      // The link has to come back to this app, not to the Supabase project page.
      emailRedirectTo: appUrl(),
    },
  })
  if (error) return failed(error)
  // With email confirmation off, sign-up returns a session at once. That
  // session is the proof the server needs to send the welcome mail.
  if (data.session?.access_token) requestWelcome(data.session.access_token)
  return data.session ? { ok: true } : { ok: true, needsConfirmation: true }
}

export async function cloudSignIn(email: string, password: string): Promise<CloudOutcome> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return failed(error)
  return { ok: true }
}

export async function cloudSignOut(): Promise<void> {
  try {
    // Local scope clears this device first, so a slow or missing network never
    // leaves the account signed in on the next launch.
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    /* already signed out, or offline: the local session is cleared either way */
  }
}

/**
 * Drop the cloud session saved on this device at once, without waiting for the
 * network. Sign-out and reset use it so a reload cannot restore the account.
 */
export function clearCloudSession(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (key && key.startsWith('sb-') && key.includes('-auth-token')) {
        localStorage.removeItem(key)
      }
    }
  } catch {
    /* storage unavailable: the reload still signs out this page */
  }
}

/** Set the password on the account a recovery link signed in. */
export async function cloudSetPassword(password: string): Promise<CloudOutcome> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return failed(error)
  return { ok: true }
}

/**
 * A reset link by email. The form used to rewrite the local hash; a password
 * that works on every device has to be changed at the account, not on one.
 */
export async function cloudResetPassword(email: string): Promise<CloudOutcome> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: appUrl(),
  })
  if (error) return failed(error)
  return { ok: true }
}
