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
 *   sitter-watch  a sitter phone asks for plan-update pushes, by link token
 *   sitter-sync   the signed-in owner's weekly tasks update the active link
 *                 and send a push to the sitter phones that asked for one
 *   notify  a signed-in member's new post, comment or like saves in-app
 *           notifications for the people it concerns and pushes to their phones
 *   shop    the PetLyfe Shop payment: GET says if online payment is ready,
 *           POST starts one Ozow payment for a pending order of the caller
 *   welcome  the welcome mail for a new account, sent to the address on that
 *            account once, by the account's own sign-in token
 *   founding  the Founding member mail, sent once to a Founding member's own
 *            address when the founding sheet first shows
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
 *   OZOW_*                    the Ozow keys and APP_URL, for the shop payment
 *
 * Friends, sitter links and notifications are cloud features: they need
 * PetLyfe Care (the free first 3 months count). Each route checks Care itself,
 * because it runs with the service key, which is allowed past row-level security.
 *
 * The launch mails are generated: scripts/build-emails.mjs writes them to
 * src/lib/launchMail.ts and src/lib/launchOpenMail.ts, so their design lives in
 * the same place as every other PetLyfe mail.
 */

import { dropDead, pushReady, saToday, sendPush, type PushSub } from '../lib/push-shared.js'
import { FOUNDING_MAIL_HTML, FOUNDING_MAIL_SUBJECT, FOUNDING_MAIL_TEXT } from '../src/lib/foundingMail.js'
import { LAUNCH_MAIL_HTML, LAUNCH_MAIL_SUBJECT, LAUNCH_MAIL_TEXT } from '../src/lib/launchMail.js'
import {
  LAUNCH_OPEN_MAIL_HTML,
  LAUNCH_OPEN_MAIL_SUBJECT,
  LAUNCH_OPEN_MAIL_TEXT,
} from '../src/lib/launchOpenMail.js'
import { SELLER_MAIL_HTML, SELLER_MAIL_SUBJECT, SELLER_MAIL_TEXT } from '../src/lib/sellerMail.js'
import { WELCOME_MAIL_HTML, WELCOME_MAIL_SUBJECT, WELCOME_MAIL_TEXT } from '../src/lib/welcomeMail.js'

