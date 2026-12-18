process.env.SUPABASE_URL = 'https://db.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'
process.env.ADMIN_KEY = 'admin'
globalThis.fetch = async (url, init = {}) => {
  const u = String(url); const method = init.method || 'GET'
  const body = (text) => ({ ok: true, status: 200, headers: { get: () => '0-0/3' }, json: async () => text, text: async () => '' })
  if (u.includes('/auth/v1/admin/users')) return body({ users: [{ id: 'a' }, { id: 'b' }] })
  if (u.includes('app_state')) return body([{ user_id: 'a', saved_at: '2026-12-01T00:00:00Z', data: { pets: [{ pet: { name: 'Rex' } }, { pet: { name: 'Milo' } }], acct: { owner: 'Sam', address: { suburb: 'Parkhurst' } } } }])
  if (u.includes('plus_subs')) return body([{ user_id: 'a', until: '2027-02-01T00:00:00Z', source: 'ozow' }])
  if (u.includes('push_subs')) return body([{ user_id: 'a' }, { user_id: 'b' }])
  if (u.includes('events')) return body(method === 'GET' ? [{ id: 'e1', title: 'Day', event_date: '2027-01-16', place: '' }] : { ok: true })
  if (u.includes('ozow_payments')) return body([{ reference: 'PLP1', amount: 49.99, status: 'Complete' }])
  if (u.includes('app_downloads')) return body([{ created_at: '2026-12-01T00:00:00Z', platform: 'ios' }])
  return body([])
}
const { default: handler } = await import('./admin-check.mjs')
const call = async (method, key, query, bodyBlob) => {
  let status = 0, out = null
  const req = { method, query, headers: key ? { 'x-admin-key': key } : {}, body: bodyBlob }
  const res = { setHeader() {}, status(n) { status = n; return this }, json(b) { out = b; return this } }
  await handler(req, res)
  return { status, out }
}
const cases = {}
cases.noKey = await call('GET', null, { route: 'session' })
cases.session = await call('GET', 'admin', { route: 'session' })
cases.overview = await call('GET', 'admin', { route: 'overview' })
const acct = await call('GET', 'admin', { route: 'accounts' })
cases.accounts = { status: acct.status, first: acct.out?.[0] }
cases.events = await call('GET', 'admin', { route: 'events' })
cases.planBad = await call('POST', 'admin', { route: 'plan' }, { userId: 'x' })
cases.report = await call('POST', null, { route: 'downloads' }, { platform: 'ios' })
cases.unknown = await call('GET', 'admin', { route: 'nope' })
console.log(JSON.stringify(cases, null, 1))
