/**
 * The admin side of the Market enquiry table, plus the public launch and sitter
 * routes. The project may run twelve server functions, so these share one file.
 *
 * Anyone may send an enquiry; the app writes it straight to the database. Only
 * this function can read the list back, because it holds the service key and it
 * checks the admin key first, so a browser cannot read other people's contact
 * details.
 *
 * Public routes (no admin key):
 *   launch, launch-alerts, launch-open  the waitlist and launch mail
 *   seller  one PetLyfe Shop seller signup, saved to the enquiry list
 *   sitter  one active sitter link's care sheet (GET) and a Done tap on
 *           today's task (POST), both by the link's random token
 *
 * Environment:
 *   SUPABASE_URL              project URL
 *   SUPABASE_SERVICE_ROLE_KEY service key, kept on the server only
 *   ADMIN_KEY                 the password the admin console asks for
 *   RESEND_API_KEY            Resend key, for the confirmation mails
 *   LAUNCH_FROM               the mail sender, e.g. "PetLyfe <care@petlyfe.co.za>"
 *                             (falls back to REMINDER_FROM)
 *   SELLER_NOTIFY             where new Shop seller signups are mailed
 *                             (defaults to care@petlyfe.co.za)
 *   VAPID_PUBLIC_KEY          the push key pair, for the launch alert
 *   VAPID_PRIVATE_KEY
 *   VAPID_SUBJECT             contact for the push service
 *
 * The launch mails are generated: scripts/build-emails.mjs writes them to
 * src/lib/launchMail.ts and src/lib/launchOpenMail.ts, so their design lives in
 * the same place as every other PetLyfe mail.
 */

import { dropDead, pushReady, saToday, sendPush } from '../lib/push-shared.js'
import { LAUNCH_MAIL_HTML, LAUNCH_MAIL_SUBJECT, LAUNCH_MAIL_TEXT } from '../src/lib/launchMail.js'
import {
  LAUNCH_OPEN_MAIL_HTML,
  LAUNCH_OPEN_MAIL_SUBJECT,
  LAUNCH_OPEN_MAIL_TEXT,
} from '../src/lib/launchOpenMail.js'
import { SELLER_MAIL_HTML, SELLER_MAIL_SUBJECT, SELLER_MAIL_TEXT } from '../src/lib/sellerMail.js'

const env = () => ({
  url: process.env.SUPABASE_URL ?? '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  admin: process.env.ADMIN_KEY ?? '',
  resend: process.env.RESEND_API_KEY ?? '',
  from: process.env.LAUNCH_FROM ?? process.env.REMINDER_FROM ?? '',
  sellerTo: process.env.SELLER_NOTIFY ?? 'care@petlyfe.co.za',
})

const SELECT = 'id,created_at,business,groomer_id,kind,name,contact,suburb,message,status'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// A country code, then 9 to 15 digits. Spaces, dashes and brackets are allowed
// in what a person types and are stripped before the check.
const PHONE = /^\+?\d{9,15}$/

/** The number of pet owners the launch offer covers. */
const OFFER = 25

/**
 * Sends one mail. A mail that fails must never lose a sign-up: the row is
 * already saved, so a failure is logged and the person is still on the list.
 * Answers true when Resend took it.
 */
async function sendMail(
  mail: { key: string; from: string },
  to: string,
  subject: string,
  html: string,
  text: string,
  replyTo = '',
): Promise<boolean> {
  try {
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + mail.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: mail.from,
        to,
        subject,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    })
    if (!sent.ok) {
      console.error('mail failed', sent.status, await sent.text())
      return false
    }
    return true
  } catch (error) {
    console.error('mail failed', error)
    return false
  }
}

/** The confirmation for a new name on the list. */
const sendLaunchMail = (mail: { key: string; from: string }, to: string) =>
  sendMail(mail, to, LAUNCH_MAIL_SUBJECT, LAUNCH_MAIL_HTML, LAUNCH_MAIL_TEXT)

/** The row headers the service key needs. */
const serviceHeaders = (service: string) => ({
  apikey: service,
  Authorization: 'Bearer ' + service,
  'Content-Type': 'application/json',
})

