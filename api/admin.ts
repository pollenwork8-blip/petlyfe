/**
 * The Super admin dashboard: one function for the numbers and the actions.
 *
 * The project may run twelve server functions, so this file also answers the
 * install reports that used to live in api/downloads.ts. A rewrite in
 * vercel.json sends /api/downloads here with route=downloads, so the app keeps
 * its old address.
 *
 * Every other route needs the ADMIN_KEY in the x-admin-key header. The console
 * at /admin asks for it once and keeps it for the tab.
 *
 * Routes:
 *   session   is this key right, and can push send?
 *   overview  the counts on the front page
 *   accounts  every signed-up account, its pets and its plan
 *   plan      add a Plus month to one account, or end it
 *   payments  the Ozow payment rows
 *   push      count the phones, or send one message to all of them
 *   events    list, add or remove an event
 *   downloads add one install report (no key), or read the list (with the key)
 *   waitlist  every sign-up from the launch page
 *   shop-waitlist  the shop's tracker waitlist (email and colour)
 *   shop      products and orders: read, add or change a product, upload a
 *             product photo, and move an order along
 *
 * Environment:
 *   SUPABASE_URL              project URL
 *   SUPABASE_SERVICE_ROLE_KEY service key, kept on the server only
 *   ADMIN_KEY                 the password the dashboard asks for
 *   VAPID_*                   the push keys, for the broadcast
 */
import { dropDead, pushReady, sendPush, type PushSub } from '../lib/push-shared.js'

const PLATFORMS = ['ios', 'android', 'desktop']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/

const env = () => ({
  url: process.env.SUPABASE_URL ?? '',
  service: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  admin: process.env.ADMIN_KEY ?? '',
})

const headersOf = (service: string) => ({
  apikey: service,
  Authorization: 'Bearer ' + service,
  'Content-Type': 'application/json',
})

/** How many rows match, without reading them. */
async function count(url: string, service: string, path: string): Promise<number> {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: 'HEAD',
    headers: { ...headersOf(service), Prefer: 'count=exact', Range: '0-0' },
  })
  const total = Number((response.headers.get('content-range') ?? '').split('/')[1])
  return Number.isFinite(total) ? total : 0
}

/** A list from PostgREST, or an empty list when the read fails. */
async function rows(url: string, service: string, path: string): Promise<any[]> {
  const response = await fetch(`${url}/rest/v1/${path}`, { headers: headersOf(service) })
  if (!response.ok) return []
  const body = await response.json().catch(() => [])
  return Array.isArray(body) ? body : []
}

/** Adds one install report. Anyone may call this: it holds no private data. */
async function reportDownload(req: any, res: any, url: string, service: string) {
  const asked = String(req.body?.platform ?? '')
  if (!PLATFORMS.includes(asked)) {
    res.status(400).json({ error: 'platform must be ios, android or desktop' })
    return
  }
  const response = await fetch(`${url}/rest/v1/app_downloads`, {
    method: 'POST',
    headers: { ...headersOf(service), Prefer: 'return=minimal' },
    body: JSON.stringify([{ platform: asked }]),
  })
  res.status(response.ok ? 204 : response.status).json({ ok: response.ok })
}

/** The front page counts. */
async function overview(res: any, url: string, service: string) {
  const now = new Date().toISOString()
  const stateRows = await rows(url, service, 'app_state?select=data&limit=1000')
  const pets = stateRows.reduce((total, row) => {
    const data = row?.data ?? {}
    const list = Array.isArray(data.pets) ? data.pets : []
    if (list.length) return total + list.length
    return total + (String(data.pet?.name ?? '').trim() ? 1 : 0)
  }, 0)

  const [usersResponse, phones, plus, pendingListings, newEnquiries, downloads, events, launchLeft] =
    await Promise.all([
      fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers: headersOf(service) }),
      count(url, service, 'push_subs?select=id'),
      count(url, service, 'plus_subs?select=user_id&until=gt.' + encodeURIComponent(now)),
      count(url, service, 'market_listings?select=id&status=eq.pending'),
      count(url, service, 'market_enquiries?select=id&status=eq.new'),
      count(url, service, 'app_downloads?select=id'),
      count(url, service, 'events?select=id'),
      count(url, service, 'launch_waitlist?select=id&mailed_at=is.null'),
    ])

  const usersBody = usersResponse.ok
    ? ((await usersResponse.json().catch(() => ({}))) as { users?: any[] })
    : {}
  const accounts = Array.isArray(usersBody.users) ? usersBody.users.length : 0

  res.status(200).json({
    accounts,
    pets,
    phones,
    plus,
    pendingListings,
    newEnquiries,
    downloads,
    events,
    launchLeft,
  })
}

