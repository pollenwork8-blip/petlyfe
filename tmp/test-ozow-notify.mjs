// Local check of the Ozow notification hash, with no network and no real keys.
import crypto from 'node:crypto'
import handler from '/tmp/ozow-notify.mjs'

process.env.OZOW_PRIVATE_KEY = 'test-private-key'
process.env.OZOW_SITE_CODE = 'TEST-SITE'
// A port nothing listens on, so a verified body fails at the database step.
process.env.SUPABASE_URL = 'http://127.0.0.1:1'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'

const FIELDS = [
  'SiteCode', 'TransactionId', 'TransactionReference', 'Amount', 'Status',
  'Optional1', 'Optional2', 'Optional3', 'Optional4', 'Optional5',
  'CurrencyCode', 'IsTest', 'StatusMessage',
]

function signed(over = {}) {
  const body = {
    SiteCode: 'TEST-SITE',
    TransactionId: '33857766-f29a-4a3a-a37e-66db3c42e439',
    TransactionReference: 'PLTEST1',
    Amount: '100.00',
    Status: 'Complete',
    Optional1: '', Optional2: '', Optional3: '', Optional4: '', Optional5: '',
    CurrencyCode: 'ZAR',
    IsTest: 'True',
    StatusMessage: '',
    ...over,
  }
  const joined = FIELDS.map((f) => (f === 'Amount' ? Number(body[f]).toFixed(2) : body[f] ?? '')).join('')
  body.Hash = crypto.createHash('sha512').update((joined + process.env.OZOW_PRIVATE_KEY).toLowerCase()).digest('hex')
  return body
}

async function call(method, body) {
  const out = { status: 0, body: null }
  const res = {
    setHeader() {},
    status(code) { out.status = code; return this },
    json(payload) { out.body = payload; return this },
  }
  await handler({ method, body }, res)
  return out
}

const results = {}
results.badHash = (await call('POST', { ...signed(), Hash: 'f'.repeat(128) })).status
results.wrongSite = (await call('POST', signed({ SiteCode: 'OTHER' }))).status
results.goodHashObject = await call('POST', signed())
const form = new URLSearchParams(signed()).toString()
results.goodHashString = await call('POST', form)
results.unpaidStatus = (await call('POST', signed({ Status: 'Pending' }))).status
results.get = (await call('GET', undefined)).status

console.log(JSON.stringify(results, null, 2))
