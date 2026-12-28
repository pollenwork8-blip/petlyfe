/**
 * The evening nudge for the toggle buttons.
 *
 * Vercel calls this once a day (see vercel.json), at 18:00 in South Africa. It
 * reads every account with a phone that takes a push, takes the tasks on today's
 * weekly plan, works out which are still open, and sends one short message. A
 * day with no tasks gets a short plan reminder instead. Every task logged sends
 * nothing.
 *
 * Environment variables: the same SUPABASE_* and VAPID_* values as api/reminders.ts,
 * plus CRON_SECRET, which Vercel sends as a bearer token.
 */
import { dropDead, pushReady, sendPush, type PushSub } from '../lib/push-shared.js'

const SCHEDULE_HOUR_UTC = 16 // 18:00 in South Africa; keep in step with vercel.json

/** Midnight today in South Africa, as milliseconds since 1970. */
const startOfToday = (now = new Date()): number => {
  const sast = new Date(now.getTime() + 2 * 60 * 60 * 1000)
  return Date.UTC(sast.getUTCFullYear(), sast.getUTCMonth(), sast.getUTCDate()) - 2 * 60 * 60 * 1000
}

const theDay = (now = new Date()): string =>
  new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** The weekday in South Africa, with 0 as Monday and 6 as Sunday. */
const dayIndex = (now = new Date()): number =>
  (new Date(now.getTime() + 2 * 60 * 60 * 1000).getUTCDay() + 6) % 7

type Task = { id: number; what: string }

/** The active pet's saved record. New saves keep the pet fields in its slot. */
function activePet(data: any): any {
  const pets = Array.isArray(data?.pets) ? data.pets : []
  const active = typeof data?.active === 'string' ? data.active : ''
  return pets.find((pet: any) => pet?.id === active) ?? pets[0] ?? data ?? {}
}

/** Today's tasks from the weekly plan the owner set up. */
function plannedToday(data: any, now = new Date()): Task[] {
  const week = Array.isArray(activePet(data)?.week) ? activePet(data).week : []
  const day = dayIndex(now)
  return week.flatMap((task: any): Task[] => {
    const id = Number(task?.id)
    const what = String(task?.what ?? '').trim()
    if (!Number.isFinite(id) || Number(task?.day) !== day || !what) return []
    return [{ id, what }]
  })
}

/** Whether any care was logged since midnight, even for a task no longer planned. */
function loggedSince(data: any, since: number): boolean {
  const pet = activePet(data)
  const log = Array.isArray(pet?.log) ? pet.log : Array.isArray(data?.log) ? data.log : []
  return log.some((entry: any) => Date.parse(String(entry?.t ?? '')) >= since)
}

/** The names of today's plan tasks with no entry since midnight. */
function stillOpen(data: any, since: number): string[] {
  const tasks = plannedToday(data)
  const pet = activePet(data)
  const log = Array.isArray(pet?.log) ? pet.log : Array.isArray(data?.log) ? data.log : []
  const done = new Set(
    log
      .filter((entry: any) => Date.parse(String(entry?.t ?? '')) >= since)
      .map((entry: any) => Number(entry?.task))
      .filter(Number.isFinite),
  )
  return tasks.filter((task) => !done.has(task.id)).map((task) => task.what)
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
    // Push messages are part of PetLyfe Care: only accounts with Care get one.
    const plansRes = await fetch(
      (url as string) +
        '/rest/v1/plus_subs?select=user_id&until=gt.' +
        encodeURIComponent(new Date().toISOString()) +
        '&limit=2000',
      { headers },
    )
    if (!plansRes.ok) {
      res.status(502).json({ error: 'could not read the paid plans', status: plansRes.status })
      return
    }
    const planRows = (await plansRes.json()) as { user_id?: unknown }[]
    const plus = new Set(
      (Array.isArray(planRows) ? planRows : [])
        .map((row) => String(row?.user_id ?? ''))
        .filter(Boolean),
    )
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
      if (!plus.has(userId)) {
        report.skipped++
        continue
      }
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
      const data = rows[0]?.data
      // A day with no planned tasks gets a plan reminder, so the nudge still
      // helps. A day whose tasks are all logged sends nothing.
      if (plannedToday(data).length === 0) {
        // Care already logged today: do not ask for a plan.
        if (loggedSince(data, since)) {
          report.skipped++
          continue
        }
        const pet = String(data?.pet?.name || '').trim()
        const result = await sendPush(userPhones, {
          title: 'Plan tomorrow',
          body: pet
            ? 'No tasks were planned today. Open the app and add tomorrow’s care for ' + pet + '.'
            : 'No tasks were planned today. Open the app and add tomorrow’s care.',
          tag: 'plan-' + today,
        })
        report.pushed += result.sent
        dead.push(...result.dead)
        continue
      }

      const open = stillOpen(data, since)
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