/** Every account, with the data the dashboard shows. */
async function accounts(res: any, url: string, service: string) {
  const [usersResponse, stateRows, plans, subs] = await Promise.all([
    fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers: headersOf(service) }),
    rows(url, service, 'app_state?select=user_id,data,saved_at&limit=1000'),
    rows(url, service, 'plus_subs?select=user_id,until,source&limit=1000'),
    rows(url, service, 'push_subs?select=user_id&limit=2000'),
  ])
  if (!usersResponse.ok) {
    res.status(502).json({ error: 'could not read the accounts' })
    return
  }
  const usersBody = (await usersResponse.json().catch(() => ({}))) as { users?: any[] }
  const users = Array.isArray(usersBody.users) ? usersBody.users : []

  const state = new Map(stateRows.map((row) => [String(row.user_id), row]))
  const plan = new Map(plans.map((row) => [String(row.user_id), row]))
  const phones = new Map<string, number>()
  for (const row of subs) {
    const id = String(row.user_id ?? '')
    phones.set(id, (phones.get(id) ?? 0) + 1)
  }

  const list = users.map((user) => {
    const id = String(user.id ?? '')
    const saved = state.get(id)
    const data = saved?.data ?? {}
    const acct = data.acct ?? {}
    const pets = Array.isArray(data.pets) ? data.pets : []
    const names = pets
      .map((slot: any) => String(slot?.pet?.name ?? '').trim())
      .filter(Boolean)
    const address = acct.address ?? {}
    const place = [address.suburb, address.city].filter(Boolean).join(', ')
    return {
      id,
      email: String(user.email ?? ''),
      created: String(user.created_at ?? ''),
      lastSignIn: String(user.last_sign_in_at ?? ''),
      owner: String(acct.owner ?? ''),
      username: String(acct.username ?? ''),
      phone: String(acct.phone ?? ''),
      place,
      pets: names,
      savedAt: String(saved?.saved_at ?? ''),
      plusUntil: String(plan.get(id)?.until ?? ''),
      plusSource: String(plan.get(id)?.source ?? ''),
      pushPhones: phones.get(id) ?? 0,
    }
  })

  list.sort((a, b) => b.created.localeCompare(a.created))
  res.status(200).json(list)
}

/** Adds Plus months to one account, or ends the plan today. */
async function planChange(req: any, res: any, url: string, service: string) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  const userId = String(req.body?.userId ?? '')
  if (!UUID.test(userId)) {
    res.status(400).json({ error: 'a user id is required' })
    return
  }
  const headers = headersOf(service)

  if (req.body?.end === true) {
    const response = await fetch(`${url}/rest/v1/plus_subs?user_id=eq.${userId}`, {
      method: 'DELETE',
      headers: { ...headers, Prefer: 'return=minimal' },
    })
    res.status(response.ok ? 200 : response.status).json({ ok: response.ok })
    return
  }

  const months = Math.min(Math.max(Math.round(Number(req.body?.months ?? 1)), 1), 12)
  const response = await fetch(`${url}/rest/v1/rpc/grant_plus`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      p_user: userId,
      p_months: months,
      p_source: 'manual',
      p_reference: null,
    }),
  })
  const until = await response.json().catch(() => null)
  res.status(response.ok ? 200 : response.status).json({ ok: response.ok, until })
}

/** The payment rows, newest first. */
async function payments(res: any, url: string, service: string) {
  const list = await rows(
    url,
    service,
    'ozow_payments?select=*&order=created_at.desc&limit=200',
  )
  res.status(200).json(list)
}

/** How many phones can get a message, and the accounts they belong to. */
async function pushInfo(res: any, url: string, service: string) {
  const [phones, subs] = await Promise.all([
    count(url, service, 'push_subs?select=id'),
    rows(url, service, 'push_subs?select=user_id&limit=2000'),
  ])
  let ready = false
  try {
    ready = pushReady()
  } catch {
    ready = false
  }
  const owners = new Set(subs.map((row) => String(row.user_id ?? '')))
  res.status(200).json({ phones, accounts: owners.size, ready })
}

