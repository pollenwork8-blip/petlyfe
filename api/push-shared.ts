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

export type PushMessage = { title: string; body: string; tag?: string }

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
  const body = JSON.stringify({ ...message, url: './app' })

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
