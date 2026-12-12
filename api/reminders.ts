/**
 * The daily reminder job. Vercel calls this once a day (see vercel.json).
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
import { dropDead, pushReady, sendPush, type PushSub } from './push-shared.js'

const WINDOW_DAYS = 7
const SCHEDULE_HOUR_UTC = 5 // keep in step with "0 5 * * *" in vercel.json
const APP_URL = 'https://www.petlyfe.co.za/app'

type Due = { key: string; pet: string; label: string; date: string }
type Row = { user_id: string; email: string }

const saToday = (): string =>
  new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10)

const addDays = (date: string, days: number): string => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

const pretty = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function dueFor(data: any, today: string, until: string): Due[] {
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
  }
  return items.slice(0, 12)
}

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
    '<p style="margin:18px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#4E554B;">You get this because reminders by email are on in your PetLyfe account. Turn them off in Account → Notifications.</p>' +
    '</td></tr>' +
    '<tr><td style="padding:14px 22px;background:#F8F1DF;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#4E554B;">PetLyfe Group (Pty) Ltd · Gauteng, South Africa</td></tr>' +
    '</table></td></tr></table></body></html>'
  )
}

const inScheduleHour = (now = new Date()): boolean => now.getUTCHours() === SCHEDULE_HOUR_UTC

export default async function handler(req: any, res: any) {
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
        const result = await sendPush(userPhones, {
          title: 'PetLyfe',
          body:
            items.length === 1
              ? pet + ': ' + items[0].label + ' is due ' + pretty(items[0].date)
              : pet + ': ' + items.length + ' dates are due in the next week',
          tag: 'care-' + today,
        })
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