/**
 * One message to every phone that allowed push. It needs the word SEND in the
 * body, so a stray tap cannot wake every owner.
 */
async function broadcast(req: any, res: any, url: string, service: string) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  if (req.body?.confirm !== 'SEND') {
    res.status(400).json({ error: 'Send confirm: "SEND" with the message.' })
    return
  }
  const title = String(req.body?.title ?? '').trim().slice(0, 60)
  const body = String(req.body?.body ?? '').trim().slice(0, 160)
  if (!title || !body) {
    res.status(400).json({ error: 'A title and a message are required.' })
    return
  }
  let ready = false
  try {
    ready = pushReady()
  } catch {
    ready = false
  }
  if (!ready) {
    res.status(503).json({ error: 'push is not set up yet' })
    return
  }

  const subs = (await rows(
    url,
    service,
    'push_subs?select=id,user_id,endpoint,p256dh,auth&limit=1000',
  )) as PushSub[]
  if (subs.length === 0) {
    res.status(200).json({ sent: 0, failed: 0, dropped: 0, lastStatus: 0 })
    return
  }

  const result = await sendPush(subs, { title, body, tag: 'admin' })
  await dropDead(url, headersOf(service), result.dead)
  res.status(200).json({
    sent: result.sent,
    failed: result.failed,
    dropped: result.dead.length,
    lastStatus: result.lastStatus,
  })
}