const env = () => ({
  url: process.env.SUPABASE_URL ?? '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  admin: process.env.ADMIN_KEY ?? '',
  resend: process.env.RESEND_API_KEY ?? '',
  from: process.env.LAUNCH_FROM ?? process.env.REMINDER_FROM ?? '',
  sellerTo: process.env.SELLER_NOTIFY ?? 'care@petlyfe.co.za',
  anon: process.env.SUPABASE_ANON_KEY ?? '',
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

/** True while the account has PetLyfe Care (free first 3 months or a paid month). */
async function careOn(url: string, service: string, userId: string): Promise<boolean> {
  if (!url || !service || !userId) return false
  try {
    const response = await fetch(
      `${url}/rest/v1/plus_subs?user_id=eq.${encodeURIComponent(userId)}&until=gt.${encodeURIComponent(new Date().toISOString())}&select=user_id&limit=1`,
      { headers: { apikey: service, Authorization: 'Bearer ' + service } },
    )
    if (!response.ok) return false
    const rows = await response.json().catch(() => [])
    return Array.isArray(rows) && rows.length > 0
  } catch {
    return false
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
    // Sitter links are a cloud feature: no Care, no care page.
    if (!(await careOn(url, service, link.user_id))) {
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

const SITTER_MAX_TASKS = 60

type SitterTask = { id?: number; day: number; what: string }

/** Keep only the weekly tasks a sitter sheet may hold, in the app's own shape. */
function cleanSitterWeek(value: unknown): SitterTask[] {
  if (!Array.isArray(value)) return []
  return value
    .flatMap((item): SitterTask[] => {
      if (!item || typeof item !== 'object') return []
      const task = item as { id?: unknown; day?: unknown; what?: unknown }
      const day = Number(task.day)
      const what = typeof task.what === 'string' ? task.what.trim().slice(0, 60) : ''
      if (!Number.isFinite(day) || day < 0 || day > 6 || !what) return []
      const id = Number(task.id)
      return [
        {
          ...(Number.isFinite(id) ? { id } : {}),
          day: Math.round(day),
          what,
        },
      ]
    })
    .slice(0, SITTER_MAX_TASKS)
}

/** Plain words for the plan-update push: what was added or removed. */
function sitterUpdateMessage(
  before: SitterTask[],
  after: SitterTask[],
  petName: string,
): { title: string; body: string; tag: string } {
  const key = (task: SitterTask) => String(task.id ?? '') + '|' + task.day + '|' + task.what.toLowerCase()
  const oldKeys = new Set(before.map(key))
  const newKeys = new Set(after.map(key))
  const added = after.filter((task) => !oldKeys.has(key(task)))
  const removed = before.filter((task) => !newKeys.has(key(task)))
  const pet = petName.trim().slice(0, 40) || 'Your pet'
  let body = pet + '’s care plan was updated. Tap to see the new list.'
  if (added.length > 0 && removed.length === 0) {
    body =
      added.length === 1
        ? pet + '’s plan: ' + added[0].what + ' was added.'
        : pet + '’s plan: ' + added.length + ' tasks were added.'
  } else if (removed.length > 0 && added.length === 0) {
    body =
      removed.length === 1
        ? pet + '’s plan: ' + removed[0].what + ' was removed.'
        : pet + '’s plan: ' + removed.length + ' tasks were removed.'
  }
  return { title: 'Care plan update', body, tag: 'sitter-plan' }
}

/**
 * Owner sync: the signed-in owner's latest weekly tasks replace sheet.week on
 * the active sitter link for one pet. When the tasks changed, sitter phones
 * that asked for updates get a push. The caller proves who they are with the
 * app's access token. No active link, or no change, sends nothing.
 */
async function sitterSyncRoute(
  req: any,
  res: any,
  url: string,
  service: string,
  anon: string,
) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (!url || !service || !anon) {
    res.status(500).json({ error: 'unavailable' })
    return
  }
  const header = String(req.headers?.authorization ?? '')
  const access = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!access) {
    res.status(401).json({ error: 'sign in first' })
    return
  }
  const petId = String(req.body?.petId ?? '').trim().slice(0, 80)
  if (!petId) {
    res.status(400).json({ error: 'a pet id is required' })
    return
  }
  const week = cleanSitterWeek(req.body?.week)

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  try {
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + access },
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
    if (!(await careOn(url, service, user.id))) {
      res.status(200).json({ ok: true, synced: false, changed: false, pushed: 0 })
      return
    }

    const now = encodeURIComponent(new Date().toISOString())
    const found = await fetch(
      `${url}/rest/v1/sitter_links?user_id=eq.${encodeURIComponent(user.id)}&pet_id=eq.${encodeURIComponent(petId)}&expires_at=gt.${now}&select=token,sheet&order=created_at.desc&limit=1`,
      { headers },
    )
    if (!found.ok) {
      res.status(502).json({ error: 'could not read the link' })
      return
    }
    const rows = (await found.json().catch(() => [])) as { token?: unknown; sheet?: unknown }[]
    const row = Array.isArray(rows) ? rows[0] : null
    const token = typeof row?.token === 'string' ? row.token : ''
    if (!row || !token) {
      // No active link for this pet: nothing to update and nothing to send.
      res.status(200).json({ ok: true, synced: false, changed: false, pushed: 0 })
      return
    }
    const sheet =
      row.sheet && typeof row.sheet === 'object' && !Array.isArray(row.sheet)
        ? (row.sheet as Record<string, unknown>)
        : {}
    const before = cleanSitterWeek(sheet.week)
    const changed = JSON.stringify(before) !== JSON.stringify(week)
    if (!changed) {
      res.status(200).json({ ok: true, synced: true, changed: false, pushed: 0 })
      return
    }

    const save = await fetch(`${url}/rest/v1/sitter_links?token=eq.${encodeURIComponent(token)}`, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ sheet: { ...sheet, week } }),
    })
    if (!save.ok) {
      console.error('sitter sync save failed', save.status, await save.text())
      res.status(502).json({ error: 'could not save the plan' })
      return
    }

    // Tell the sitter phones that asked for updates. A push failure must not
    // undo the saved plan: the page still shows the new tasks on its next check.
    let pushed = 0
    try {
      if (pushReady()) {
        const phones = await fetch(
          `${url}/rest/v1/sitter_push_subs?token=eq.${encodeURIComponent(token)}&select=id,endpoint,p256dh,auth`,
          { headers },
        )
        if (phones.ok) {
          const saved = (await phones.json().catch(() => [])) as unknown
          const subs = (Array.isArray(saved) ? saved : []).map((item: any) => ({
            id: Number(item?.id ?? 0),
            user_id: '',
            endpoint: String(item?.endpoint ?? ''),
            p256dh: String(item?.p256dh ?? ''),
            auth: String(item?.auth ?? ''),
          }))
          if (subs.length > 0) {
            const petName = String((sheet.pet as { name?: unknown } | undefined)?.name ?? '')
            const result = await sendPush(subs, {
              ...sitterUpdateMessage(before, week, petName),
              url: './app?share=' + encodeURIComponent(token),
            })
            pushed = result.sent
            if (result.dead.length > 0) {
              await fetch(`${url}/rest/v1/sitter_push_subs?id=in.(${result.dead.join(',')})`, {
                method: 'DELETE',
                headers,
              }).catch(() => undefined)
            }
          }
        }
      }
    } catch (error) {
      console.error('sitter sync push failed', String((error as Error)?.message ?? error))
    }

    res.status(200).json({ ok: true, synced: true, changed: true, pushed })
  } catch (error) {
    console.error('sitter sync failed', String((error as Error)?.message ?? error))
    res.status(500).json({ error: 'unavailable' })
  }
}

/**
 * A sitter phone asks for plan-update pushes. It sends the link token and its
 * push address; the token must belong to an active link. A row is keyed by
 * endpoint, so asking again on the same phone updates the link it follows.
 */
