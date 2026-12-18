process.env.SUPABASE_URL = 'https://db.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
process.env.ADMIN_KEY = 'admin'
process.env.RESEND_API_KEY = 'resend'
process.env.LAUNCH_FROM = 'PetLyfe <care@example.com>'
delete process.env.VAPID_PUBLIC_KEY
delete process.env.VAPID_PRIVATE_KEY

const calls = []
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  calls.push({ url: u, method: opts.method ?? 'GET', body: opts.body })
  const json = (value, status = 200) => ({
    ok: status < 400,
    status,
    json: async () => value,
    text: async () => JSON.stringify(value),
    headers: { get: () => null },
  })
  if (u.includes('/launch_waitlist?select=email')) return json([{ email: 'a@example.com' }, { email: 'B@Example.com ' }, { email: 'nope' }])
  if (u.includes('/launch_push?select=')) return json([{ id: 7, endpoint: 'https://push.test/1', p256dh: 'p', auth: 'a' }])
  if (u.includes('api.resend.com/emails')) return json({ id: 'mail' })
  return json({}, 201)
}

const { default: handler } = await import('./enq-bundle.mjs')

const run = async (label, req) => {
  const res = {
    headers: {},
    code: 0,
    body: null,
    setHeader(k, v) { this.headers[k] = v },
    status(code) { this.code = code; return this },
    json(body) { this.body = body; return this },
  }
  await handler({
    method: 'POST',
    query: {},
    headers: { 'x-admin-key': 'admin' },
    body: {},
    ...req,
  }, res)
  console.log(label, res.code, JSON.stringify(res.body))
}

calls.length = 0
await run('GET launch-open', { method: 'GET', query: { route: 'launch-open' } })
console.log('  fetch calls:', calls.map((c) => c.method + ' ' + c.url.replace('https://db.test', '')).join(' | '))

calls.length = 0
await run('POST no confirm', { query: { route: 'launch-open' }, body: {} })
console.log('  mail calls:', calls.filter((c) => c.url.includes('resend')).length)

calls.length = 0
await run('POST confirm', { query: { route: 'launch-open' }, body: { confirm: 'launch' } })
console.log('  mails sent:', calls.filter((c) => c.url.includes('resend')).length)
const mail = JSON.parse(calls.find((c) => c.url.includes('resend')).body)
console.log('  subject:', mail.subject, '| to:', mail.to, '| html bytes:', mail.html.length, '| text head:', JSON.stringify(mail.text.slice(0, 24)))

calls.length = 0
await run('POST alerts ok', { query: { route: 'launch-alerts' }, body: { email: 'Me@Example.com', subscription: { endpoint: 'https://push.test/2', keys: { p256dh: 'p2', auth: 'a2' } } } })
console.log('  upsert body:', calls.find((c) => c.url.includes('launch_push'))?.body)

calls.length = 0
await run('POST alerts missing keys', { query: { route: 'launch-alerts' }, body: { email: 'Me@Example.com', subscription: { endpoint: 'https://push.test/2' } } })
console.log('  fetch calls:', calls.length)