/** The events every phone shows. */
async function events(req: any, res: any, url: string, service: string) {
  const headers = headersOf(service)

  if (req.method === 'GET') {
    const list = await rows(url, service, 'events?select=id,title,event_date,place&order=event_date.asc')
    res.status(200).json(
      list.map((row) => ({
        id: String(row.id ?? ''),
        title: String(row.title ?? ''),
        date: String(row.event_date ?? ''),
        place: String(row.place ?? ''),
      })),
    )
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const action = String(req.body?.action ?? '')

  if (action === 'remove') {
    const id = String(req.body?.id ?? '')
    if (!id) {
      res.status(400).json({ error: 'an event id is required' })
      return
    }
    const response = await fetch(`${url}/rest/v1/events?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { ...headers, Prefer: 'return=minimal' },
    })
    res.status(response.ok ? 200 : response.status).json({ ok: response.ok })
    return
  }

  const title = String(req.body?.title ?? '').trim().slice(0, 80)
  const date = String(req.body?.date ?? '').trim()
  const place = String(req.body?.place ?? '').trim().slice(0, 80)
  if (!title || !DATE.test(date)) {
    res.status(400).json({ error: 'a title and a date are required' })
    return
  }
  const id = 'event-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  const response = await fetch(`${url}/rest/v1/events`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify([{ id, title, event_date: date, place }]),
  })
  res.status(response.ok ? 200 : response.status).json({ ok: response.ok, id })
}

/** The install list. */
async function downloads(res: any, url: string, service: string) {
  const list = await rows(
    url,
    service,
    'app_downloads?select=created_at,platform&order=created_at.desc&limit=1000',
  )
  res.status(200).json(list)
}

/** Every sign-up from the launch page, newest first. */
async function waitlist(res: any, url: string, service: string) {
  const response = await fetch(
    `${url}/rest/v1/launch_waitlist?select=id,email,phone,created_at,mailed_at&order=created_at.desc&limit=1000`,
    { headers: headersOf(service) },
  )
  if (!response.ok) {
    res.status(502).json({ error: 'could not read the waitlist' })
    return
  }
  const body = await response.json().catch(() => null)
  res.status(200).json(Array.isArray(body) ? body : [])
}

/** The shop tracker waitlist: the email and collar colour picked in the app. */
async function shopWaitlist(res: any, url: string, service: string) {
  const response = await fetch(
    `${url}/rest/v1/waitlist?select=email,colour&order=email.asc&limit=1000`,
    { headers: headersOf(service) },
  )
  if (!response.ok) {
    res.status(502).json({ error: 'could not read the shop waitlist' })
    return
  }
  const body = await response.json().catch(() => null)
  res.status(200).json(Array.isArray(body) ? body : [])
}

/* ---- Shop: products and orders ------------------------------------------ */

const SHOP_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SHOP_PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

/** Read every product and the latest orders for the admin console. */
async function shopRead(res: any, url: string, service: string) {
  const headers = headersOf(service)
  const [productsRes, ordersRes] = await Promise.all([
    fetch(`${url}/rest/v1/shop_products?select=*&order=sort.asc,created_at.desc&limit=500`, { headers }),
    fetch(`${url}/rest/v1/shop_orders?select=*&order=created_at.desc&limit=200`, { headers }),
  ])
  if (!productsRes.ok || !ordersRes.ok) {
    res.status(502).json({ error: 'could not read the shop' })
    return
  }
  const products = await productsRes.json().catch(() => [])
  const orders = await ordersRes.json().catch(() => [])
  res.status(200).json({
    products: Array.isArray(products) ? products : [],
    orders: Array.isArray(orders) ? orders : [],
  })
}

/** Store one product photo in the public shop bucket and return its address. */
async function shopPhoto(req: any, res: any, url: string, service: string) {
  const raw = String(req.body?.data ?? '')
  const match = /^data:([a-z/+.-]+);base64,([\s\S]+)$/i.exec(raw)
  const type = (match ? match[1] : String(req.body?.type ?? '')).toLowerCase()
  const ext = SHOP_PHOTO_TYPES[type] ?? ''
  if (!ext) {
    res.status(400).json({ error: 'choose a JPEG, PNG or WebP image' })
    return
  }
  const base64 = (match ? match[2] : raw).replace(/\s+/g, '')
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length === 0 || bytes.length > 3 * 1024 * 1024) {
    res.status(400).json({ error: 'the photo must be under 3 MB' })
    return
  }
  const path =
    'products/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext
  const upload = await fetch(`${url}/storage/v1/object/shop/${path}`, {
    method: 'POST',
    headers: {
      apikey: service,
      Authorization: 'Bearer ' + service,
      'Content-Type': type === 'image/jpg' ? 'image/jpeg' : type,
      'x-upsert': 'true',
    },
    body: new Uint8Array(bytes),
  })
  if (!upload.ok) {
    console.error('shop photo upload failed', upload.status, (await upload.text()).slice(0, 200))
    res.status(502).json({ error: 'could not upload the photo' })
    return
  }
  res.status(200).json({ ok: true, url: `${url}/storage/v1/object/public/shop/${path}` })
}

/** Add a product, or change one by id. The price is checked here and in SQL. */
async function shopProduct(req: any, res: any, url: string, service: string) {
  const body = req.body ?? {}
  const id = typeof body.id === 'string' ? body.id.trim() : ''
  if (id && !SHOP_UUID.test(id)) {
    res.status(400).json({ error: 'bad product id' })
    return
  }
  const name = String(body.name ?? '').trim().slice(0, 80)
  const description = String(body.description ?? '').trim().slice(0, 1000)
  const category = String(body.category ?? '').trim().slice(0, 40)
  const photo = String(body.photo ?? '').trim().slice(0, 600)
  const price = Math.round(Number(body.price) * 100) / 100
  const stockRaw = body.stock
  const stock =
    stockRaw === null || stockRaw === undefined || stockRaw === ''
      ? null
      : Math.round(Number(stockRaw))
  const sort = Math.round(Number(body.sort ?? 0)) || 0
  const active = body.active !== false
  if (!name) {
    res.status(400).json({ error: 'a product name is required' })
    return
  }
  if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
    res.status(400).json({ error: 'a price above zero is required' })
    return
  }
  if (stock !== null && (!Number.isFinite(stock) || stock < 0)) {
    res.status(400).json({ error: 'stock must be zero or more' })
    return
  }
  if (photo && !/^https?:\/\//i.test(photo)) {
    res.status(400).json({ error: 'the photo address must start with http' })
    return
  }
  const row = {
    name,
    description,
    category,
    photo,
    price,
    stock,
    sort,
    active,
    updated_at: new Date().toISOString(),
  }
  const headers = headersOf(service)
  const response = id
    ? await fetch(`${url}/rest/v1/shop_products?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify(row),
      })
    : await fetch(`${url}/rest/v1/shop_products`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify([row]),
      })
  if (!response.ok) {
    console.error('shop product save failed', response.status, (await response.text()).slice(0, 200))
    res.status(502).json({ error: 'could not save the product' })
    return
  }
  const saved = await response.json().catch(() => [])
  const product = Array.isArray(saved) ? saved[0] : null
  if (!product) {
    res.status(404).json({ error: 'product not found' })
    return
  }
  res.status(200).json({ ok: true, product })
}

