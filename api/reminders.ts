/**
 * The scheduled jobs. Vercel calls this path three times (see vercel.json).
 *
 * The 05:00 UTC run sends the care reminders. The 06:00 UTC run sends the
 * popular pet day. The Sunday 14:00 UTC run asks for the week's plan. Each cron
 * request carries its schedule in the x-vercel-cron-schedule header, and the
 * run that matches a schedule takes that job. All three jobs sit in one
 * function because the plan allows twelve serverless functions, and this keeps
 * the count at twelve.
 *
 * It reads every account that switched email reminders on, works out which
 * dates are due in the next week, and sends one short email per account. A
 * record is written before the mail goes out, so a retry cannot send the same
 * reminder twice on the same day.
 *
 * The same run also sends a push message to every phone that switched push on,
 * so a reminder arrives without an email address and with the app closed.
 *
 * Environment variables (set in Vercel → Project → Settings → Environment Variables):
 *   SUPABASE_URL                the project URL
 *   SUPABASE_SERVICE_ROLE_KEY   service role key, server-side only
 *   RESEND_API_KEY              Resend key
 *   REMINDER_FROM               e.g. "PetLyfe <care@petlyfe.co.za>" (verified domain)
 *   VAPID_PUBLIC_KEY            public push key
 *   VAPID_PRIVATE_KEY           private push key
 *   VAPID_SUBJECT               contact for the push service
 *   CRON_SECRET                 optional; Vercel sends it as a bearer token
 *
 * Safety: if CRON_SECRET is not set, the job only runs during the scheduled
 * hour in UTC, so a call at any other time is refused. Vercel Hobby fires a
 * daily cron at some point inside that hour, so the real run still works.
 */
import { petDayOn } from '../src/lib/petDays.js'
import {
  WINDOW_DAYS,
  addDays,
  careMessage,
  dropDead,
  dueFor,
  pretty,
  pushReady,
  saToday,
  sendPush,
  type Due,
  type PushSub,
} from '../lib/push-shared.js'

const SCHEDULE_HOUR_UTC = 5 // keep in step with "0 5 * * *" in vercel.json
const DAY_SCHEDULE = '0 6 * * *' // the pet day run, also in vercel.json
const DAY_HOUR_UTC = 6 // 08:00 in South Africa
const WEEK_SCHEDULE = '0 14 * * 0' // the Sunday plan run, also in vercel.json
const WEEK_HOUR_UTC = 14 // 16:00 in South Africa
const APP_URL = 'https://www.petlyfe.co.za/app'

/** True while the account has PetLyfe Care (free first 3 months or a paid month). */
async function careSet(url: string, headers: Record<string, string>): Promise<Set<string> | null> {
  try {
    const response = await fetch(
      url +
        '/rest/v1/plus_subs?select=user_id&until=gt.' +
        encodeURIComponent(new Date().toISOString()) +
        '&limit=2000',
      { headers },
    )
    if (!response.ok) return null
    const rows = (await response.json()) as { user_id?: unknown }[]
    return new Set(
      (Array.isArray(rows) ? rows : [])
        .map((row) => String(row?.user_id ?? ''))
        .filter(Boolean),
    )
  } catch {
    return null
  }
}

type Row = { user_id: string; email: string }

const esc = (value: string): string =>
  value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

function emailHtml(items: Due[]): string {
  const rows = items
    .map(
      (item) =>
        '<tr><td style="padding:8px 0;border-bottom:1px solid #E8DCC4;font-size:14px;color:#292D29;font-family:Arial,Helvetica,sans-serif;">' +
        '<strong>' +
        esc(item.pet) +
        '</strong> · ' +
        esc(item.label) +
        '</td><td style="padding:8px 0;border-bottom:1px solid #E8DCC4;text-align:right;font-size:13px;color:#145C42;white-space:nowrap;font-family:Arial,Helvetica,sans-serif;">' +
        pretty(item.date) +
        '</td></tr>',
    )
    .join('')

  return (
    '<!doctype html><html><body style="margin:0;background:#FBF4E4;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF4E4;padding:24px 12px;">' +
    '<tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFDF8;border-radius:16px;overflow:hidden;border:1px solid #E8DCC4;">' +
    '<tr><td style="background:#145C42;padding:18px 22px;color:#FFFDF8;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;">PetLyfe</td></tr>' +
    '<tr><td style="padding:22px;">' +
    '<p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#4E554B;">Coming up</p>' +
    '<h1 style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:20px;color:#292D29;">A date is due in the next week</h1>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' +
    rows +
    '</table>' +
    '<p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#4E554B;">Open the app to mark one done, or to change a date. Tick a reminder done and it stops until a new date is added.</p>' +
    '<p style="margin:16px 0 0;"><a href="' +
    APP_URL +
    '" style="display:inline-block;background:#145C42;color:#FFFDF8;text-decoration:none;padding:11px 18px;border-radius:10px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;">Open PetLyfe</a></p>' +
    '<p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#4E554B;">You get this because email reminders are on and PetLyfe Care is active. Turn them off in Account → Notifications.</p>' +
    '</td></tr>' +
    '<tr><td style="padding:14px 22px;background:#F8F1DF;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#4E554B;">PetLyfe Group (Pty) Ltd · Gauteng, South Africa</td></tr>' +
    '</table></td></tr></table></body></html>'
  )
}

