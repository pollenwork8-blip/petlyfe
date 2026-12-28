/**
 * The Super admin dashboard's calls to api/admin.ts.
 *
 * Every call sends the admin key in a header. A null answer means the key was
 * refused, the route failed or the connection was lost; the panel says so.
 */

export type Overview = {
  accounts: number
  pets: number
  phones: number
  plus: number
  pendingListings: number
  newEnquiries: number
  downloads: number
  events: number
  launchLeft: number
}

export type AccountRow = {
  id: string
  email: string
  created: string
  lastSignIn: string
  owner: string
  username: string
  phone: string
  place: string
  pets: string[]
  savedAt: string
  plusUntil: string
  plusSource: string
  pushPhones: number
}

export type PaymentRow = {
  reference: string
  amount: number | string
  detail: string
  status: string
  created_at: string
  updated_at: string
  is_test: boolean
}

export type AdminEvent = { id: string; title: string; date: string; place: string }

/** One sign-up from the launch page. */
export type WaitlistRow = {
  id: number | string
  email: string
  phone: string
  created_at: string
  mailed_at: string | null
}

/** One sign-up from the shop's tracker waitlist. */
export type ShopWaitlistRow = { email: string; colour: string }

export type PushInfo = { phones: number; accounts: number; ready: boolean }

export type Session = { ok: boolean; pushReady: boolean }

/** What one launch send did. The counts left wait for the next call. */
export type LaunchSend = {
  mailed: number
  mailFailed: number
  pushed: number
  pushFailed: number
  mailsLeft: number
  phonesLeft: number
  done: boolean
  pushReady: boolean
}

async function call<T>(
  key: string,
  route: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T | null> {
  try {
    const response = await fetch('/api/admin?route=' + route, {
      method: init.method ?? 'GET',
      headers: {
        'x-admin-key': key,
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

/** Checks the key before the dashboard opens. */
export const loadSession = (key: string): Promise<Session | null> =>
  call<Session>(key, 'session')

export const loadOverview = (key: string): Promise<Overview | null> =>
  call<Overview>(key, 'overview')

export const loadAccounts = (key: string): Promise<AccountRow[] | null> =>
  call<AccountRow[]>(key, 'accounts')

export const loadPayments = (key: string): Promise<PaymentRow[] | null> =>
  call<PaymentRow[]>(key, 'payments')

export const loadAdminEvents = (key: string): Promise<AdminEvent[] | null> =>
  call<AdminEvent[]>(key, 'events')

export const loadWaitlist = (key: string): Promise<WaitlistRow[] | null> =>
  call<WaitlistRow[]>(key, 'waitlist')

export const loadShopWaitlist = (key: string): Promise<ShopWaitlistRow[] | null> =>
  call<ShopWaitlistRow[]>(key, 'shop-waitlist')

/** One product in the shop, as the owner edits it. */
export type AdminProduct = {
  id: string
  name: string
  description: string
  price: number | string
  category: string
  photo: string
  /** Null means no stock limit is tracked; 0 means sold out. */
  stock: number | null
  active: boolean
  sort: number
  created_at: string
  updated_at: string
}

export type AdminOrderItem = {
  id: string
  name: string
  price: number | string
  qty: number
}

export type AdminOrder = {
  id: string
  order_no: string
  user_id: string
  name: string
  email: string
  phone: string
  address: Record<string, string> | null
  note: string
  items: AdminOrderItem[]
  total: number | string
  status: 'pending' | 'paid' | 'cancelled'
  fulfilment: 'new' | 'packed' | 'sent' | 'done'
  reference: string | null
  paid_at: string | null
  created_at: string
  updated_at: string
}

export type ShopAdminData = { products: AdminProduct[]; orders: AdminOrder[] }

export type ProductInput = {
  id?: string
  name: string
  description: string
  price: number
  category: string
  photo: string
  stock: number | null
  sort: number
  active: boolean
}

export const loadShopAdmin = (key: string): Promise<ShopAdminData | null> =>
  call<ShopAdminData>(key, 'shop')

export const saveShopProduct = (key: string, product: ProductInput) =>
  call<{ ok: boolean; product?: AdminProduct }>(key, 'shop', {
    method: 'POST',
    body: { action: 'save', ...product },
  })

export const removeShopProduct = (key: string, id: string) =>
  call<{ ok: boolean }>(key, 'shop', { method: 'POST', body: { action: 'remove', id } })

export const uploadShopPhoto = (key: string, data: string) =>
  call<{ ok: boolean; url?: string }>(key, 'shop', {
    method: 'POST',
    body: { action: 'upload', data },
  })

export const updateShopOrder = (
  key: string,
  id: string,
  change: { fulfilment?: string; cancel?: boolean },
) => call<{ ok: boolean; order?: AdminOrder }>(key, 'shop', { method: 'POST', body: { action: 'order', id, ...change } })

export const loadPushInfo = (key: string): Promise<PushInfo | null> =>
  call<PushInfo>(key, 'push')

export const grantMonths = (key: string, userId: string, months: number) =>
  call<{ ok: boolean; until: string | null }>(key, 'plan', {
    method: 'POST',
    body: { userId, months },
  })

export const endPlan = (key: string, userId: string) =>
  call<{ ok: boolean }>(key, 'plan', { method: 'POST', body: { userId, end: true } })

export const sendBroadcast = (
  key: string,
  title: string,
  body: string,
): Promise<{ sent: number; failed: number; dropped: number } | null> =>
  call(key, 'push', { method: 'POST', body: { title, body, confirm: 'SEND' } })

export const addAdminEvent = (key: string, input: { title: string; date: string; place: string }) =>
  call<{ ok: boolean; id: string }>(key, 'events', {
    method: 'POST',
    body: { action: 'add', ...input },
  })

export const removeAdminEvent = (key: string, id: string) =>
  call<{ ok: boolean }>(key, 'events', { method: 'POST', body: { action: 'remove', id } })

/**
 * The launch list and its send. That route lives in api/enquiries.ts, because
 * the launch page already shares that function.
 */
export type LaunchInfo = {
  emails: number
  phones: number
  pushReady: boolean
  done: boolean
}

export async function loadLaunch(key: string): Promise<LaunchInfo | null> {
  try {
    const response = await fetch('/api/enquiries?route=launch-open', {
      headers: { 'x-admin-key': key },
      cache: 'no-store',
    })
    if (!response.ok) return null
    return (await response.json()) as LaunchInfo
  } catch {
    return null
  }
}

export async function sendLaunch(key: string): Promise<LaunchSend | null> {
  try {
    const response = await fetch('/api/enquiries?route=launch-open', {
      method: 'POST',
      headers: { 'x-admin-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'launch' }),
    })
    if (!response.ok) return null
    return (await response.json()) as LaunchSend
  } catch {
    return null
  }
}
