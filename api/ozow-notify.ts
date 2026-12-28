/**
 * Ozow's payment notification.
 *
 * Ozow posts an unsigned form to this public URL. The only proof that the call
 * is real is the Hash field: the listed fields, in order, plus the private key,
 * all lowercased, hashed with SHA512. The check runs before anything else, and
 * the order is updated only when the reference is one we wrote.
 *
 * Environment:
 *   OZOW_SITE_CODE              site code sent with every payment
 *   OZOW_PRIVATE_KEY            private key, part of the hash
 *   SUPABASE_URL                project URL
 *   SUPABASE_SERVICE_ROLE_KEY   service key, kept on the server only
 */
import crypto from 'node:crypto'

/** The hash fields, in the one order Ozow accepts. */
const FIELDS = [
  'SiteCode',
  'TransactionId',
  'TransactionReference',
  'Amount',
  'Status',
  'Optional1',
  'Optional2',
  'Optional3',
  'Optional4',
  'Optional5',
  'CurrencyCode',
  'IsTest',
  'StatusMessage',
]

const text = (value: unknown): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''

/** The amount as two decimal places, the form the hash is built from. */
const money = (value: string): string => {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(2) : value
}

/** The body as plain fields, whether the runtime parsed it or left it a string. */
function fields(body: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) {
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
      out[key] = text(Array.isArray(value) ? value[0] : value)
    }
    return out
  }
  const raw = typeof body === 'string' ? body : Buffer.isBuffer(body) ? body.toString('utf8') : ''
  for (const [key, value] of new URLSearchParams(raw)) out[key] = value
  return out
}

function expectedHash(body: Record<string, string>, key: string): string {
  const joined = FIELDS.map((field) =>
    field === 'Amount' ? money(body[field] ?? '') : body[field] ?? '',
  ).join('')
  return crypto
    .createHash('sha512')
    .update((joined + key).toLowerCase())
    .digest('hex')
}

/** A fixed-time compare, so a wrong hash cannot be learned one character at a time. */
function sameHash(sent: string, expected: string): boolean {
  const a = Buffer.from(sent.toLowerCase())
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const url = process.env.SUPABASE_URL ?? ''
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  const key = process.env.OZOW_PRIVATE_KEY ?? ''
  const site = process.env.OZOW_SITE_CODE ?? ''
  if (!url || !service || !key) {
    res.status(500).json({ error: 'missing environment variables' })
    return
  }

  const body = fields(req.body)
  if (!body.Hash || !sameHash(body.Hash, expectedHash(body, key))) {
    res.status(401).json({ error: 'bad hash' })
    return
  }
  if (site && body.SiteCode !== site) {
    res.status(401).json({ error: 'wrong site code' })
    return
  }

  const reference = body.TransactionReference
  if (!reference) {
    // Verified, but nothing to update. Acknowledge so Ozow stops resending.
    res.status(200).json({ ok: true })
    return
  }

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
  }
  const status = body.Status || 'Error'

  try {
    // A Complete payment is final: a later Error or Abandoned must not undo it.
    const current = await fetch(
      `${url}/rest/v1/ozow_payments?select=reference,status,user_id,amount&reference=eq.${encodeURIComponent(reference)}`,
      { headers },
    )
    if (!current.ok) {
      // Without the row we cannot tell who paid. Ask Ozow to send it again.
      console.error('ozow notify read failed', current.status)
      res.status(500).json({ error: 'could not read the payment' })
      return
    }
    const rows = (await current.json().catch(() => [])) as {
      status?: string
      user_id?: string | null
      amount?: number | string | null
    }[]
    const before = Array.isArray(rows) ? rows[0] : undefined
    const paid = Array.isArray(rows) && rows.some((row) => row.status === 'Complete')
    if (paid && status !== 'Complete') {
      res.status(200).json({ ok: true })
      return
    }

    // The paid amount and currency must match what the server asked for before
    // any time is added. Every PetLyfe payment starts in rand. A mismatch is
    // refused before the row is marked Complete, so a later valid message can
    // still be handled and a wrong amount never shows as paid.
    if (status === 'Complete' && before) {
      const paidAmount = Number(body.Amount)
      const storedAmount = Number(before.amount)
      const matches =
        Number.isFinite(paidAmount) &&
        Number.isFinite(storedAmount) &&
        Math.round(paidAmount * 100) === Math.round(storedAmount * 100) &&
        (body.CurrencyCode ?? '').trim().toUpperCase() === 'ZAR'
      if (!matches) {
        console.error(
          'ozow notify mismatch',
          reference,
          'paid',
          body.Amount,
          body.CurrencyCode || '-',
          'stored',
          before.amount,
        )
        res.status(400).json({ error: 'paid amount or currency does not match the payment' })
        return
      }
    }

    const response = await fetch(
      `${url}/rest/v1/ozow_payments?reference=eq.${encodeURIComponent(reference)}`,
      {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({
          status,
          transaction_id: body.TransactionId ?? '',
          is_test: (body.IsTest ?? '').toLowerCase() === 'true',
          status_message: body.StatusMessage ?? '',
          updated_at: new Date().toISOString(),
        }),
      },
    )
    if (!response.ok) {
      res.status(500).json({ error: 'could not record the notification' })
      return
    }

    // A paid month is added once per payment reference, so a repeated
    // notification cannot add the same month twice. PLP is PetLyfe Care,
    // MKL is a Market business listing, and SHP is a Shop order; they are
    // separate charges. The grant runs on every Complete message, even when
    // the row already says Complete, so a grant that failed is done again when
    // Ozow resends it. Each step below can be run twice without adding twice.
    if (status === 'Complete' && before?.user_id) {
      let done = true
      if (reference.startsWith('SHP')) {
        const paid = await fetch(`${url}/rest/v1/rpc/pay_shop_order`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ p_reference: reference }),
        })
        if (!paid.ok) {
          console.error('pay_shop_order', paid.status, await paid.text())
          res.status(500).json({ error: 'could not mark the shop order paid' })
          return
        }
        const marked = await paid.json().catch(() => false)
        done = marked === true
      } else if (reference.startsWith('PLP') || reference.startsWith('MKL')) {
        const grant = reference.startsWith('PLP') ? 'grant_plus' : 'grant_listing'
        const granted = await fetch(`${url}/rest/v1/rpc/${grant}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            p_user: before.user_id,
            p_months: 1,
            p_source: 'ozow',
            p_reference: reference,
          }),
        })
        if (!granted.ok) {
          console.error('grant', grant, granted.status, await granted.text())
          res.status(500).json({ error: 'could not open the plan' })
          return
        }
      }
      if (!done) {
        console.error('shop order not found for', reference)
        res.status(500).json({ error: 'could not mark the shop order paid' })
        return
      }
    }
  } catch {
    res.status(500).json({ error: 'could not reach the database' })
    return
  }

  // Ozow wants a quick 200 with no body once the result is stored.
  res.status(200).json({ ok: true })
}