async function sitterWatchRoute(req: any, res: any, url: string, service: string) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (!url || !service) {
    res.status(500).json({ error: 'unavailable' })
    return
  }
  const body = req.body ?? {}
  const token = typeof body.token === 'string' ? body.token.trim() : ''
  const subscription =
    body.subscription && typeof body.subscription === 'object' ? body.subscription : {}
  const endpoint = String(subscription.endpoint ?? '').slice(0, 2048)
  const p256dh = String(subscription.keys?.p256dh ?? '').slice(0, 512)
  const authKey = String(subscription.keys?.auth ?? '').slice(0, 512)
  if (!SITTER_TOKEN.test(token)) {
    res.status(404).json({ error: 'inactive' })
    return
  }
  if (!endpoint || !p256dh || !authKey) {
    res.status(400).json({ error: 'this phone did not give a push address' })
    return
  }

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  try {
    const found = await fetch(
      `${url}/rest/v1/sitter_links?token=eq.${encodeURIComponent(token)}&select=token,expires_at,user_id`,
      { headers },
    )
    if (!found.ok) {
      res.status(500).json({ error: 'unavailable' })
      return
    }
    const rows = (await found.json().catch(() => [])) as { expires_at?: unknown; user_id?: unknown }[]
    const row = Array.isArray(rows) ? rows[0] : null
    const expires = typeof row?.expires_at === 'string' ? new Date(row.expires_at).getTime() : NaN
    const ownerId = typeof row?.user_id === 'string' ? row.user_id : ''
    const ownerCare = ownerId ? await careOn(url, service, ownerId) : false
    if (!row || !Number.isFinite(expires) || expires <= Date.now() || !ownerCare) {
      if (row) {
        await fetch(`${url}/rest/v1/sitter_links?token=eq.${encodeURIComponent(token)}`, {
          method: 'DELETE',
          headers,
        }).catch(() => undefined)
      }
      res.status(404).json({ error: 'inactive' })
      return
    }
    const saved = await fetch(`${url}/rest/v1/sitter_push_subs?on_conflict=endpoint`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ token, endpoint, p256dh, auth: authKey }]),
    })
    if (!saved.ok) {
      console.error('sitter watch failed', saved.status, await saved.text())
      res.status(502).json({ error: 'could not save this phone' })
      return
    }
    res.status(200).json({ ok: true })
  } catch {
    res.status(500).json({ error: 'unavailable' })
  }
}

const NOTIFY_GROUP_MAX = 200
const LIKE_PUSH_GAP_MS = 30 * 60 * 1000
const LIKE_BATCH_MS = 24 * 60 * 60 * 1000

/** One short line of user text: spaces collapsed, trimmed and capped. */
function notifyText(value: unknown, max = 90): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/** The app address that opens one post in the right Friends feed. */
function notifyLink(forumId: string, postId: string): string {
  return (
    './app?tab=neighbourhood&forum=' +
    encodeURIComponent(forumId) +
    '&post=' +
    encodeURIComponent(postId)
  )
}

/** The words of a like notification, batched by how many people liked the post. */
function likeWords(name: string, count: number): string {
  if (count <= 1) return name + ' liked your post'
  return (
    name + ' and ' + (count - 1) + (count - 1 === 1 ? ' other' : ' others') + ' liked your post'
  )
}

/** The signed-in account behind a bearer access token, or an empty string. */
async function accessUserId(req: any, url: string, anon: string): Promise<string> {
  const header = String(req.headers?.authorization ?? '')
  const access = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!access) return ''
  try {
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + access },
    })
    if (!who.ok) return ''
    const user = (await who.json()) as { id?: unknown }
    return typeof user?.id === 'string' ? user.id : ''
  } catch {
    return ''
  }
}

/**
 * Friends notifications for one signed-in member. The app calls this after a
 * post, comment or like reaches the database. The server decides who should
 * hear about it, saves one in-app row per person, and sends a push to their
 * saved phones:
 *   post   every other member of that estate group (not the open timeline)
 *   reply  the author of the post, when someone else comments
 *   like   the author of the post, batched on one unread row and pushed at most
 *          once every 30 minutes per post
 * People who switched Friends updates off, and people on either side of a block,
 * get nothing. A push failure never loses the in-app row.
 */
