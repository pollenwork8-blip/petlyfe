import webpush from 'web-push'

const { publicKey, privateKey } = webpush.generateVAPIDKeys()
process.env.SUPABASE_URL = 'https://db.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
process.env.ADMIN_KEY = 'admin'
process.env.RESEND_API_KEY = 'resend'
process.env.LAUNCH_FROM = 'PetLyfe <care@example.com>'
process.env.VAPID_PUBLIC_KEY = publicKey
process.env.VAPID_PRIVATE_KEY = privateKey
process.env.VAPID_SUBJECT = 'mailto:care@example.com'

const MAILS = 600
const PUSHES = 120
const MAIL_MS = 350
const db = {
  mail: Array.from({ length: MAILS }, (_, i) => ({ id: i + 1, email: `p${i + 1}@example.com`, mailed_at: null })),
  push: Array.from({ length: PUSHES }, (_, i) => ({ id: i + 1, endpoint: 'https://push.invalid/' + i, p256dh: 'p', auth: 'a', pushed_at: null })),
}
const sentTo = []
let mailCalls = 0

const reply = (body, status = 200, headers = {}) => ({
  ok: status < 400,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
})

globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url))
  const q = u.searchParams
  const table = u.pathname.split('/').pop()
  const method = (opts.method ?? 'GET').toUpperCase()

  if (u.host === 'api.resend.com') {
    mailCalls++
    const body = JSON.parse(opts.body)
    sentTo.push(body.to)
    await new Promise((r) => setTimeout(r, MAIL_MS))
    return reply({ id: 'x' })
  }
  if (table === 'launch_waitlist') {
    if (method === 'HEAD') {
      const left = db.mail.filter((r) => !r.mailed_at).length
      return reply(null, 200, { 'content-range': `0-0/${left}` })
    }
    if (method === 'PATCH') {
      const ids = /in\.\(([^)]*)\)/.exec(u.search)?.[1]?.split(',').map(Number) ?? []
      const at = JSON.parse(opts.body).mailed_at
      for (const row of db.mail) if (ids.includes(row.id)) row.mailed_at = at
      return reply(null, 204)
    }
    const limit = Number(q.get('limit') ?? 0)
    return reply(db.mail.filter((r) => !r.mailed_at).sort((a, b) => a.id - b.id).slice(0, limit))
  }
  if (table === 'launch_push') {
    if (method === 'HEAD') {
      const left = db.push.filter((r) => !r.pushed_at).length
      return reply(null, 200, { 'content-range': `0-0/${left}` })
    }
    if (method === 'PATCH') {
      const ids = /in\.\(([^)]*)\)/.exec(u.search)?.[1]?.split(',').map(Number) ?? []
      const at = JSON.parse(opts.body).pushed_at
      for (const row of db.push) if (ids.includes(row.id)) row.pushed_at = at
      return reply(null, 204)
    }
    const limit = Number(q.get('limit') ?? 0)
    return reply(db.push.filter((r) => !r.pushed_at).sort((a, b) => a.id - b.id).slice(0, limit))
  }
  return reply({}, 201)
}

const { default: handler } = await import('./enq-bundle.mjs')

const call = async (method, body) => {
  const res = {
    code: 0,
    body: null,
    setHeader() {},
    status(code) { this.code = code; return this },
    json(value) { this.body = value; return this },
  }
  await handler({ method, query: { route: 'launch-open' }, headers: { 'x-admin-key': 'admin' }, body }, res)
  return res
}

const get = await call('GET')
console.log('GET before:', get.code, JSON.stringify(get.body))

let calls = 0
const started = Date.now()
while (calls < 20) {
  const t = Date.now()
  const res = await call('POST', { confirm: 'launch' })
  const ms = Date.now() - t
  calls++
  console.log(`POST ${calls}: ${ms} ms`, JSON.stringify(res.body))
  if (ms > 6500) console.log('  !! longer than the 6.5 s guard')
  if (res.body.done) break
}

const unique = new Set(sentTo)
console.log('---')
console.log('calls:', calls, 'total time:', Date.now() - started, 'ms')
console.log('mails handed to Resend:', sentTo.length, '| unique addresses:', unique.size, '| expected:', MAILS)
console.log('duplicates:', sentTo.length - unique.size)
console.log('push rows marked:', db.push.filter((r) => r.pushed_at).length, '| dead dropped or failed:', PUSHES - db.push.filter((r) => r.pushed_at).length)
const after = await call('GET')
console.log('GET after:', JSON.stringify(after.body))
