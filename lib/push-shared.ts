/**
 * Sending one push message to the phones that asked for one.
 *
 * The keys live in Vercel → Project → Settings → Environment Variables:
 *   VAPID_PUBLIC_KEY    the public half, also served to the app
 *   VAPID_PRIVATE_KEY   the private half, server-side only
 *   VAPID_SUBJECT       contact for the push service, e.g. mailto:care@petlyfe.co.za
 *
 * A phone that uninstalled the app, or cleared its data, answers 404 or 410.
 * That subscription is then dropped from the table, so the list stays clean.
 */
import webpush from 'web-push'

export type PushSub = {
  id: number
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

export type PushMessage = { title: string; body: string; tag?: string; /** Page the push opens; defaults to the app. */ url?: string }

/** One care date that is due in the window. */
export type Due = { key: string; pet: string; label: string; date: string }

/** How many days ahead the daily job looks. Keep in step with api/reminders.ts. */
export const WINDOW_DAYS = 7

/** Today in South Africa, as yyyy-mm-dd. */
export const saToday = (): string =>
  new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10)

export const addDays = (date: string, days: number): string => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export const pretty = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** The care dates of one account that fall inside the window and are not done. */
export function dueFor(data: any, today: string, until: string): Due[] {
  const done = data && typeof data.done === 'object' && data.done ? data.done : {}
  const pets = Array.isArray(data?.pets) ? data.pets : []
  const items: Due[] = []

  for (const pet of pets) {
    const name = String(pet?.pet?.name || data?.pet?.name || 'Your pet')
    for (const vax of Array.isArray(pet?.vax) ? pet.vax : []) {
      const next = String(vax?.next || '')
      const key = 'v' + String(vax?.id ?? '') + '|' + next
      if (!next || next < today || next > until || done[key]) continue
      items.push({ key, pet: name, label: String(vax?.name || 'Vaccination'), date: next })
    }
    for (const rec of Array.isArray(pet?.rec) ? pet.rec : []) {
      const next = String(rec?.next || '')
      const key = 'r' + String(rec?.id ?? '') + '|' + next
      if (!next || next < today || next > until || done[key]) continue
      items.push({ key, pet: name, label: String(rec?.type || 'Care date'), date: next })
    }
    for (const appt of Array.isArray(pet?.appts) ? pet.appts : []) {
      const date = String(appt?.date || '')
      const key = 'a' + String(appt?.id ?? '') + '|' + date
      if (!date || date < today || date > until || done[key]) continue
      const vet = String(appt?.vet || '').trim()
      const time = String(appt?.time || '').trim()
      items.push({
        key,
        pet: name,
        label:
          'Vet appointment' + (vet ? ' · ' + vet : '') + (time ? ' at ' + time : ''),
        date,
      })
    }
  }
  return items.slice(0, 12)
}

/**
 * The words of the daily care-date push. The daily job and the test button both
 * call this, so the test shows the real wording.
 */
export function careMessage(items: Due[], today: string): PushMessage {
  const pet = items[0]?.pet || 'Your pet'
  return {
    title: 'PetLyfe',
    body:
      items.length === 1
        ? pet + ': ' + items[0].label + ' is due ' + pretty(items[0].date)
        : pet + ': ' + items.length + ' dates are due in the next week',
    tag: 'care-' + today,
  }
}

/** True when both keys are set, so a send can work. */
export function pushReady(): boolean {
  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) return false
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:care@petlyfe.co.za',
    publicKey,
    privateKey,
  )
  return true
}

/**
 * Send to every phone in the list. Returns the count sent, the dead rows, and
 * the count that the phone service refused, with the last status it gave.
 */
export async function sendPush(
  subs: PushSub[],
  message: PushMessage,
): Promise<{ sent: number; dead: number[]; failed: number; lastStatus: number }> {
  const dead: number[] = []
  let sent = 0
  let failed = 0
  let lastStatus = 0
  const body = JSON.stringify({ ...message, url: message.url || './app' })

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body,
      )
      sent++
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode ?? 0
      if (status === 404 || status === 410) {
        dead.push(sub.id)
      } else {
        failed++
        lastStatus = status
      }
    }
  }

  return { sent, dead, failed, lastStatus }
}

/** This file is a helper that Vercel also routes. The answer below is only a guard. */
export default function handler(_req: any, res: any) {
  res.status(404).json({ error: 'not found' })
}

/** Remove the rows of phones that no longer take a message. */
export async function dropDead(
  base: string,
  headers: Record<string, string>,
  dead: number[],
): Promise<void> {
  if (dead.length === 0) return
  await fetch(base + '/rest/v1/push_subs?id=in.(' + dead.join(',') + ')', {
    method: 'DELETE',
    headers,
  }).catch(() => undefined)
}
