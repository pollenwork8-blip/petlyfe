/**
 * The admin side of the Market enquiry table.
 *
 * Anyone may send an enquiry; the app writes it straight to the database. Only
 * this function can read the list back, because it holds the service key and it
 * checks the admin key first, so a browser cannot read other people's contact
 * details.
 *
 * Environment:
 *   SUPABASE_URL              project URL
 *   SUPABASE_SERVICE_ROLE_KEY service key, kept on the server only
 *   ADMIN_KEY                 the password the admin console asks for
 *   RESEND_API_KEY            Resend key, for the launch list confirmation
 *   LAUNCH_FROM               the launch mail sender, e.g. "PetLyfe <care@petlyfe.co.za>"
 *                             (falls back to REMINDER_FROM)
 *
 * The launch mail itself is generated: scripts/build-emails.mjs writes it to
 * src/lib/launchMail.ts, so its design lives in the same place as every other
 * PetLyfe mail.
 */

import { LAUNCH_MAIL_HTML, LAUNCH_MAIL_SUBJECT, LAUNCH_MAIL_TEXT } from '../src/lib/launchMail.js'

const env = () => ({
  url: process.env.SUPABASE_URL ?? '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  admin: process.env.ADMIN_KEY ?? '',
  resend: process.env.RESEND_API_KEY ?? '',
  from: process.env.LAUNCH_FROM ?? process.env.REMINDER_FROM ?? '',
})

const SELECT = 'id,created_at,business,kind,name,contact,suburb,message,status'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// A country code, then 9 to 15 digits. Spaces, dashes and brackets are allowed
// in what a person types and are stripped before the check.
const PHONE = /^\+?\d{9,15}$/

/** The number of pet owners the launch offer covers. */
const OFFER = 25

/**
 * Sends the confirmation. A mail that fails must never lose a sign-up: the row
 * is already saved, so a failure is logged and the person is still on the list.
 */
async function sendLaunchMail(mail: { key: string; from: string }, to: string) {
  try {
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + mail.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: mail.from,
        to,
        subject: LAUNCH_MAIL_SUBJECT,
        html: LAUNCH_MAIL_HTML,
        text: LAUNCH_MAIL_TEXT,
      }),
    })
    if (!sent.ok) console.error('launch mail failed', sent.status, await sent.text())
  } catch (error) {
    console.error('launch mail failed', error)
  }
}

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

export default async function handler(req: any, res: any) {
  // The list must never come from a cache: an entry closed a moment ago has to
  // read as done on the next refresh.
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const { url, service, admin, resend, from } = env()

  if (req.query?.route === 'launch') {
    if (!url || !service) {
      res.status(500).json({ error: 'the waitlist is not set up yet' })
      return
    }
    await joinLaunchWaitlist(req, res, url, service, { key: resend, from })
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