/**
 * A launch waitlist sign-up, from the launch page. The rewrite in vercel.json
 * sends /api/launch-waitlist here: the project may run twelve server functions,
 * so the waitlist shares this one. It inserts one row, or returns the count of
 * places used. It never reads a name, an email or a phone number back.
 */
async function joinLaunchWaitlist(
  req: any,
  res: any,
  url: string,
  service: string,
  mail: { key: string; from: string },
) {
  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
  }

  // How many of the 25 places are used, so the page can say what is left and
  // stop promising the offer once it is gone.
  if (req.method === 'GET') {
    try {
      const response = await fetch(`${url}/rest/v1/launch_waitlist?select=id`, {
        method: 'HEAD',
        headers: { ...headers, Prefer: 'count=exact', Range: '0-0' },
      })
      const range = response.headers.get('content-range') ?? ''
      const taken = Number(range.split('/')[1])
      if (!response.ok || !Number.isFinite(taken)) {
        res.status(502).json({ error: 'could not count the list' })
        return
      }
      res.status(200).json({ taken, left: Math.max(0, OFFER - taken), full: taken >= OFFER })
    } catch {
      res.status(502).json({ error: 'could not reach the list' })
    }
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const body = req.body ?? {}
  const email = String(body.email ?? '').trim().toLowerCase()
  const phone = String(body.phone ?? '').trim().replace(/[\s()-]/g, '')

  if (!EMAIL.test(email)) {
    res.status(400).json({ error: 'Enter an email address.' })
    return
  }
  if (!PHONE.test(phone)) {
    res.status(400).json({ error: 'Enter a phone number, with the country code.' })
    return
  }

  try {
    const response = await fetch(`${url}/rest/v1/launch_waitlist?on_conflict=email`, {
      method: 'POST',
      headers: {
        ...headers,
        // A second sign-up with the same email is not an error: the person is
        // already on the list, which is the answer the page gives them. The
        // row comes back so only a new name gets the confirmation mail.
        Prefer: 'resolution=ignore-duplicates,return=representation',
      },
      body: JSON.stringify([{ email, phone }]),
    })

    if (response.ok) {
      const rows = (await response.json().catch(() => [])) as unknown
      const added = Array.isArray(rows) && rows.length > 0
      if (added && mail.key && mail.from) await sendLaunchMail(mail, email)
      res.status(200).json({ ok: true })
      return
    }
    res.status(502).json({ error: 'We could not save your details. Try again.' })
  } catch {
    res.status(502).json({ error: 'We could not reach the list. Try again.' })
  }
}

/**
 * A phone that asked for the launch alert, from the launch page. It has no
 * account, so the push address is saved with the email on the waitlist. The
 * address is the key, so asking twice leaves one row.
 */
async function joinLaunchAlerts(req: any, res: any, url: string, service: string) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const body = req.body ?? {}
  const email = String(body.email ?? '').trim().toLowerCase()
  const subscription = body.subscription ?? {}
  const endpoint = String(subscription.endpoint ?? '')
  const p256dh = String(subscription.keys?.p256dh ?? '')
  const auth = String(subscription.keys?.auth ?? '')

  if (!EMAIL.test(email)) {
    res.status(400).json({ error: 'Enter an email address.' })
    return
  }
  if (!endpoint || !p256dh || !auth) {
    res.status(400).json({ error: 'This phone did not give an alert address.' })
    return
  }

  try {
    const response = await fetch(`${url}/rest/v1/launch_push?on_conflict=endpoint`, {
      method: 'POST',
      headers: {
        ...serviceHeaders(service),
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify([{ email, endpoint, p256dh, auth }]),
    })
    if (!response.ok) {
      console.error('launch alert failed', response.status, await response.text())
      res.status(502).json({ error: 'We could not save your phone. Try again.' })
      return
    }
    res.status(200).json({ ok: true })
  } catch {
    res.status(502).json({ error: 'We could not reach the list. Try again.' })
  }
}

/** The words every phone gets at launch. */
const LAUNCH_PUSH = {
  title: 'PetLyfe is open',
  body: 'PetLyfe is open. Open the app and add your pet.',
  tag: 'launch',
}

