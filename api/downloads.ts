/**
 * App download counts for the admin console.
 *
 * A phone or desktop posts one row when PetLyfe finishes installing. Anyone may
 * send that report; only this function may read the list back, because it holds
 * the service key and checks the admin key first.
 *
 * Environment:
 *   SUPABASE_URL              project URL
 *   SUPABASE_SERVICE_ROLE_KEY service key, kept on the server only
 *   ADMIN_KEY                 the password the admin console asks for
 */

const PLATFORMS = ['ios', 'android', 'desktop']

const env = () => ({
  url: process.env.SUPABASE_URL ?? '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  admin: process.env.ADMIN_KEY ?? '',
})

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

  const headers = {
    apikey: service,
    Authorization: 'Bearer ' + service,
    'Content-Type': 'application/json',
  }

  try {
    if (req.method === 'POST') {
      const asked = String(req.body?.platform ?? '')
      if (!PLATFORMS.includes(asked)) {
        res.status(400).json({ error: 'platform must be ios, android or desktop' })
        return
      }
      const response = await fetch(`${url}/rest/v1/app_downloads`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify([{ platform: asked }]),
      })
      res.status(response.ok ? 204 : response.status).json({ ok: response.ok })
      return
    }

    if (req.method === 'GET') {
      if (!admin) {
        res.status(500).json({ error: 'ADMIN_KEY is not set' })
        return
      }
      if (req.headers?.['x-admin-key'] !== admin) {
        res.status(401).json({ error: 'unauthorized' })
        return
      }
      const response = await fetch(
        `${url}/rest/v1/app_downloads?select=created_at,platform&order=created_at.desc&limit=1000`,
        { headers },
      )
      const body = await response.json()
      res.status(response.status).json(body)
      return
    }

    res.status(405).json({ error: 'method not allowed' })
  } catch (error) {
    res.status(500).json({ error: 'could not reach the database' })
  }
}
