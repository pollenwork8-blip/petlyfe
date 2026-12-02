import { SESSION_KEY } from './storage'

const encoder = new TextEncoder()

const toHex = (bytes: Uint8Array): string =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')

export function newSalt(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return toHex(bytes)
}

/** Salted SHA-256. Enough to keep the password out of plain sight in local storage. */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(salt + ':' + password))
  return toHex(new Uint8Array(digest))
}

export const normaliseEmail = (email: string): string => email.trim().toLowerCase()

export const isEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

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