/** How long one launch send may work. The function is killed at 10 s, so the
 * send stops well before that and the next call carries on. */
const SEND_BUDGET_MS = 5000
/** How many mails, or pushes, go out in one bite. */
const SEND_BATCH = 20
/** The least time worth starting one more bite with. */
const SEND_SLICE_MS = 1200

/**
 * The launch send: one mail to every name on the list, and one push to every
 * phone that asked for an alert.
 *
 * A long list cannot run past the function's time limit. The send works in
 * bites, marks every row it has taken, and stops when the budget is spent.
 * Calling it again carries on where it stopped, so no name gets a second mail
 * and no phone a second push.
 *
 * It needs the admin key, and the body must say confirm: "launch", so a stray
 * request can never mail the whole list. A GET answers with the counts only.
 */
async function openLaunch(
  req: any,
  res: any,
  url: string,
  service: string,
  mail: { key: string; from: string },
  admin: string,
) {
  if (!admin || req.headers?.['x-admin-key'] !== admin) {
    res.status(401).json({ error: 'unauthorized' })
    return
  }

  const headers = serviceHeaders(service)

  /** How many rows still wait for their mail or their push. */
  const countRows = async (path: string): Promise<number> => {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      method: 'HEAD',
      headers: { ...headers, Prefer: 'count=exact', Range: '0-0' },
    })
    const total = Number((response.headers.get('content-range') ?? '').split('/')[1])
    return Number.isFinite(total) ? total : 0
  }

  try {
    if (req.method === 'GET') {
      const [emails, phones] = await Promise.all([
        countRows('launch_waitlist?select=id&mailed_at=is.null'),
        countRows('launch_push?select=id&pushed_at=is.null'),
      ])
      res.status(200).json({
        emails,
        phones,
        pushReady: pushReady(),
        done: emails === 0 && phones === 0,
      })
      return
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method not allowed' })
      return
    }
    if (req.body?.confirm !== 'launch') {
      res.status(400).json({ error: 'Send confirm: "launch" to mail and push the list.' })
      return
    }
    if (!mail.key || !mail.from) {
      res.status(500).json({ error: 'the mail sender is not set up' })
      return
    }

    const started = Date.now()
    const left = () => SEND_BUDGET_MS - (Date.now() - started)
    const ready = pushReady()
    let mailed = 0
    let mailFailed = 0
    let pushed = 0
    let pushFailed = 0
    let dropped = 0

    /** Tick the rows this bite took, so the next call skips them. */
    const mark = (table: string, ids: number[], column: string) =>
      ids.length === 0
        ? Promise.resolve()
        : fetch(`${url}/rest/v1/${table}?id=in.(${ids.join(',')})`, {
            method: 'PATCH',
            headers: { ...headers, Prefer: 'return=minimal' },
            body: JSON.stringify({ [column]: new Date().toISOString() }),
          }).catch(() => undefined)

    // Mail first: it reaches everyone, not only the phones that allowed push.
    while (left() > SEND_SLICE_MS) {
      const page = await fetch(
        `${url}/rest/v1/launch_waitlist?select=id,email&mailed_at=is.null&order=id&limit=${SEND_BATCH}`,
        { headers },
      )
      if (!page.ok) break
      const rows = (await page.json().catch(() => [])) as unknown
      if (!Array.isArray(rows) || rows.length === 0) break

      const results = await Promise.all(
        rows.map((row: any) => {
          const email = String(row?.email ?? '').trim().toLowerCase()
          return EMAIL.test(email)
            ? sendMail(mail, email, LAUNCH_OPEN_MAIL_SUBJECT, LAUNCH_OPEN_MAIL_HTML, LAUNCH_OPEN_MAIL_TEXT)
            : Promise.resolve(false)
        }),
      )
      mailed += results.filter(Boolean).length
      mailFailed += results.filter((ok) => !ok).length
      // A row is marked even when its mail fails: one bad address must not hold
      // the queue, and the count above says what did not go.
      await mark('launch_waitlist', rows.map((row: any) => Number(row?.id ?? 0)).filter(Boolean), 'mailed_at')
    }

    while (ready && left() > SEND_SLICE_MS) {
      const page = await fetch(
        `${url}/rest/v1/launch_push?select=id,endpoint,p256dh,auth&pushed_at=is.null&order=id&limit=${SEND_BATCH}`,
        { headers },
      )
      if (!page.ok) break
      const rows = (await page.json().catch(() => [])) as unknown
      if (!Array.isArray(rows) || rows.length === 0) break

      const subs = rows.map((row: any) => ({
        id: Number(row?.id ?? 0),
        user_id: '',
        endpoint: String(row?.endpoint ?? ''),
        p256dh: String(row?.p256dh ?? ''),
        auth: String(row?.auth ?? ''),
      }))
      const push = await sendPush(subs, LAUNCH_PUSH)
      pushed += push.sent
      pushFailed += push.failed
      dropped += push.dead.length
      await dropDead(url, headers, push.dead)
      await mark(
        'launch_push',
        subs.map((sub) => sub.id).filter((id) => id > 0 && !push.dead.includes(id)),
        'pushed_at',
      )
    }

    const [mailsLeft, phonesLeft] = await Promise.all([
      countRows('launch_waitlist?select=id&mailed_at=is.null'),
      countRows('launch_push?select=id&pushed_at=is.null'),
    ])

    res.status(200).json({
      mailed,
      mailFailed,
      pushed,
      pushFailed,
      pushDead: dropped,
      pushReady: ready,
      mailsLeft,
      phonesLeft,
      done: mailsLeft === 0 && phonesLeft === 0,
    })
  } catch (error) {
    console.error('launch send failed', error)
    res.status(502).json({ error: 'could not reach the database' })
  }
}

