/**
 * The public half of the push key, for a phone that wants to subscribe.
 *
 * Only the public key is returned. The private key stays in the Vercel
 * environment and never leaves the server.
 */
export default function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  const key = process.env.VAPID_PUBLIC_KEY
  if (!key) {
    res.status(503).json({ error: 'push is not set up yet' })
    return
  }
  res.setHeader('Cache-Control', 'public, max-age=3600')
  res.status(200).json({ key })
}
