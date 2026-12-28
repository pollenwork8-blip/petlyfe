import type { Address } from '../types'
import { supabase } from './supabase'

/**
 * The waitlist colour choices for the PetLyfe 4G GPS tracker. The tracker has
 * no price yet and is not in the new shop; the list keeps old waitlist entries
 * valid.
 */
export type ShopProduct = {
  id: string
  name: string
  sub: string
  colours: { name: string }[]
}

export const TRACKER: ShopProduct = {
  id: 'tracker',
  name: 'PetLyfe 4G GPS tracker',
  sub: 'Collar-mounted · 4G + GPS · built for this app',
  colours: [{ name: 'Sand' }, { name: 'Orange' }, { name: 'Sage' }, { name: 'Forest' }, { name: 'Rose' }, { name: 'Lime' }],
}

/** The Shop tab stays hidden until the shop opens. */
export const SHOP_ENABLED = false

/** The tracker stays on the waitlist until Ozow raises the site's payment limit. */
export const TRACKER_WAITLIST_ONLY = true

export const DEFAULT_COLOUR = 'Lime'

export const placedOn = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/* ---- The PetLyfe Shop: products the owner adds, and paid orders ---------- */

/** One product in the shop, as the Shop screen shows it. */
export type ShopItem = {
  id: string
  name: string
  description: string
  price: number
  category: string
  photo: string
  /** Null means no stock limit is tracked; 0 means sold out. */
  stock: number | null
  sort: number
}

export type ShopOrderLine = { id: string; name: string; price: number; qty: number }

/** One order of the signed-in account, as the Orders view shows it. */
export type ShopOrder = {
  id: string
  order_no: string
  address: Address
  items: ShopOrderLine[]
  total: number
  status: 'pending' | 'paid' | 'cancelled'
  fulfilment: 'new' | 'packed' | 'sent' | 'done'
  created_at: string
}

type ItemRow = {
  id?: unknown
  name?: unknown
  description?: unknown
  price?: unknown
  category?: unknown
  photo?: unknown
  stock?: unknown
  sort?: unknown
}

function cleanItem(row: unknown): ShopItem | null {
  if (!row || typeof row !== 'object') return null
  const raw = row as ItemRow
  const id = typeof raw.id === 'string' ? raw.id : ''
  const name = typeof raw.name === 'string' ? raw.name : ''
  const price = Number(raw.price)
  if (!id || !name || !Number.isFinite(price)) return null
  const stockRaw = raw.stock
  const stock =
    stockRaw === null || stockRaw === undefined ? null : Number.isFinite(Number(stockRaw)) ? Number(stockRaw) : null
  return {
    id,
    name,
    description: typeof raw.description === 'string' ? raw.description : '',
    price,
    category: typeof raw.category === 'string' ? raw.category : '',
    photo: typeof raw.photo === 'string' ? raw.photo : '',
    stock,
    sort: Number.isFinite(Number(raw.sort)) ? Number(raw.sort) : 0,
  }
}

/** The active shop products, in the owner's sort order. Null when unreadable. */
export async function loadShopProducts(): Promise<ShopItem[] | null> {
  try {
    const { data, error } = await supabase
      .from('shop_products')
      .select('id,name,description,price,category,photo,stock,sort')
      .eq('active', true)
      .order('sort', { ascending: true })
      .order('created_at', { ascending: false })
    if (error || !Array.isArray(data)) return null
    return data.flatMap((row) => {
      const item = cleanItem(row)
      return item ? [item] : []
    })
  } catch {
    return null
  }
}

export type PlaceOrderResult =
  | { ok: true; id: string }
  | { ok: false; error: string; name?: string }

/**
 * Save one order for the signed-in account. The browser sends product ids and
 * amounts only; the server function reads the prices and checks stock. The
 * order waits for payment.
 */
