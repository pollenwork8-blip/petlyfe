/**
 * One test message to the phones of the signed-in owner.
 *
 * The owner taps a test button on the Account screen and a push arrives in a
 * moment, so a phone can be checked without waiting for the daily jobs.
 *
 * Three kinds:
 *   test  "PetLyfe test" and a short line that push works.
 *   care  the words of the daily care-date message, taken from this account's
 *         own dates. When no date is due in the next week, one sample date is
 *         used and the answer says so.
 *   day   the words of the pet day message. When today is not a pet day, the
 *         next one on the list is used and the answer says so.
 *
 * The caller must send the access token from the app as a bearer token. The
 * server asks Supabase who that is, then sends only to that account's phones.
 * No other account can be reached with this route.
 *
 * GET with a token answers how many phones of that account are saved. GET
 * without a token answers only whether the keys can be read.
 *
 * Environment variables: the same SUPABASE_* and VAPID_* values as api/reminders.ts.
 */
import {
  WINDOW_DAYS,
  addDays,
  careMessage,
  dropDead,
  dueFor,
  pushReady,
  saToday,
  sendPush,
  type Due,
  type PushMessage,
  type PushSub,
} from '../lib/push-shared.js'
import { nextPetDay, petDayOn } from '../src/lib/petDays.js'

/** Which words the caller wants. A missing or odd name means the short test. */
function readKind(req: any): 'test' | 'care' | 'day' {
  let data: any = req.body
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      data = null
    }
  }
  if (data?.kind === 'care' || data?.kind === 'day') return data.kind
  return 'test'
}

/** The daily message for this account, or one sample date when none is due. */
async function carePreview(
  base: string,
  headers: Record<string, string>,
  userId: string,
): Promise<{ message: PushMessage; sample: boolean }> {
  const today = saToday()
  const until = addDays(today, WINDOW_DAYS)
  let data: any = null
  try {
    const found = await fetch(
      base + '/rest/v1/app_state?select=data&user_id=eq.' + encodeURIComponent(userId) + '&limit=1',
      { headers },
    )
    if (found.ok) {
      const rows = (await found.json()) as { data: any }[]
      data = rows[0]?.data ?? null
    }
  } catch {
    data = null
  }

  const real = dueFor(data, today, until)
  const sample = real.length === 0
  const items: Due[] = sample
    ? [
        {
          key: 'sample',
          pet: String(data?.pet?.name || data?.pets?.[0]?.pet?.name || 'Your pet'),
          label: 'Vaccination',
          date: addDays(today, 3),
        },
      ]
    : real

  // A test must not push the real message out of the notification tray.
  return { message: { ...careMessage(items, today), tag: 'care-test' }, sample }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  if (req.method === 'GET') {
    await answerSaved(req, res)
    return
  }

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

  let ready = false
  try {
    ready = pushReady()
  } catch (error) {
    console.error('push-test keys', String((error as Error)?.message ?? error))
    res.status(503).json({ error: 'push keys are not valid' })
    return
  }
  if (!ready) {
    res.status(503).json({ error: 'push is not set up yet' })
    return
  }

  const kind = readKind(req)
  const headers = { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' }

  try {
    // Who is asking? Supabase checks the token and names the account.
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + token },
    })
    if (!who.ok) {
      console.error('push-test token', who.status)
      res.status(401).json({ error: 'sign in first' })
      return
    }
    const user = (await who.json()) as { id?: string }
    if (!user?.id) {
      res.status(401).json({ error: 'sign in first' })
      return
    }

    // Push messages are part of PetLyfe Care.
    const planRes = await fetch(
      url +
        '/rest/v1/plus_subs?user_id=eq.' +
        encodeURIComponent(user.id) +
        '&until=gt.' +
        encodeURIComponent(new Date().toISOString()) +
        '&select=user_id&limit=1',
      { headers },
    )
    const planRows = planRes.ok ? await planRes.json().catch(() => []) : []
    if (!Array.isArray(planRows) || planRows.length === 0) {
      res.status(403).json({ error: 'PetLyfe Care is needed for push' })
      return
    }

    let message: PushMessage = { title: 'PetLyfe test', body: 'Push works on this phone.', tag: 'test' }
    let sample = false
    if (kind === 'care') {
      const preview = await carePreview(url, headers, user.id)
      message = preview.message
      sample = preview.sample
    }
    if (kind === 'day') {
      const today = saToday()
      const here = petDayOn(today)
      const day = here ?? nextPetDay(today)?.day
      if (day) {
        // A test must not replace the real message in the tray.
        message = { title: 'PetLyfe', body: day.name + '. ' + day.line, tag: 'day-test' }
        sample = !here
      }
    }

    const reply = {
      ok: true,
      kind,
      title: message.title,
      body: message.body,
      sample,
      sent: 0,
      dropped: 0,
      failed: 0,
      lastStatus: 0,
    }

    const found = await fetch(
      url +
        '/rest/v1/push_subs?select=id,user_id,endpoint,p256dh,auth&user_id=eq.' +
        encodeURIComponent(user.id),
      { headers },
    )
    if (!found.ok) {
      console.error('push-test read', found.status)
      res.status(502).json({ error: 'could not read push phones', status: found.status })
      return
    }
    const subs = (await found.json()) as PushSub[]
    if (subs.length === 0) {
      res.status(200).json(reply)
      return
    }

    const result = await sendPush(subs, message)
    await dropDead(url, headers, result.dead)
    console.log('push-test', kind, 'sent', result.sent, 'failed', result.failed, 'last', result.lastStatus)
    res.status(200).json({
      ...reply,
      sent: result.sent,
      dropped: result.dead.length,
      failed: result.failed,
      lastStatus: result.lastStatus,
    })
  } catch (error) {
    console.error('push-test error', String((error as Error)?.message ?? error))
    res.status(500).json({ error: String((error as Error)?.message ?? error) })
  }
}

/**
 * How many phones are saved for the caller. It names no key and no address, so
 * the owner can read it on the Account screen. Without a token it answers only
 * whether the keys can be read.
 */
async function answerSaved(req: any, res: any) {
  let ready = false
  let problem = ''
  try {
    ready = pushReady()
  } catch (error) {
    problem = String((error as Error)?.message ?? error)
  }

  const url = process.env.SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  const anon = process.env.SUPABASE_ANON_KEY
  const header = String(req.headers?.authorization ?? '')
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''

  if (!token || !url || !service || !anon) {
    res.status(200).json({ ok: true, ready, problem: ready ? '' : problem || 'keys not set', saved: null })
    return
  }

  try {
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + token },
    })
    if (!who.ok) {
      res.status(200).json({ ok: true, ready, saved: null })
      return
    }
    const user = (await who.json()) as { id?: string }
    if (!user?.id) {
      res.status(200).json({ ok: true, ready, saved: null })
      return
    }

    const found = await fetch(
      url + '/rest/v1/push_subs?select=id&user_id=eq.' + encodeURIComponent(user.id),
      { headers: { apikey: service, Authorization: 'Bearer ' + service } },
    )
    if (!found.ok) {
      res.status(200).json({ ok: true, ready, saved: null })
      return
    }
    const rows = (await found.json()) as { id: number }[]
    res.status(200).json({ ok: true, ready, saved: rows.length })
  } catch (error) {
    console.error('push-test count', String((error as Error)?.message ?? error))
    res.status(200).json({ ok: true, ready, saved: null })
  }
}