const inScheduleHour = (now = new Date()): boolean => now.getUTCHours() === SCHEDULE_HOUR_UTC

export default async function handler(req: any, res: any) {
  const schedule = String(req.headers?.['x-vercel-cron-schedule'] ?? '')
  if (schedule === DAY_SCHEDULE) {
    await petDayRun(req, res)
    return
  }
  if (schedule === WEEK_SCHEDULE) {
    await weekRun(req, res)
    return
  }
  await reminderRun(req, res)
}

/** The care reminders: the email and the push for the dates due this week. */
async function reminderRun(req: any, res: any) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    if (req.headers?.authorization !== 'Bearer ' + secret) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
  } else if (!inScheduleHour()) {
    // No secret set, so the URL is public. Only the scheduled hour may run the
    // job. The worst a caller can do is start the normal daily run early in an
    // hour when it runs anyway; a reminder is still mailed at most once a day.
    res.status(401).json({
      error: 'not the scheduled time',
      schedule: '0 5 * * * UTC',
      hint: 'Set CRON_SECRET to allow a call at any time.',
    })
    return
  }

  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  const resend = process.env.RESEND_API_KEY
  const from = process.env.REMINDER_FROM
  const missing = [
    !url && 'SUPABASE_URL',
    !key && 'SUPABASE_SERVICE_ROLE_KEY',
    !resend && 'RESEND_API_KEY',
    !from && 'REMINDER_FROM',
  ].filter(Boolean)
  if (missing.length) {
    res.status(500).json({ error: 'missing environment variables', missing })
    return
  }

  const headers = { apikey: key as string, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  const today = saToday()
  const until = addDays(today, WINDOW_DAYS)
  const report = { checked: 0, mailed: 0, pushed: 0, skipped: 0, failed: 0 }

  try {
    const prefs = await fetch(
      (url as string) + '/rest/v1/reminder_prefs?select=user_id,email&enabled=is.true&limit=500',
      { headers },
    )
    if (!prefs.ok) {
      res.status(502).json({ error: 'could not read reminder settings', status: prefs.status })
      return
    }
    const accounts = (await prefs.json()) as Row[]
    const mailTo = new Map(accounts.map((row) => [row.user_id, row.email || '']))

    // Email reminders and push are both PetLyfe Care features. A failed read
    // sends nothing, and the next daily run tries again.
    const plans = await fetch(
      (url as string) +
        '/rest/v1/plus_subs?select=user_id&until=gt.' +
        encodeURIComponent(new Date().toISOString()) +
        '&limit=2000',
      { headers },
    )
    if (!plans.ok) {
      res.status(502).json({ error: 'could not read the paid plans', status: plans.status })
      return
    }
    const plus = new Set(((await plans.json()) as { user_id: string }[]).map((row) => row.user_id))

    // The phones that asked for a push, grouped by account. One run covers both
    // the email and the push, and a date is still mailed or pushed once a day.
    const subRes = await fetch(
      (url as string) + '/rest/v1/push_subs?select=id,user_id,endpoint,p256dh,auth&limit=2000',
      { headers },
    )
    const subs = subRes.ok ? ((await subRes.json()) as PushSub[]) : []
    const phones = new Map<string, PushSub[]>()
    for (const sub of subs) {
      const list = phones.get(sub.user_id) ?? []
      list.push(sub)
      phones.set(sub.user_id, list)
    }
    const canPush = pushReady() && subs.length > 0
    const dead: number[] = []
    const users = [...new Set([...mailTo.keys(), ...phones.keys()])]

    for (const userId of users) {
      report.checked++
      // Email and push are both part of PetLyfe Care.
      if (!plus.has(userId)) continue
      const stateRes = await fetch(
        (url as string) +
          '/rest/v1/app_state?select=data&user_id=eq.' +
          encodeURIComponent(userId) +
          '&limit=1',
        { headers },
      )
      if (!stateRes.ok) {
        report.failed++
        continue
      }
      const rows = (await stateRes.json()) as { data: any }[]
      const items = dueFor(rows[0]?.data, today, until)
      if (items.length === 0) continue

      const to = mailTo.get(userId) ?? ''
      const userPhones = phones.get(userId) ?? []
      // Nothing to send to on this account: do not claim the date as sent.
      if (!to && !(canPush && userPhones.length > 0)) continue

      const claim = await fetch((url as string) + '/rest/v1/reminder_sends?on_conflict=user_id,item_key,sent_on', {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(
          items.map((item) => ({ user_id: userId, item_key: item.key, sent_on: today })),
        ),
      })
      if (!claim.ok) {
        report.failed++
        continue
      }
      const fresh = (await claim.json()) as unknown[]
      if (!Array.isArray(fresh) || fresh.length === 0) {
        report.skipped++
        continue
      }

      const pet = items[0].pet
      const subject =
        pet + ': ' + (items.length === 1 ? 'a date is due soon' : items.length + ' dates are due soon')

      // The email and the push are separate: an account can want one or both.
      // Both need PetLyfe Care.
      if (to) {
        const sent = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + resend, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from, to, subject, html: emailHtml(items) }),
        })
        if (sent.ok) report.mailed++
        else {
          report.failed++
          console.error('resend failed', sent.status, await sent.text())
        }
      }

      if (canPush && userPhones.length > 0) {
        const result = await sendPush(userPhones, careMessage(items, today))
        report.pushed += result.sent
        dead.push(...result.dead)
      }
    }

    await dropDead(url as string, headers, dead)

    res.status(200).json({ ok: true, today, window: until, ...report })
  } catch (error) {
    res.status(500).json({ error: String(error) })
  }
}