/** One route for the admin Shop panel: read, upload, save, remove, order step. */
async function shopAdmin(req: any, res: any, url: string, service: string) {
  if (req.method === 'GET') {
    await shopRead(res, url, service)
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }
  const action = String(req.body?.action ?? '')
  if (action === 'upload') {
    await shopPhoto(req, res, url, service)
    return
  }
  if (action === 'save') {
    await shopProduct(req, res, url, service)
    return
  }
  const headers = headersOf(service)
  if (action === 'remove') {
    const id = String(req.body?.id ?? '')
    if (!SHOP_UUID.test(id)) {
      res.status(400).json({ error: 'a product id is required' })
      return
    }
    const response = await fetch(`${url}/rest/v1/shop_products?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { ...headers, Prefer: 'return=minimal' },
    })
    res.status(response.ok ? 200 : 502).json({ ok: response.ok })
    return
  }
  if (action === 'order') {
    const id = String(req.body?.id ?? '')
    if (!SHOP_UUID.test(id)) {
      res.status(400).json({ error: 'an order id is required' })
      return
    }
    const now = new Date().toISOString()
    const cancel = req.body?.cancel === true
    let patch: Record<string, unknown>
    if (cancel) {
      patch = { status: 'cancelled', updated_at: now }
    } else {
      const fulfilment = String(req.body?.fulfilment ?? '')
      if (!['new', 'packed', 'sent', 'done'].includes(fulfilment)) {
        res.status(400).json({ error: 'unknown order step' })
        return
      }
      patch = { fulfilment, updated_at: now }
    }
    const filter = cancel
      ? `id=eq.${encodeURIComponent(id)}&status=eq.pending`
      : `id=eq.${encodeURIComponent(id)}`
    const response = await fetch(`${url}/rest/v1/shop_orders?${filter}`, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify(patch),
    })
    if (!response.ok) {
      res.status(502).json({ error: 'could not change the order' })
      return
    }
    const saved = await response.json().catch(() => [])
    const order = Array.isArray(saved) ? saved[0] : null
    if (!order) {
      res.status(409).json({ error: 'the order did not change' })
      return
    }
    res.status(200).json({ ok: true, order })
    return
  }
  res.status(400).json({ error: 'unknown action' })
}

export default async function handler(req: any, res: any) {
  // A closed enquiry or a fresh count must never come from a cache.
  res.setHeader('Cache-Control', 'no-store, max-age=0')

  const { url, service, admin } = env()
  if (!url || !service) {
    res.status(500).json({
      error: 'missing environment variables',
      missing: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    })
    return
  }

  const route = String(req.query?.route ?? '')

  // The app reports a finished install without a key, on the old address.
  if (route === 'downloads' && req.method === 'POST') {
    await reportDownload(req, res, url, service)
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

  try {
    if (route === 'session') {
      let ready = false
      try {
        ready = pushReady()
      } catch {
        ready = false
      }
      res.status(200).json({ ok: true, pushReady: ready })
      return
    }
    if (route === 'overview') {
      await overview(res, url, service)
      return
    }
    if (route === 'accounts') {
      await accounts(res, url, service)
      return
    }
    if (route === 'plan') {
      await planChange(req, res, url, service)
      return
    }
    if (route === 'payments') {
      await payments(res, url, service)
      return
    }
    if (route === 'push') {
      if (req.method === 'POST') await broadcast(req, res, url, service)
      else await pushInfo(res, url, service)
      return
    }
    if (route === 'events') {
      await events(req, res, url, service)
      return
    }
    if (route === 'downloads') {
      await downloads(res, url, service)
      return
    }
    if (route === 'waitlist') {
      await waitlist(res, url, service)
      return
    }
    if (route === 'shop-waitlist') {
      await shopWaitlist(res, url, service)
      return
    }
    if (route === 'shop') {
      await shopAdmin(req, res, url, service)
      return
    }
    res.status(404).json({ error: 'unknown route' })
  } catch (error) {
    console.error('admin route failed', route, error)
    res.status(500).json({ error: 'could not reach the database' })
  }
}