/** Escapes a value for the short signup notice PetLyfe receives. */
const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) =>
    ch === '&'
      ? '&amp;'
      : ch === '<'
        ? '&lt;'
        : ch === '>'
          ? '&gt;'
          : ch === '"'
            ? '&quot;'
            : '&#39;',
  )

/**
 * A PetLyfe Shop seller signup. Both the homepage and the app send the same
 * form here, so the table insert and validation live in one place. The row is
 * saved as an enquiry, which the admin console already reads.
 *
 * A seller who gave an email address gets a short confirmation, and the
 * PetLyfe care desk gets a notice with the details. A mail that fails never
 * loses the signup: the row is already saved.
 */
async function joinSellerSignup(
  req: any,
  res: any,
  url: string,
  service: string,
  mail: { key: string; from: string },
  notifyTo: string,
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const body = req.body ?? {}
  const text = (value: unknown, max: number): string =>
    String(value ?? '').trim().slice(0, max)
  const business = text(body.business, 160)
  const name = text(body.name, 160)
  const contact = text(body.contact, 200)
  const area = text(body.area, 160)
  const sells = text(body.sells, 1000)

  if (!business || !name || !contact || !sells) {
    res.status(400).json({ error: 'Please fill in all the required fields.' })
    return
  }

  try {
    const response = await fetch(`${url}/rest/v1/market_enquiries`, {
      method: 'POST',
      headers: { ...serviceHeaders(service), Prefer: 'return=minimal' },
      body: JSON.stringify([
        {
          business,
          groomer_id: 'shop-seller',
          kind: 'enquiry',
          name,
          contact,
          suburb: area,
          message: sells,
          user_email: '',
        },
      ]),
    })
    if (!response.ok) {
      console.error('seller signup failed', response.status, await response.text())
      res.status(502).json({ error: 'We could not save your signup. Try again.' })
      return
    }

    // The row is safe now. The mails are a courtesy and must not change that.
    const wantsMail = EMAIL.test(contact)
    let mailed = false
    if (mail.key && mail.from) {
      const noticeHtml =
        '<h2>New PetLyfe Shop seller signup</h2>' +
        '<p><b>Shop:</b> ' + escapeHtml(business) + '</p>' +
        '<p><b>Contact:</b> ' + escapeHtml(name) + ' (' + escapeHtml(contact) + ')</p>' +
        '<p><b>Town or city:</b> ' + escapeHtml(area || 'Not given') + '</p>' +
        '<p><b>What they sell:</b><br>' + escapeHtml(sells).replace(/\n/g, '<br>') + '</p>' +
        '<p>Saved on the Enquiries list in the admin console.</p>'
      const noticeText = [
        'New PetLyfe Shop seller signup',
        '',
        'Shop: ' + business,
        'Contact: ' + name + ' (' + contact + ')',
        'Town or city: ' + (area || 'Not given'),
        'What they sell: ' + sells,
        '',
        'Saved on the Enquiries list in the admin console.',
      ].join('\n')
      const [sellerOk] = await Promise.all([
        wantsMail
          ? sendMail(mail, contact, SELLER_MAIL_SUBJECT, SELLER_MAIL_HTML, SELLER_MAIL_TEXT)
          : Promise.resolve(false),
        notifyTo
          ? sendMail(
              mail,
              notifyTo,
              'New Shop seller signup: ' + business,
              noticeHtml,
              noticeText,
              wantsMail ? contact : undefined,
            )
          : Promise.resolve(false),
      ])
      mailed = sellerOk
    }

    res.status(200).json({ ok: true, mailed })
  } catch {
    res.status(502).json({ error: 'We could not reach the list. Try again.' })
  }
}

