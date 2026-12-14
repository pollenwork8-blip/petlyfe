/**
 * The pet day push.
 *
 * Vercel calls this once a day (see vercel.json), at 08:00 in South Africa. It
 * looks up the popular dog and cat days in src/lib/petDays.ts, and sends one
 * short message to every phone that turned push on. A day that is not on the
 * list sends nothing.
 *
 * A row in reminder_sends marks the day as sent for that account, so a retry,
 * or a second call on the same day, cannot send it twice.
 *
 * Environment variables: the same SUPABASE_* and VAPID_* values as api/reminders.ts,
 * plus CRON_SECRET, which Vercel sends as a bearer token.
 */
import { petDayOn } from '../src/lib/petDays.js'
import { dropDead, pushReady, saToday, sendPush, type PushSub } from './push-shared.js'

const SCHEDULE_HOUR_UTC = 6 // 08:00 in South Africa; keep in step with vercel.json

export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    if (req.headers?.authorization !== 'Bearer ' + secret) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
  } else if (new Date().getUTCHours() !== SCHEDULE_HOUR_UTC) {
    // No secret set, so the URL is public. Only the scheduled hour may run it.
    res.status(401).json({
      error: 'not the scheduled time',
      schedule: '0 6 * * * UTC',
      hint: 'Set CRON_SECRET to allow a call at any time.',
    })
    return
  }

  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  const missing = [!url && 'SUPABASE_URL', !key && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean)
  if (missing.length) {
    res.status(500).json({ error: 'missing environment variables', missing })
    return
  }
  if (!pushReady()) {
    res.status(500).json({
      error: 'missing environment variables',
      missing: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'],
    })
    return
  }

  const today = saToday()
  const day = petDayOn(today)
  if (!day) {
    res.status(200).json({ ok: true, today, day: null, phones: 0, pushed: 0, skipped: 0, failed: 0 })
    return
  }

  const headers = {
    apikey: key as string,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json',
  }
  const report = { today, day: day.name, phones: 0, pushed: 0, skipped: 0, failed: 0 }
  const dead: number[] = []

  try {
    const subRes = await fetch(
      (url as string) + '/rest/v1/push_subs?select=id,user_id,endpoint,p256dh,auth&limit=2000',
      { headers },
    )
    if (!subRes.ok) {
      res.status(502).json({ error: 'could not read push phones', status: subRes.status })
      return
    }
    const subs = (await subRes.json()) as PushSub[]
    report.phones = subs.length
    const phones = new Map<string, PushSub[]>()
    for (const sub of subs) {
      const list = phones.get(sub.user_id) ?? []
      list.push(sub)
      phones.set(sub.user_id, list)
    }

    for (const [userId, userPhones] of phones) {
      const claim = await fetch(
        (url as string) + '/rest/v1/reminder_sends?on_conflict=user_id,item_key,sent_on',
        {
          method: 'POST',
          headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=representation' },
          body: JSON.stringify([{ user_id: userId, item_key: 'day|' + today, sent_on: today }]),
        },
      )
      if (!claim.ok) {
        report.failed++
        continue
      }
      const fresh = (await claim.json()) as unknown[]
      if (!Array.isArray(fresh) || fresh.length === 0) {
        report.skipped++
        continue
      }

      const result = await sendPush(userPhones, {
        title: 'PetLyfe',
        body: day.name + '. ' + day.line,
        tag: 'day-' + today,
      })
      report.pushed += result.sent
      dead.push(...result.dead)
    }

    await dropDead(url as string, headers, dead)
    res.status(200).json({ ok: true, ...report })
  } catch (error) {
    res.status(500).json({ error: String(error) })
  }
}
