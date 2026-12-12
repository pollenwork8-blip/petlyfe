/**
 * The evening nudge for the toggle buttons.
 *
 * Vercel calls this once a day (see vercel.json), at 18:00 in South Africa. It
 * reads every account with a phone that takes a push, works out which of the
 * buttons the owner counts for the day are still open, and sends one short
 * message. A day with every button logged sends nothing.
 *
 * Environment variables: the same SUPABASE_* and VAPID_* values as api/reminders.ts,
 * plus CRON_SECRET, which Vercel sends as a bearer token.
 */
import { dropDead, pushReady, sendPush, type PushSub } from './push-shared.js'

const SCHEDULE_HOUR_UTC = 16 // 18:00 in South Africa; keep in step with vercel.json

/** The three default buttons, with the name each is stored under. */
const DEFAULTS = [
  { what: 'Fed', label: 'Fed' },
  { what: 'Medication given', label: 'Meds' },
  { what: 'Walked', label: 'Walked' },
]

/** Midnight today in South Africa, as milliseconds since 1970. */
const startOfToday = (now = new Date()): number => {
  const sast = new Date(now.getTime() + 2 * 60 * 60 * 1000)
  return Date.UTC(sast.getUTCFullYear(), sast.getUTCMonth(), sast.getUTCDate()) - 2 * 60 * 60 * 1000
}

const theDay = (now = new Date()): string =>
  new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10)

type Button = { what: string; label: string }

/** The buttons the owner counts for today, the same rule the app uses. */
function countingButtons(data: any): Button[] {
  const acct = data?.acct ?? {}
  const hidden: string[] = Array.isArray(acct.tapHidden) ? acct.tapHidden : []
  const off: string[] = Array.isArray(acct.dailyOff) ? acct.dailyOff : []
  const edits: Record<string, { label?: string }> = acct.tapEdits ?? {}
  const own: Button[] = Array.isArray(acct.logKinds) ? acct.logKinds : []

  return [
    ...DEFAULTS.filter((kind) => !hidden.includes(kind.what)).map((kind) => ({
      what: kind.what,
      label: edits[kind.what]?.label || kind.label,
    })),
    ...own.map((kind) => ({ what: String(kind.what ?? ''), label: String(kind.label ?? kind.what ?? '') })),
  ].filter((kind) => kind.what && !off.includes(kind.what))
}

/** The labels of the counting buttons with no entry since midnight. */
function stillOpen(data: any, since: number): string[] {
  const buttons = countingButtons(data)
  const log = Array.isArray(data?.log) ? data.log : []
  const done = new Set(
    log
      .filter((entry: any) => Date.parse(String(entry?.t ?? '')) >= since)
      .map((entry: any) => String(entry?.what ?? '')),
  )
  return buttons.filter((button) => !done.has(button.what)).map((button) => button.label)
}

export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    if (req.headers?.authorization !== 'Bearer ' + secret) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
  } else if (new Date().getUTCHours() !== SCHEDULE_HOUR_UTC) {
    res.status(401).json({
      error: 'not the scheduled time',
      schedule: '0 16 * * * UTC',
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
    res.status(500).json({ error: 'missing environment variables', missing: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'] })
    return
  }

  const headers = { apikey: key as string, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  const since = startOfToday()
  const today = theDay()
  const report = { phones: 0, pushed: 0, skipped: 0, failed: 0 }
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
    const phones = new Map<string, PushSub[]>()
    for (const sub of subs) {
      const list = phones.get(sub.user_id) ?? []
      list.push(sub)
      phones.set(sub.user_id, list)
    }
    report.phones = subs.length

    for (const [userId, userPhones] of phones) {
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
      const open = stillOpen(rows[0]?.data, since)
      if (open.length === 0) {
        report.skipped++
        continue
      }

      const shown = open.slice(0, 3).join(', ')
      const more = open.length > 3 ? ' and ' + (open.length - 3) + ' more' : ''
      const result = await sendPush(userPhones, {
        title: 'Today’s log',
        body: 'Still to log: ' + shown + more,
        tag: 'tap-' + today,
      })
      report.pushed += result.sent
      dead.push(...result.dead)
    }

    await dropDead(url as string, headers, dead)
    res.status(200).json({ ok: true, today, ...report })
  } catch (error) {
    res.status(500).json({ error: String(error) })
  }
}