export async function placeShopOrder(input: {
  items: { id: string; qty: number }[]
  name: string
  email: string
  phone: string
  address: Address
  note: string
}): Promise<PlaceOrderResult> {
  try {
    const { data, error } = await supabase.rpc('place_shop_order', {
      p_items: input.items,
      p_name: input.name,
      p_email: input.email,
      p_phone: input.phone,
      p_address: input.address,
      p_note: input.note,
    })
    if (error || !data || typeof data !== 'object') return { ok: false, error: 'failed' }
    const answer = data as { ok?: unknown; id?: unknown; error?: unknown; name?: unknown }
    if (answer.ok === true && typeof answer.id === 'string') {
      return { ok: true, id: answer.id }
    }
    return {
      ok: false,
      error: typeof answer.error === 'string' ? answer.error : 'failed',
      name: typeof answer.name === 'string' ? answer.name : undefined,
    }
  } catch {
    return { ok: false, error: 'failed' }
  }
}

export type ShopPayResult =
  | { state: 'started'; url: string }
  | { state: 'closed' }
  | { state: 'signed-out' }
  | { state: 'failed'; detail?: string }

/** Start the Ozow payment for one pending order of this account. */
export async function startShopPay(orderId: string): Promise<ShopPayResult> {
  const post = (token: string) =>
    fetch('/api/shop', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId }),
    })
  try {
    const { data } = await supabase.auth.getSession()
    let token = data.session?.access_token
    if (!token) return { state: 'signed-out' }
    let response = await post(token)
    // An old session can be refused. Take a fresh token once, then retry.
    if (response.status === 401) {
      const again = await supabase.auth.refreshSession()
      token = again.data.session?.access_token
      if (token) response = await post(token)
    }
    if (response.status === 503) return { state: 'closed' }
    if (response.status === 409) {
      return { state: 'failed', detail: 'This order is already paid or closed.' }
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      return {
        state: 'failed',
        detail: typeof body?.error === 'string' ? body.error : undefined,
      }
    }
    const body = await response.json().catch(() => null)
    return typeof body?.url === 'string' && body.url
      ? { state: 'started', url: body.url }
      : { state: 'failed' }
  } catch {
    return { state: 'failed' }
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

function cleanOrder(row: unknown): ShopOrder | null {
  if (!row || typeof row !== 'object') return null
  const raw = row as Record<string, unknown>
  const id = text(raw.id)
  const orderNo = text(raw.order_no)
  const createdAt = text(raw.created_at)
  if (!id || !orderNo || !createdAt) return null
  const address = (raw.address && typeof raw.address === 'object' ? raw.address : {}) as Record<
    string,
    unknown
  >
  const items: ShopOrderLine[] = Array.isArray(raw.items)
    ? raw.items.flatMap((entry): ShopOrderLine[] => {
        if (!entry || typeof entry !== 'object') return []
        const line = entry as Record<string, unknown>
        const lineId = text(line.id)
        const name = text(line.name)
        const price = Number(line.price)
        const qty = Number(line.qty)
        if (!lineId || !name || !Number.isFinite(price) || !Number.isFinite(qty) || qty < 1) return []
        return [{ id: lineId, name, price, qty: Math.round(qty) }]
      })
    : []
  return {
    id,
    order_no: orderNo,
    address: {
      street: text(address.street),
      suburb: text(address.suburb),
      city: text(address.city),
      province: text(address.province),
      postal: text(address.postal),
    },
    items,
    total: Number(raw.total) || 0,
    status:
      raw.status === 'paid' || raw.status === 'cancelled' || raw.status === 'pending'
        ? raw.status
        : 'pending',
    fulfilment:
      raw.fulfilment === 'packed' || raw.fulfilment === 'sent' || raw.fulfilment === 'done'
        ? raw.fulfilment
        : 'new',
    created_at: createdAt,
  }
}

/** This account's shop orders, newest first. Null when unreadable. */
export async function loadMyShopOrders(): Promise<ShopOrder[] | null> {
  try {
    const { data: session } = await supabase.auth.getSession()
    if (!session.session) return []
    const { data, error } = await supabase
      .from('shop_orders')
      .select('id,order_no,address,items,total,status,fulfilment,created_at')
      .order('created_at', { ascending: false })
      .limit(50)
    if (error || !Array.isArray(data)) return null
    return data.flatMap((row) => {
      const order = cleanOrder(row)
      return order ? [order] : []
    })
  } catch {
    return null
  }
}