/**
 * The Sunday plan job: one push at 16:00 in South Africa, asking the owner to
 * set up the week ahead. A row in reminder_sends claims the day for each
 * account, so a retry cannot send it twice.
 */
async function weekRun(req: any, res: any) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    if (req.headers?.authorization !== 'Bearer ' + secret) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
  } else if (new Date().getUTCHours() !== WEEK_HOUR_UTC) {
    // No secret set, so the URL is public. Only the scheduled hour may run it.
    res.status(401).json({
      error: 'not the scheduled time',
      schedule: WEEK_SCHEDULE + ' UTC',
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
  const headers = {
    apikey: key as string,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json',
  }
  const report = { today, phones: 0, pushed: 0, skipped: 0, failed: 0 }
  const dead: number[] = []
  const plus = await careSet(url as string, headers)
  if (!plus) {
    res.status(502).json({ error: 'could not read the paid plans' })
    return
  }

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
      if (!plus.has(userId)) {
        report.skipped++
        continue
      }
      const claim = await fetch(
        (url as string) + '/rest/v1/reminder_sends?on_conflict=user_id,item_key,sent_on',
        {
          method: 'POST',
          headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=representation' },
          body: JSON.stringify([{ user_id: userId, item_key: 'week|' + today, sent_on: today }]),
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

      // The pet's name makes the message read as this owner's own plan.
      const stateRes = await fetch(
        (url as string) +
          '/rest/v1/app_state?select=data&user_id=eq.' +
          encodeURIComponent(userId) +
          '&limit=1',
        { headers },
      )
      const rows = stateRes.ok ? ((await stateRes.json()) as { data: any }[]) : []
      const pet = String(rows[0]?.data?.pet?.name || '').trim()

      const result = await sendPush(userPhones, {
        title: 'PetLyfe',
        body: pet
          ? 'Set up next week for ' + pet + '. Open the app and add the week’s tasks.'
          : 'Set up next week. Open the app and add the week’s tasks.',
        tag: 'week-' + today,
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

/**
 * The pet day job: one short push on a popular dog or cat day, and nothing on
 * any other day. A row in reminder_sends claims the day for each account, so a
 * retry, or a second call on the same day, cannot send it twice.
 */
async function petDayRun(req: any, res: any) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    if (req.headers?.authorization !== 'Bearer ' + secret) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
  } else if (new Date().getUTCHours() !== DAY_HOUR_UTC) {
    // No secret set, so the URL is public. Only the scheduled hour may run it.
    res.status(401).json({
      error: 'not the scheduled time',
      schedule: DAY_SCHEDULE + ' UTC',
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
  const plus = await careSet(url as string, headers)
  if (!plus) {
    res.status(502).json({ error: 'could not read the paid plans' })
    return
  }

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
      if (!plus.has(userId)) {
        report.skipped++
        continue
      }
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
