/**
 * One test message to the phones of the signed-in owner.
 *
 * The owner taps "Send a test message" on the Account screen and a push arrives
 * in a moment, so a phone can be checked without waiting for the daily jobs.
 *
 * The caller must send the access token from the app as a bearer token. The
 * server asks Supabase who that is, then sends only to that account's phones.
 * No other account can be reached with this route.
 *
 * Environment variables: the same SUPABASE_* and VAPID_* values as api/reminders.ts.
 */
import { dropDead, pushReady, sendPush, type PushSub } from './push-shared.js'

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const url = process.env.SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  const anon = process.env.SUPABASE_ANON_KEY
  if (!url || !service || !anon) {
    res.status(500).json({ error: 'missing environment variables' })
    return
  }

  const header = String(req.headers?.authorization ?? '')
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) {
    res.status(401).json({ error: 'sign in first' })
    return
  }

  if (!pushReady()) {
    res.status(503).json({ error: 'push is not set up yet' })
    return
  }

  const headers = { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' }

  try {
    // Who is asking? Supabase checks the token and names the account.
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + token },
    })
    if (!who.ok) {
      res.status(401).json({ error: 'sign in first' })
      return
    }
    const user = (await who.json()) as { id?: string }
    if (!user?.id) {
      res.status(401).json({ error: 'sign in first' })
      return
    }

    const found = await fetch(
      url +
        '/rest/v1/push_subs?select=id,user_id,endpoint,p256dh,auth&user_id=eq.' +
        encodeURIComponent(user.id),
      { headers },
    )
    if (!found.ok) {
      res.status(502).json({ error: 'could not read push phones', status: found.status })
      return
    }
    const subs = (await found.json()) as PushSub[]
    if (subs.length === 0) {
      res.status(200).json({ ok: true, sent: 0 })
      return
    }

    const result = await sendPush(subs, {
      title: 'PetLyfe test',
      body: 'Push works on this phone.',
      tag: 'test',
    })
    await dropDead(url, headers, result.dead)
    res.status(200).json({ ok: true, sent: result.sent, dropped: result.dead.length })
  } catch (error) {
    res.status(500).json({ error: String(error) })
  }
}
