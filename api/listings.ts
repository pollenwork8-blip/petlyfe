/**
 * The admin side of the Market listing queue.
 *
 * Applications are sent by the app straight to the database. This function
 * reads the whole queue and records a decision, because it holds the service key
 * and checks the admin key first. Contact details and proof never go to a
 * browser that cannot prove it is the admin.
 *
 * Environment:
 *   SUPABASE_URL              project URL
 *   SUPABASE_SERVICE_ROLE_KEY service key, kept on the server only
 *   ADMIN_KEY                 the password the admin console asks for
 */

const env = () => ({
  url: process.env.SUPABASE_URL ?? '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  admin: process.env.ADMIN_KEY ?? '',
})

const COLUMNS =
  'id,submitted_by,business,phone,areas,services,experience,insurance,' +
  'qualification,vehicle,about,logo,cover,gallery,status,submitted_at'

type Listing = Record<string, unknown> & { id: number }
type Private = Record<string, unknown> & { listing_id: number }

/** A short link to a file in the private bucket, for the admin to open. */
async function signedProof(url: string, service: string, path: string): Promise<string> {
  if (!path) return ''
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  try {
    const response = await fetch(`${url}/storage/v1/object/sign/pet-docs/${encoded}`, {
      method: 'POST',
      headers: {
        apikey: service,
        Authorization: 'Bearer ' + service,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 3600 }),
    })
    if (!response.ok) return ''
    const body = (await response.json()) as { signedURL?: string }
    return body.signedURL ? url + '/storage/v1' + body.signedURL : ''
  } catch {
    return ''
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const { url, service, admin } = env()
  if (!url || !service) {
    res.status(500).json({
      error: 'missing environment variables',
      missing: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    })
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
      const [listingsResponse, privateResponse] = await Promise.all([
        fetch(
          `${url}/rest/v1/market_listings?select=${COLUMNS}&order=submitted_at.desc&limit=300`,
          { headers },
        ),
        fetch(
          `${url}/rest/v1/market_listing_private?select=listing_id,owner,email,proof,decline_reason`,
          { headers },
        ),
      ])
      if (!listingsResponse.ok) {
        res.status(listingsResponse.status).json({ error: 'could not read listings' })
        return
      }
      const listings = (await listingsResponse.json()) as Listing[]
      const privateRows = privateResponse.ok ? ((await privateResponse.json()) as Private[]) : []
      const details = new Map(privateRows.map((row) => [Number(row.listing_id), row]))

      const rows = await Promise.all(
        listings.map(async (listing) => {
          const priv = (details.get(Number(listing.id)) ?? {}) as Private
          const proof = (priv.proof ?? null) as { name?: string; type?: string; path?: string } | null
          return {
            ...listing,
            owner: String(priv.owner ?? ''),
            email: String(priv.email ?? ''),
            decline_reason: String(priv.decline_reason ?? ''),
            proof_name: proof?.name ?? '',
            proof_type: proof?.type ?? '',
            proof_path: proof?.path ?? '',
            proof_url: proof?.path ? await signedProof(url, service, proof.path) : '',
          }
        }),
      )
      res.status(200).json(rows)
      return
    }

    if (req.method === 'POST') {
      const id = Number(req.body?.id)
      const status = String(req.body?.status ?? '')
      if (!Number.isFinite(id) || !['pending', 'approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'a listing id and a valid status are required' })
        return
      }
      const reason = status === 'rejected' ? String(req.body?.reason ?? '').trim() : ''

      const listingResponse = await fetch(
        `${url}/rest/v1/market_listings?id=eq.${id}`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify({ status, updated_at: new Date().toISOString() }),
        },
      )
      if (!listingResponse.ok) {
        res.status(listingResponse.status).json({ error: 'could not save the decision' })
        return
      }
      const privateResponse = await fetch(
        `${url}/rest/v1/market_listing_private?listing_id=eq.${id}`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=minimal' },
          body: JSON.stringify({ decline_reason: reason }),
        },
      )
      res.status(privateResponse.ok ? 200 : privateResponse.status).json({
        ok: privateResponse.ok,
      })
      return
    }

    res.status(405).json({ error: 'method not allowed' })
  } catch {
    res.status(500).json({ error: 'could not reach the database' })
  }
}