const SITTER_TOKEN = /^[a-f0-9]{48}$/

type SitterLinkRow = {
  user_id?: string
  pet_id?: string
  sheet?: unknown
  expires_at?: string
}

/**
 * The sitter's care page: GET reads one active link's sheet, and POST adds a
 * Done tap for one of today's tasks. A bad, stopped or expired token gives the
 * same 404. A tap is written only after the task is found on the link's sheet
 * for today, so the link cannot write anything else.
 */
async function sitterRoute(req: any, res: any, url: string, service: string) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  const raw = req.query?.token
  const token =
    typeof raw === 'string'
      ? raw
      : new URL(req.url ?? '/', 'http://local').searchParams.get('token') ?? ''
  if (!SITTER_TOKEN.test(token)) {
    res.status(404).json({ error: 'inactive' })
    return
  }
  if (!url || !service) {
    res.status(500).json({ error: 'unavailable' })
    return
  }

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
  }
  try {
    const response = await fetch(
      `${url}/rest/v1/sitter_links?token=eq.${token}&select=user_id,pet_id,sheet,expires_at`,
      { headers: { ...headers, Accept: 'application/json' } },
    )
    if (!response.ok) {
      res.status(500).json({ error: 'unavailable' })
      return
    }
    const rows = (await response.json()) as SitterLinkRow[]
    const link = Array.isArray(rows) ? rows[0] : null
    const expires = typeof link?.expires_at === 'string' ? new Date(link.expires_at).getTime() : NaN
    const ended = !Number.isFinite(expires) || expires <= Date.now()
    if (
      !link ||
      !link.sheet ||
      typeof link.sheet !== 'object' ||
      Array.isArray(link.sheet) ||
      typeof link.user_id !== 'string' ||
      !link.user_id ||
      typeof link.pet_id !== 'string' ||
      ended
    ) {
      // An ended link keeps nothing on the server once someone opens it again.
      if (link && ended) {
        await fetch(`${url}/rest/v1/sitter_links?token=eq.${token}`, {
          method: 'DELETE',
          headers,
        }).catch(() => undefined)
      }
      res.status(404).json({ error: 'inactive' })
      return
    }

    const sheet = link.sheet as { week?: unknown }
    const today = saToday()
    const day = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7
    const week = Array.isArray(sheet.week)
      ? (sheet.week as { day?: unknown; what?: unknown; id?: unknown }[])
      : []

    if (req.method === 'GET') {
      const doneResponse = await fetch(
        `${url}/rest/v1/sitter_ticks?user_id=eq.${encodeURIComponent(link.user_id)}&pet_id=eq.${encodeURIComponent(link.pet_id)}&tick_date=eq.${today}&select=what`,
        { headers: { ...headers, Accept: 'application/json' } },
      ).catch(() => null)
      const doneRows = doneResponse?.ok ? await doneResponse.json().catch(() => []) : []
      const done = Array.isArray(doneRows)
        ? doneRows.flatMap((item) => {
            const what = item && typeof item === 'object' ? (item as { what?: unknown }).what : ''
            return typeof what === 'string' && what ? [what] : []
          })
        : []
      res.status(200).json({ sheet: link.sheet, expiresAt: link.expires_at, day, done })
      return
    }

    const wanted = typeof req.body?.task === 'string' ? req.body.task.trim() : ''
    if (!wanted || wanted.length > 60) {
      res.status(400).json({ error: 'not today' })
      return
    }
    const task = week.find(
      (item) =>
        item && item.day === day && typeof item.what === 'string' && item.what.trim() === wanted,
    )
    if (!task || typeof task.what !== 'string') {
      res.status(400).json({ error: 'not today' })
      return
    }
    const taskId =
      typeof task.id === 'number' && Number.isFinite(task.id)
        ? String(task.id)
        : typeof task.id === 'string'
          ? task.id.trim().slice(0, 40)
          : ''
    const what = task.what.trim().slice(0, 120)
    const insert = await fetch(
      `${url}/rest/v1/sitter_ticks?on_conflict=user_id,pet_id,tick_date,what`,
      {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Prefer: 'resolution=ignore-duplicates,return=minimal',
        },
        body: JSON.stringify([
          {
            user_id: link.user_id,
            pet_id: link.pet_id,
            tick_date: today,
            day,
            task_id: taskId,
            what,
          },
        ]),
      },
    )
    if (!insert.ok) {
      res.status(500).json({ error: 'unavailable' })
      return
    }
    res.status(200).json({ ok: true })
  } catch {
    res.status(500).json({ error: 'unavailable' })
  }
}