async function notifyRoute(req: any, res: any, url: string, service: string, anon: string) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (!url || !service || !anon) {
    res.status(500).json({ error: 'unavailable' })
    return
  }
  let body: any = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      body = null
    }
  }
  const event = String(body?.event ?? '')
  if (event !== 'post' && event !== 'reply' && event !== 'like') {
    res.status(400).json({ error: 'unknown event' })
    return
  }
  const postId = notifyText(body?.postId, 80)
  const replyId = notifyText(body?.replyId, 80)
  if (!postId) {
    res.status(400).json({ error: 'a post id is required' })
    return
  }
  if (event === 'reply' && !replyId) {
    res.status(400).json({ error: 'a reply id is required' })
    return
  }
  const actor = await accessUserId(req, url, anon)
  if (!actor) {
    res.status(401).json({ error: 'sign in first' })
    return
  }
  // Friends is a cloud feature and part of PetLyfe Care.
  if (!(await careOn(url, service, actor))) {
    res.status(403).json({ error: 'PetLyfe Care is needed for Friends' })
    return
  }

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  const rest = (path: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
    fetch(url + '/rest/v1/' + path, {
      method: init?.method,
      headers: { ...headers, ...(init?.headers ?? {}) },
      body: init?.body,
    })
  const read = async (path: string): Promise<any> => {
    try {
      const response = await rest(path)
      if (!response.ok) return null
      return await response.json()
    } catch {
      return null
    }
  }
  let canPush = false
  try {
    canPush = pushReady()
  } catch {
    canPush = false
  }
  /** Send one message to every saved phone of the named accounts. */
  const pushTo = async (
    userIds: string[],
    message: { title: string; body: string; tag: string; url: string },
  ): Promise<number> => {
    if (!canPush || userIds.length === 0) return 0
    try {
      const subs = await read(
        `push_subs?user_id=in.(${userIds.join(',')})&select=id,user_id,endpoint,p256dh,auth&limit=500`,
      )
      if (!Array.isArray(subs) || subs.length === 0) return 0
      const result = await sendPush(subs as PushSub[], message)
      if (result.dead.length > 0) await dropDead(url, headers, result.dead)
      return result.sent
    } catch (error) {
      console.error('notify push failed', String((error as Error)?.message ?? error))
      return 0
    }
  }
  /** True unless the account switched Friends updates off. */
  const friendsOn = async (userId: string): Promise<boolean> => {
    const rows = await read(
      `app_state?user_id=eq.${encodeURIComponent(userId)}&select=data&limit=1`,
    )
    if (!Array.isArray(rows)) return false
    if (rows.length === 0) return true
    return rows[0]?.data?.acct?.friendsPush !== false
  }
  /** True when either account blocked the other. */
  const blockedBetween = async (a: string, b: string): Promise<boolean> => {
    const rows = await read(`forum_blocks?or=(user_id.eq.${a},user_id.eq.${b})&select=user_id,blocked_id&limit=100`)
    if (!Array.isArray(rows)) return false
    return rows.some(
      (row: any) =>
        (row?.user_id === a && row?.blocked_id === b) ||
        (row?.user_id === b && row?.blocked_id === a),
    )
  }

  try {
    const posts = await read(
      `forum_posts?id=eq.${encodeURIComponent(postId)}&select=id,forum_id,user_id,author,body&limit=1`,
    )
    const postRow = Array.isArray(posts) ? posts[0] : null
    if (!postRow) {
      res.status(404).json({ error: 'post not found' })
      return
    }
    const forumId = String(postRow.forum_id ?? '')
    const postAuthor = typeof postRow.user_id === 'string' ? postRow.user_id : ''
    const postAuthorName = notifyText(postRow.author, 40) || 'A neighbour'

    if (event === 'post') {
      // Only estate groups notify their members. The open Friends timeline has
      // no membership list, so it sends nothing here.
      if (!forumId || forumId === 'petlyfe-timeline') {
        res.status(200).json({ ok: true, skipped: 'timeline' })
        return
      }
      const forums = await read(
        `forums?id=eq.${encodeURIComponent(forumId)}&select=name,is_timeline&limit=1`,
      )
      const forumRow = Array.isArray(forums) ? forums[0] : null
      if (!forumRow || forumRow.is_timeline) {
        res.status(200).json({ ok: true, skipped: 'timeline' })
        return
      }
      const forumName = notifyText(forumRow.name, 60) || 'your group'
      const members = await read(
        `forum_members?forum_id=eq.${encodeURIComponent(forumId)}&select=user_id&limit=${NOTIFY_GROUP_MAX}`,
      )
      if (!Array.isArray(members)) {
        res.status(502).json({ error: 'could not read the group' })
        return
      }
      let recipients: string[] = [
        ...new Set<string>(
          members
            .map((row: any) => String(row?.user_id ?? ''))
            .filter((id: string) => Boolean(id) && id !== actor),
        ),
      ].slice(0, NOTIFY_GROUP_MAX)
      if (recipients.length === 0) {
        res.status(200).json({ ok: true, notified: 0, pushed: 0 })
        return
      }
      // A block in either direction keeps the two people apart.
      const blocks = await read(
        `forum_blocks?or=(user_id.eq.${actor},blocked_id.eq.${actor})&select=user_id,blocked_id&limit=500`,
      )
      if (Array.isArray(blocks)) {
        const apart = new Set<string>()
        for (const row of blocks) {
          if (row?.blocked_id === actor && typeof row?.user_id === 'string') apart.add(row.user_id)
          if (row?.user_id === actor && typeof row?.blocked_id === 'string') apart.add(row.blocked_id)
        }
        recipients = recipients.filter((id) => !apart.has(id))
      }
      if (recipients.length > 0) {
        const states = await read(
          `app_state?user_id=in.(${recipients.join(',')})&select=user_id,data`,
        )
        if (Array.isArray(states)) {
          const off = new Set(
            states
              .filter((row: any) => row?.data?.acct?.friendsPush === false)
              .map((row: any) => String(row?.user_id ?? '')),
          )
          recipients = recipients.filter((id) => !off.has(id))
        }
      }
      if (recipients.length === 0) {
        res.status(200).json({ ok: true, notified: 0, pushed: 0 })
        return
      }
      // Notifications are part of PetLyfe Care: only recipients with Care get a
      // row or a push.
      const plans = await read(
        `plus_subs?until=gt.${encodeURIComponent(new Date().toISOString())}&select=user_id&limit=2000`,
      )
      if (!Array.isArray(plans)) {
        res.status(200).json({ ok: true, notified: 0, pushed: 0, skipped: 'plans' })
        return
      }
      const withCare = new Set(plans.map((row: any) => String(row?.user_id ?? '')))
      recipients = recipients.filter((id) => withCare.has(id))
      if (recipients.length === 0) {
        res.status(200).json({ ok: true, notified: 0, pushed: 0 })
        return
      }
      const snippet = notifyText(postRow.body, 90)
      const title = 'New post in ' + forumName
      const text = snippet ? postAuthorName + ': “' + snippet + '”' : postAuthorName + ' shared a photo.'
      const rows = recipients.map((userId) => ({
        user_id: userId,
        kind: 'group_post',
        actor_id: actor,
        actor_name: postAuthorName,
        actor_ids: [actor],
        actor_count: 1,
        post_id: postId,
        forum_id: forumId,
        title,
        body: text,
      }))
      const saved = await rest('notifications', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(rows),
      })
      if (!saved.ok) {
        console.error('notify save failed', saved.status, await saved.text())
        res.status(502).json({ error: 'could not save notifications' })
        return
      }
      const pushed = await pushTo(recipients, {
        title,
        body: text,
        tag: 'friends-' + postId,
        url: notifyLink(forumId, postId),
      })
      res.status(200).json({ ok: true, notified: recipients.length, pushed })
      return
    }

    if (event === 'reply') {
      const replies = await read(
        `forum_replies?id=eq.${encodeURIComponent(replyId)}&select=id,post_id,user_id,author,body&limit=1`,
      )
      const replyRow = Array.isArray(replies) ? replies[0] : null
      if (!replyRow || String(replyRow.post_id ?? '') !== postId) {
        res.status(404).json({ error: 'comment not found' })
        return
      }
      if (!postAuthor || postAuthor === actor) {
        res.status(200).json({ ok: true, skipped: 'self' })
        return
      }
      if (!(await friendsOn(postAuthor)) || (await blockedBetween(postAuthor, actor))) {
        res.status(200).json({ ok: true, skipped: 'prefs' })
        return
      }
      if (!(await careOn(url, service, postAuthor))) {
        res.status(200).json({ ok: true, skipped: 'care' })
        return
      }
      const replyAuthor = notifyText(replyRow.author, 40) || 'Someone'
      const title = 'New comment on your post'
      const text = replyAuthor + ': “' + notifyText(replyRow.body, 90) + '”'
      const saved = await rest('notifications', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify([
          {
            user_id: postAuthor,
            kind: 'comment',
            actor_id: actor,
            actor_name: replyAuthor,
            actor_ids: [actor],
            actor_count: 1,
            post_id: postId,
            forum_id: forumId,
            title,
            body: text,
          },
        ]),
      })
      if (!saved.ok) {
        console.error('notify save failed', saved.status, await saved.text())
        res.status(502).json({ error: 'could not save notifications' })
        return
      }
      const pushed = await pushTo([postAuthor], {
        title,
        body: text,
        tag: 'friends-' + postId,
        url: notifyLink(forumId, postId) + '&comment=' + encodeURIComponent(replyId),
      })
      res.status(200).json({ ok: true, notified: 1, pushed })
      return
    }

    // A like. Self-likes and blocked pairs send nothing, and the author's
    // Friends switch must be on.
    if (!postAuthor || postAuthor === actor) {
      res.status(200).json({ ok: true, skipped: 'self' })
      return
    }
    if (!(await friendsOn(postAuthor)) || (await blockedBetween(postAuthor, actor))) {
      res.status(200).json({ ok: true, skipped: 'prefs' })
      return
    }
    if (!(await careOn(url, service, postAuthor))) {
      res.status(200).json({ ok: true, skipped: 'care' })
      return
    }
    const actorRows = await read(`app_state?user_id=eq.${actor}&select=data&limit=1`)
    const actorName =
      notifyText(Array.isArray(actorRows) ? actorRows[0]?.data?.acct?.username : '', 40) || 'Someone'
    const since = encodeURIComponent(new Date(Date.now() - LIKE_BATCH_MS).toISOString())
    const existing = await read(
      `notifications?user_id=eq.${postAuthor}&kind=eq.like&post_id=eq.${encodeURIComponent(postId)}&read_at=is.null&created_at=gt.${since}&select=id,actor_ids,actor_count,pushed_at&order=created_at.desc&limit=1`,
    )
    const row = Array.isArray(existing) ? existing[0] : null
    const now = new Date().toISOString()
    const link = notifyLink(forumId, postId)
    if (row) {
      const ids: string[] = Array.isArray(row.actor_ids) ? row.actor_ids.map(String) : []
      if (ids.includes(actor)) {
        res.status(200).json({ ok: true, skipped: 'counted' })
        return
      }
      const nextIds = [...ids, actor]
      const count = nextIds.length
      const title = count === 1 ? 'New like on your post' : 'New likes on your post'
      const text = likeWords(actorName, count)
      const pushedAt = typeof row.pushed_at === 'string' ? Date.parse(row.pushed_at) : NaN
      const shouldPush = canPush && (Number.isNaN(pushedAt) || Date.now() - pushedAt > LIKE_PUSH_GAP_MS)
      const updated = await rest(`notifications?id=eq.${encodeURIComponent(String(row.id))}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          actor_id: actor,
          actor_name: actorName,
          actor_ids: nextIds,
          actor_count: count,
          title,
          body: text,
          updated_at: now,
          ...(shouldPush ? { pushed_at: now } : {}),
        }),
      })
      if (!updated.ok) {
        console.error('notify update failed', updated.status, await updated.text())
        res.status(502).json({ error: 'could not save notifications' })
        return
      }
      const pushed = shouldPush
        ? await pushTo([postAuthor], { title, body: text, tag: 'friends-' + postId, url: link })
        : 0
      res.status(200).json({ ok: true, notified: 1, likes: count, pushed })
      return
    }
    const title = 'New like on your post'
    const text = likeWords(actorName, 1)
    const saved = await rest('notifications', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify([
        {
          user_id: postAuthor,
          kind: 'like',
          actor_id: actor,
          actor_name: actorName,
          actor_ids: [actor],
          actor_count: 1,
          post_id: postId,
          forum_id: forumId,
          title,
          body: text,
          ...(canPush ? { pushed_at: now } : {}),
        },
      ]),
    })
    if (!saved.ok) {
      console.error('notify save failed', saved.status, await saved.text())
      res.status(502).json({ error: 'could not save notifications' })
      return
    }
    const pushed = canPush
      ? await pushTo([postAuthor], { title, body: text, tag: 'friends-' + postId, url: link })
      : 0
    res.status(200).json({ ok: true, notified: 1, likes: 1, pushed })
  } catch (error) {
    console.error('notify failed', String((error as Error)?.message ?? error))
    res.status(500).json({ error: 'unavailable' })
  }
}

/**
 * The welcome mail for a new account. The app calls this just after a sign-up
 * that came back with a session, and proves who it is with that session's
 * access token. The address comes from the account, never from the request,
 * so this route cannot mail anyone else. The account is marked after the mail
 * is sent, so a reload or a second call does not send it twice.
 */
async function welcomeRoute(
  req: any,
  res: any,
  url: string,
  service: string,
  anon: string,
  mail: { key: string; from: string },
) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (!url || !service || !anon) {
    res.status(500).json({ error: 'unavailable' })
    return
  }
  const header = String(req.headers?.authorization ?? '')
  const access = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!access) {
    res.status(401).json({ error: 'sign in first' })
    return
  }
  try {
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + access },
    })
    if (!who.ok) {
      res.status(401).json({ error: 'sign in first' })
      return
    }
    const user = (await who.json()) as {
      id?: unknown
      email?: unknown
      app_metadata?: Record<string, unknown>
    }
    const id = typeof user?.id === 'string' ? user.id : ''
    const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : ''
    if (!id || !EMAIL.test(email)) {
      res.status(401).json({ error: 'sign in first' })
      return
    }
    const meta =
      user.app_metadata && typeof user.app_metadata === 'object' ? user.app_metadata : {}
    if (meta.welcome_sent === true) {
      res.status(200).json({ ok: true, sent: false })
      return
    }
    if (!mail.key || !mail.from) {
      res.status(500).json({ error: 'the mail sender is not set up' })
      return
    }
    const sent = await sendMail(mail, email, WELCOME_MAIL_SUBJECT, WELCOME_MAIL_HTML, WELCOME_MAIL_TEXT)
    if (!sent) {
      res.status(502).json({ error: 'could not send the welcome email' })
      return
    }
    // Mark the account, keeping the fields Supabase already keeps there.
    await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        apikey: service,
        Authorization: 'Bearer ' + service,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ app_metadata: { ...meta, welcome_sent: true } }),
    }).catch(() => undefined)
    res.status(200).json({ ok: true, sent: true })
  } catch (error) {
    console.error('welcome failed', String((error as Error)?.message ?? error))
    res.status(500).json({ error: 'unavailable' })
  }
}

/**
 * The Founding member mail. The app calls this the first time the founding
 * sheet shows for a signed-in member, and proves who it is with that session's
 * access token. The address comes from the account, never from the request,
 * so this route cannot mail anyone else. The profile row is claimed before the
 * send, so a reload or a second call cannot send it twice; a failed send gives
 * the claim back so a later call can try again.
 */
async function foundingRoute(
  req: any,
  res: any,
  url: string,
  service: string,
  anon: string,
  mail: { key: string; from: string },
) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (!url || !service || !anon) {
    res.status(500).json({ error: 'unavailable' })
    return
  }
  const header = String(req.headers?.authorization ?? '')
  const access = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!access) {
    res.status(401).json({ error: 'sign in first' })
    return
  }
  if (!mail.key || !mail.from) {
    res.status(500).json({ error: 'the mail sender is not set up' })
    return
  }
  try {
    const who = await fetch(url + '/auth/v1/user', {
      headers: { apikey: anon, Authorization: 'Bearer ' + access },
    })
    if (!who.ok) {
      res.status(401).json({ error: 'sign in first' })
      return
    }
    const user = (await who.json()) as { id?: unknown; email?: unknown }
    const id = typeof user?.id === 'string' ? user.id : ''
    const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : ''
    if (!id || !EMAIL.test(email)) {
      res.status(401).json({ error: 'sign in first' })
      return
    }
    const filter = `user_id=eq.${encodeURIComponent(id)}`
    // Claim the one send: Founding member, sheet has shown (day 2 or later),
    // and the mail has not gone out yet.
    const claim = await fetch(
      `${url}/rest/v1/member_profiles?${filter}&founding_no=not.is.null&open_days=gte.2&founding_mailed_at=is.null`,
      {
        method: 'PATCH',
        headers: { ...serviceHeaders(service), Prefer: 'return=representation' },
        body: JSON.stringify({ founding_mailed_at: new Date().toISOString() }),
      },
    )
    if (!claim.ok) {
      res.status(502).json({ error: 'could not send the founding email' })
      return
    }
    const claimed = (await claim.json().catch(() => [])) as unknown
    if (!Array.isArray(claimed) || claimed.length === 0) {
      res.status(200).json({ ok: true, sent: false })
      return
    }
    const sent = await sendMail(mail, email, FOUNDING_MAIL_SUBJECT, FOUNDING_MAIL_HTML, FOUNDING_MAIL_TEXT)
    if (!sent) {
      // Give the claim back so another call can try again.
      await fetch(`${url}/rest/v1/member_profiles?${filter}`, {
        method: 'PATCH',
        headers: serviceHeaders(service),
        body: JSON.stringify({ founding_mailed_at: null }),
      }).catch(() => undefined)
      res.status(502).json({ error: 'could not send the founding email' })
      return
    }
    res.status(200).json({ ok: true, sent: true })
  } catch (error) {
    console.error('founding mail failed', String((error as Error)?.message ?? error))
    res.status(500).json({ error: 'unavailable' })
  }
}

/* ---- Shop payments ------------------------------------------------------- */

const OZOW_LIVE = { token: 'https://one.ozow.com/v1/token', api: 'https://one.ozow.com/v1' }
const OZOW_TEST = { token: 'https://stagingone.ozow.com/v1/token', api: 'https://stagingone.ozow.com/v1' }

/** The Ozow settings for the shop. Values never leave the server. */
function shopOzow() {
  const test = (process.env.OZOW_ENV ?? '').toLowerCase() === 'staging'
  const values = {
    site: process.env.OZOW_SITE_CODE ?? '',
    id: process.env.OZOW_CLIENT_ID ?? '',
    secret: process.env.OZOW_CLIENT_SECRET ?? '',
    key: process.env.OZOW_PRIVATE_KEY ?? '',
    app: (process.env.APP_URL ?? '').replace(/\/+$/, ''),
    url: process.env.SUPABASE_URL ?? '',
    service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  }
  const missing = Object.entries({
    OZOW_SITE_CODE: values.site,
    OZOW_CLIENT_ID: values.id,
    OZOW_CLIENT_SECRET: values.secret,
    OZOW_PRIVATE_KEY: values.key,
    APP_URL: values.app,
    SUPABASE_URL: values.url,
    SUPABASE_SERVICE_ROLE_KEY: values.service,
  })
    .filter(([, value]) => !value)
    .map(([name]) => name)
  return { ...values, test, base: test ? OZOW_TEST : OZOW_LIVE, missing }
}

// One Ozow token lasts four hours; the safety margin stops a call at the edge.
let shopTokenCache: { token: string; until: number } | null = null

async function shopOzowToken(e: ReturnType<typeof shopOzow>): Promise<string> {
  if (shopTokenCache && shopTokenCache.until > Date.now()) return shopTokenCache.token
  const response = await fetch(e.base.token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': 'PetLyfe/1.0',
    },
    body: new URLSearchParams({
      client_id: e.id,
      client_secret: e.secret,
      scope: 'payments',
      grant_type: 'client_credentials',
    }),
  })
  const raw = await response.text().catch(() => '')
  let body: { access_token?: string; expires_in?: string | number } = {}
  try {
    body = JSON.parse(raw)
  } catch {
    body = {}
  }
  if (!response.ok || !body.access_token) {
    throw new Error('ozow token refused: HTTP ' + response.status)
  }
  const seconds = Number(body.expires_in ?? 14400)
  const life = Number.isFinite(seconds) ? Math.max(60, seconds - 300) : 13800
  shopTokenCache = { token: body.access_token, until: Date.now() + life * 1000 }
  return body.access_token
}

/** Letters and numbers only. SHP keeps shop payments apart from Care and listings. */
function shopReference(): string {
  return (
    'SHP' +
    Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).slice(2, 6).toUpperCase()
  )
}

/**
 * The PetLyfe Shop payment. GET says whether online payment is ready (no key or
 * account details). POST starts one Ozow payment for a pending order of the
 * signed-in caller: the amount comes from the order in the database, never from
 * the browser. Ozow's notification (api/ozow-notify.ts) marks the order paid.
 */
async function shopRoute(req: any, res: any, url: string, service: string, anon: string) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const e = shopOzow()
  if (req.method === 'GET') {
    res.status(200).json({ ready: e.missing.length === 0, test: e.test })
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (!url || !service || !anon) {
    res.status(500).json({ error: 'unavailable' })
    return
  }
  const userId = await accessUserId(req, url, anon)
  if (!userId) {
    res.status(401).json({ error: 'sign in first' })
    return
  }
  try {
    let body: any = req.body
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch {
        body = null
      }
    }
    const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
      res.status(400).json({ error: 'an order id is required' })
      return
    }
    const headers = {
      apikey: service,
      Authorization: 'Bearer ' + service,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }

    const found = await fetch(
      `${url}/rest/v1/shop_orders?id=eq.${encodeURIComponent(orderId)}&user_id=eq.${encodeURIComponent(userId)}&select=id,order_no,total,status&limit=1`,
      { headers },
    )
    if (!found.ok) {
      res.status(502).json({ error: 'could not read the order' })
      return
    }
    const rows = (await found.json().catch(() => [])) as {
      id?: string
      order_no?: string
      total?: number | string
      status?: string
    }[]
    const order = Array.isArray(rows) ? rows[0] : undefined
    if (!order?.id) {
      res.status(404).json({ error: 'order not found' })
      return
    }
    if (order.status === 'paid') {
      res.status(409).json({ error: 'this order is already paid' })
      return
    }
    if (order.status !== 'pending') {
      res.status(409).json({ error: 'this order is closed' })
      return
    }
    if (e.missing.length) {
      res.status(503).json({ error: 'shop payment is not open yet' })
      return
    }
    const amount = Math.round(Number(order.total) * 100) / 100
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'this order has no amount to pay' })
      return
    }

    const reference = shopReference()
    const orderNo = String(order.order_no ?? '')
    // Tie the order to this payment reference first, so the Ozow notification
    // can find the order when the payment completes.
    const linked = await fetch(
      `${url}/rest/v1/shop_orders?id=eq.${encodeURIComponent(orderId)}&status=eq.pending`,
      {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ reference, updated_at: new Date().toISOString() }),
      },
    )
    if (!linked.ok) {
      res.status(502).json({ error: 'could not start the payment' })
      return
    }
    const started = await fetch(`${url}/rest/v1/ozow_payments`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({
        reference,
        amount,
        detail: 'Shop order ' + orderNo,
        status: 'New',
        user_id: userId,
      }),
    })
    if (!started.ok) {
      console.error('shop payment write failed', started.status, (await started.text()).slice(0, 200))
      res.status(502).json({ error: 'could not record the payment' })
      return
    }

    let redirectUrl = ''
    let refused = ''
    try {
      const access = await shopOzowToken(e)
      const response = await fetch(`${e.base.api}/payments`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteCode: e.site,
          // The server runs outside South Africa, so the region must be named.
          region: 'ZA',
          amount: { currency: 'ZAR', value: amount },
          merchantReference: reference,
          beneficiaryReference: 'PETLYFE',
          expireAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
          returnUrl: `${e.app}/app?tab=shop&order=${encodeURIComponent(orderNo)}&ozow=${encodeURIComponent(reference)}`,
          notifyUrl: `${e.app}/api/ozow-notify`,
        }),
      })
      const raw = await response.text().catch(() => '')
      let answer: { redirectUrl?: string } = {}
      try {
        answer = JSON.parse(raw)
      } catch {
        answer = {}
      }
      if (response.ok && answer.redirectUrl) {
        redirectUrl = answer.redirectUrl
      } else {
        refused = 'HTTP ' + response.status
      }
    } catch (error) {
      refused = error instanceof Error ? error.message : 'could not reach Ozow'
    }

    if (!redirectUrl) {
      console.error('shop payment refused', reference, refused.slice(0, 240))
      await fetch(`${url}/rest/v1/ozow_payments?reference=eq.${encodeURIComponent(reference)}`, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({
          status: 'Error',
          status_message: refused.slice(0, 500),
          updated_at: new Date().toISOString(),
        }),
      }).catch(() => undefined)
      res.status(502).json({ error: 'Ozow did not start the payment' })
      return
    }
    res.status(200).json({ url: redirectUrl })
  } catch (error) {
    console.error('shop pay failed', String((error as Error)?.message ?? error))
    res.status(500).json({ error: 'unavailable' })
  }
}

export default async function handler(req: any, res: any) {
  // The list must never come from a cache: an entry closed a moment ago has to
  // read as done on the next refresh.
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const { url, service, admin, resend, from, sellerTo, anon } = env()

  if (req.query?.route === 'welcome') {
    await welcomeRoute(req, res, url, service, anon, { key: resend, from })
    return
  }

  if (req.query?.route === 'founding') {
    await foundingRoute(req, res, url, service, anon, { key: resend, from })
    return
  }

  if (req.query?.route === 'shop') {
    await shopRoute(req, res, url, service, anon)
    return
  }

  if (req.query?.route === 'sitter') {
    await sitterRoute(req, res, url, service)
    return
  }

  if (req.query?.route === 'sitter-sync') {
    await sitterSyncRoute(req, res, url, service, anon)
    return
  }

  if (req.query?.route === 'sitter-watch') {
    await sitterWatchRoute(req, res, url, service)
    return
  }

  if (req.query?.route === 'notify') {
    await notifyRoute(req, res, url, service, anon)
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
