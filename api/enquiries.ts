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
 */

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

const LAUNCH_URL = 'https://www.petlyfe.co.za/launch'

/** The two font stacks the other PetLyfe mails use. */
const SANS = "'Manrope',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"
const HEAD = "'Bricolage Grotesque','Manrope',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"

/**
 * The mail a new name on the launch list gets. It is the same card as the
 * welcome and tracker waitlist mails: green masthead, brand stripe, white
 * message, green footer. Tables and inline styles, so every client agrees.
 */
function launchMailHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>You are on the PetLyfe launch waitlist</title>
  <!--[if mso]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <!--[if !mso]><!-->
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap');
  </style>
  <!--<![endif]-->
  <style>
    html, body { margin: 0 !important; padding: 0 !important; background: #F7F7F2; color-scheme: light only; }
    body { width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    a { color: #145C42; }
    .pl-btn:hover { background-color: #0F4733 !important; }
    @media only screen and (max-width: 639px) {
      .pl-page { padding-left: 0 !important; padding-right: 0 !important; }
    }
    @media only screen and (max-width: 599px) {
      .pl-page { padding: 16px 10px !important; }
      .pl-wrap { width: 100% !important; }
      .pl-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .pl-h1 { font-size: 27px !important; line-height: 1.18 !important; }
      .pl-btn { display: block !important; text-align: center !important; }
      .pl-kicker span { padding: 4px 7px 3px !important; font-size: 9px !important; letter-spacing: 0.08em !important; }
      .pl-foot { padding-left: 24px !important; padding-right: 24px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#F7F7F2;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-family:${SANS};font-size:1px;line-height:1px;color:#F7F7F2;opacity:0;">Your place is saved. We will email you when PetLyfe opens.&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F7F7F2" style="background:#F7F7F2;">
    <tr>
      <td class="pl-page" align="center" style="padding:28px 12px;">
        <table role="presentation" class="pl-wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">

          <!-- Masthead -->
          <tr>
            <td bgcolor="#145C42" style="background:#145C42;border-radius:22px 22px 0 0;padding:20px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="42" valign="middle" style="width:42px;">
                    <img src="https://www.petlyfe.co.za/icons/petlyfe-icon-192.png" width="42" height="42" alt="PetLyfe" style="display:block;width:42px;height:42px;border-radius:12px;">
                  </td>
                  <td valign="middle" style="padding-left:12px;font-family:${HEAD};font-size:23px;font-weight:800;letter-spacing:-0.03em;line-height:1;color:#F7F7F2;">PetLyfe</td>
                  <td class="pl-kicker" align="right" valign="middle" style="padding-left:12px;">
                    <span style="display:inline-block;padding:5px 9px 4px;border-radius:999px;background:#A8C99A;font-family:${SANS};font-size:10px;font-weight:800;letter-spacing:0.12em;line-height:1.3;text-transform:uppercase;white-space:nowrap;color:#16301A;">Waitlist</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Brand stripe -->
          <tr>
            <td bgcolor="#C8F39A" style="background:#C8F39A;font-size:0;line-height:0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="62%" height="5" bgcolor="#C8F39A" style="width:62%;height:5px;font-size:0;line-height:0;">&nbsp;</td>
                  <td width="20%" height="5" bgcolor="#F28A3C" style="width:20%;height:5px;font-size:0;line-height:0;">&nbsp;</td>
                  <td width="18%" height="5" bgcolor="#E8A9B0" style="width:18%;height:5px;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Message -->
          <tr>
            <td class="pl-pad" bgcolor="#FFFFFF" style="background:#FFFFFF;padding:34px 40px 32px;border-left:1px solid #E4E9DD;border-right:1px solid #E4E9DD;">
              <p style="margin:0;font-family:${SANS};font-size:10.5px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;line-height:1.3;color:#3F6B45;">Launch waitlist</p>
              <h1 class="pl-h1" style="margin:10px 0 0;font-family:${HEAD};font-size:31px;font-weight:800;letter-spacing:-0.035em;line-height:1.15;color:#292D29;">You are on the list.</h1>
              <p style="margin:14px 0 0;font-family:${SANS};font-size:15px;line-height:1.65;color:#292D29;">Your email address is on the PetLyfe launch waitlist. We will email you when PetLyfe opens.</p><p style="margin:14px 0 0;font-family:${SANS};font-size:15px;line-height:1.65;color:#292D29;">You do not need to do anything else now.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0;">
                <tr>
                  <td align="center" bgcolor="#145C42" style="border-radius:14px;">
                    <a class="pl-btn" href="${LAUNCH_URL}" target="_blank" rel="noopener" style="display:inline-block;padding:15px 26px;font-family:${SANS};font-size:15px;font-weight:800;line-height:1.2;letter-spacing:-0.01em;color:#FFFFFF;text-decoration:none;border-radius:14px;">See the launch page</a>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;background:#EBF3E5;border-radius:14px;">
                <tr>
                  <td width="4" bgcolor="#A8C99A" style="width:4px;font-size:0;line-height:0;background:#A8C99A;border-radius:14px 0 0 14px;">&nbsp;</td>
                  <td style="padding:14px 16px 14px 13px;font-family:${SANS};font-size:12.5px;line-height:1.65;color:#4E554B;">If you did not join the list, you can ignore this email.</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="pl-foot" bgcolor="#E5EDDF" style="background:#E5EDDF;border-radius:0 0 22px 22px;padding:22px 40px 26px;">
              <p style="margin:0;font-family:${HEAD};font-size:14px;font-weight:800;letter-spacing:-0.01em;color:#145C42;">PetLyfe</p>
              <p style="margin:8px 0 0;font-family:${SANS};font-size:12px;line-height:1.6;color:#4E554B;">You receive this because you joined the PetLyfe launch waitlist at petlyfe.co.za.</p>
              <p style="margin:12px 0 0;font-family:${SANS};font-size:12px;line-height:1.6;color:#4E554B;">
                <a href="https://www.petlyfe.co.za/privacy" target="_blank" rel="noopener" style="color:#145C42;text-decoration:underline;">Privacy</a>
                <span style="color:#6F7C68;font-size:13px;padding:0 2px;">·</span>
                <a href="https://www.petlyfe.co.za/terms" target="_blank" rel="noopener" style="color:#145C42;text-decoration:underline;">Terms</a>
                <span style="color:#6F7C68;font-size:13px;padding:0 2px;">·</span>
                <a href="${LAUNCH_URL}" target="_blank" rel="noopener" style="color:#145C42;text-decoration:underline;">See the launch page</a>
              </p>
              <p style="margin:12px 0 0;font-family:${SANS};font-size:11.5px;line-height:1.6;color:#4E554B;">© 2026 PetLyfe Group (Pty) Ltd · Gauteng, South Africa</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

/**
 * The same mail as plain text. A message with a text part is easier for a
 * mailbox to place next to a person's own mail, not with bulk mail.
 */
function launchMailText(): string {
  return [
    'You are on the list.',
    '',
    'Your email address is on the PetLyfe launch waitlist. We will email you when PetLyfe opens.',
    '',
    'You do not need to do anything else now.',
    '',
    'See the launch page: ' + LAUNCH_URL,
    '',
    'If you did not join the list, you can ignore this email.',
    '',
    'You receive this because you joined the PetLyfe launch waitlist at petlyfe.co.za.',
    'PetLyfe Group (Pty) Ltd - Gauteng, South Africa',
  ].join('\n')
}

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
        subject: 'You are on the PetLyfe launch waitlist',
        html: launchMailHtml(),
        text: launchMailText(),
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