export default async function handler(req: any, res: any) {
  // The list must never come from a cache: an entry closed a moment ago has to
  // read as done on the next refresh.
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const { url, service, admin, resend, from, sellerTo } = env()

  if (req.query?.route === 'sitter') {
    await sitterRoute(req, res, url, service)
    return
  }

  if (req.query?.route === 'launch') {
    if (!url || !service) {
      res.status(500).json({ error: 'the waitlist is not set up yet' })
      return
    }
    await joinLaunchWaitlist(req, res, url, service, { key: resend, from })
    return
  }

  if (req.query?.route === 'launch-alerts') {
    if (!url || !service) {
      res.status(500).json({ error: 'the waitlist is not set up yet' })
      return
    }
    await joinLaunchAlerts(req, res, url, service)
    return
  }

  if (req.query?.route === 'launch-open') {
    if (!url || !service) {
      res.status(500).json({ error: 'the waitlist is not set up yet' })
      return
    }
    await openLaunch(req, res, url, service, { key: resend, from }, admin)
    return
  }

  if (req.query?.route === 'seller') {
    if (!url || !service) {
      res.status(500).json({ error: 'the seller list is not set up yet' })
      return
    }
    await joinSellerSignup(req, res, url, service, { key: resend, from }, sellerTo)
    return
  }

  if (!url || !service) {
    res.status(500).json({ error: 'missing environment variables', missing: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] })
    return
  }
  if (!admin) {
    res.status(500).json({ error: 'ADMIN_KEY is not set' })
    return
  }
  if (req.headers?.['x-admin-key'] !== admin) {
    res.status(401).json({ error: 'unauthorized' })
    return
  }

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
  }

  try {
    if (req.method === 'GET') {
      const response = await fetch(
        `${url}/rest/v1/market_enquiries?select=${SELECT}&order=created_at.desc&limit=200`,
        { headers },
      )
      const body = await response.json()
      res.status(response.status).json(body)
      return
    }

    if (req.method === 'POST') {
      const id = typeof req.body?.id === 'string' ? req.body.id : ''
      if (!id) {
        res.status(400).json({ error: 'an enquiry id is required' })
        return
      }
      const response = await fetch(
        `${url}/rest/v1/market_enquiries?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'done' }),
        },
      )
      res.status(response.ok ? 200 : response.status).json({ ok: response.ok })
      return
    }

    res.status(405).json({ error: 'method not allowed' })
  } catch (error) {
    res.status(500).json({ error: 'could not reach the database' })
  }
}
