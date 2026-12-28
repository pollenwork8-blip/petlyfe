import type {
  Account,
  Address,
  Appointment,
  AppState,
  CalendarReminder,
  CartLine,
  Claim,
  ClaimItemId,
  ClaimVisitType,
  Credential,
  Order,
  OrderLine,
  Pet,
  PetData,
  Tracker,
  UserData,
  WeekTask,
} from '../types'
import { EMPTY_ADDRESS } from './address'
import { cardId } from './idCard'
import { normalizeUsername, USERNAME_PATTERN } from './username'

export const STORAGE_KEY = 'pawtrack1'
export const TAB_KEY = 'pawtrack.tab'
export const SESSION_KEY = 'pawtrack.session'
// Set once this browser installs the app, so the public homepage can offer
// “Open app” where the related-apps query cannot answer.
export const INSTALLED_KEY = 'petlyfe.installed'
// Set once this device reports its finished install, so the admin counts one
// download per device instead of one per launch.
export const DOWNLOADED_KEY = 'petlyfe.downloaded'

/** A profile before a name or birthday has been added. */
export const DEFAULT_PET: Pet = {
  name: '',
  emoji: 'dog',
  gender: '',
  birthday: '',
}

/** A blank pet: the name and birthday are still to come, and its history is empty. */
export function emptyPetSlot(id: string): PetData {
  return {
    id,
    pet: { ...DEFAULT_PET },
    vax: [],
    rec: [],
    visits: [],
    appts: [],
    reminders: [],
    claims: [],
    files: [],
    log: [],
    week: [],
    food: { prices: {} },
    lost: {},
    tracker: null,
  }
}

const starter = emptyPetSlot('pet-1')

/**
 * Everything that belongs to one account. Accounts themselves live on the store.
 * A new account starts blank: the screens show a first-run prompt until a pet
 * profile exists, rather than borrowing someone else's pet.
 */
export const DEFAULT_USER_DATA: UserData = {
  pet: starter.pet,
  pets: [starter],
  active: starter.id,
  vax: starter.vax,
  visits: starter.visits,
  appts: starter.appts,
  reminders: starter.reminders,
  claims: starter.claims,
  files: starter.files,
  acct: {
    owner: '',
    email: '',
    phone: '',
    username: '',
    address: { ...EMPTY_ADDRESS },
    theme: 'auto',
    alerts: true,
    geofence: true,
    reminders: true,
    haptics: true,
    friendsPush: true,
  },
  rec: starter.rec,
  log: starter.log,
  week: starter.week,
  exp: [],
  places: [],
  dir: [],
  extra: {},
  lost: starter.lost,
  food: starter.food,
  market: [],
  listings: [],
  done: {},
  cart: [],
  orders: [],
  tracker: starter.tracker,
}

/**
 * The fields that belong to one pet. Building the slot, folding it back and
 * making it active all use this one list, so a new pet field is declared once.
 */
const petFieldsOf = (data: UserData | PetData) => ({
  pet: data.pet,
  vax: data.vax,
  rec: data.rec,
  visits: data.visits,
  appts: data.appts,
  reminders: data.reminders,
  claims: data.claims,
  files: data.files,
  log: data.log,
  week: data.week,
  food: data.food,
  lost: data.lost,
  tracker: data.tracker,
})

type PetField = keyof ReturnType<typeof petFieldsOf>

/** The saved shape: every pet in `pets`, and none of the active pet's mirror fields. */
export type StoredUserData = Omit<UserData, PetField>

/** The persisted shape: credentials plus one data bucket per account email. */
export type Stored = {
  users: Credential[]
  data: Record<string, StoredUserData>
  /**
   * When each account's local copy was last saved. The cloud copy carries the
   * same stamp, and the newer of the two is the one that survives, so a device
   * that was offline cannot push yesterday's records over today's.
   */
  stamps?: Record<string, string>
  /**
   * The cloud copy this device last synced with, by account. It is the base
   * for deciding whether local edits grew from that cloud copy or are a
   * separate copy that must not replace an older cloud copy.
   */
  synced?: Record<string, string>
  /** Legacy single-pet data waiting for the first account to claim it. */
  carry?: StoredUserData
}

/** The moment this account's local copy was last saved, or null if unknown. */
export function savedAt(store: Stored, email: string): string | null {
  const at = store.stamps?.[email]
  return typeof at === 'string' && at ? at : null
}

/** Record when the local copy was saved, so it can be compared with the cloud. */
export function markSaved(store: Stored, email: string, at: string): void {
  store.stamps = { ...(store.stamps ?? {}), [email]: at }
}

/** The cloud copy this device last synced with, or null if it never synced. */
export function syncedAt(store: Stored, email: string): string | null {
  const at = store.synced?.[email]
  return typeof at === 'string' && at ? at : null
}

/** Remember the cloud copy this device is now in step with. */
export function markSynced(store: Stored, email: string, at: string): void {
  store.synced = { ...(store.synced ?? {}), [email]: at }
}

/** Saved pets from before card numbers existed get one made once and then keep it. */
function withCardNo(pet: Pet): Pet {
  if (pet.cardNo || !pet.name.trim() || !pet.birthday) return pet
  return { ...pet, cardNo: cardId(pet) }
}

const arr = <T,>(value: T[] | undefined, fallback: T[] = []): T[] =>
  Array.isArray(value) ? value : fallback

/** Addresses were one free-text line before they became delivery fields. */
function withAddress(value: unknown, legacy = ''): Address {
  const part = (v: unknown, fallback = ''): string =>
    (typeof v === 'string' ? v : fallback).trim()
  if (!value || typeof value === 'string') {
    return { ...EMPTY_ADDRESS, street: part(value, legacy) }
  }
  const saved = value as Partial<Address>
  return {
    street: part(saved.street, legacy),
    suburb: part(saved.suburb),
    city: part(saved.city),
    province: part(saved.province),
    postal: part(saved.postal),
  }
}

/** A saved cart is kept only while every line names a shop product and a whole amount. */
function withCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return []
  const merged = new Map<string, number>()
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const line = item as { productId?: unknown; qty?: unknown }
    const id = typeof line.productId === 'string' ? line.productId : ''
    const qty = Number(line.qty)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) continue
    if (!Number.isFinite(qty) || qty < 1) continue
    merged.set(id, Math.min(20, (merged.get(id) ?? 0) + Math.round(qty)))
  }
  return [...merged].map(([productId, qty]) => ({ productId, qty }))
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * An activation is kept only while it names a real moment and the order it came
 * from; anything half-written means tracking starts switched off.
 */
function withTracker(value: unknown): Tracker | null {
  if (!value || typeof value !== 'object') return null
  const saved = value as Partial<Tracker>
  if (typeof saved.activated !== 'string' || typeof saved.order !== 'string') return null
  if (Number.isNaN(new Date(saved.activated).getTime())) return null
  return { activated: saved.activated, colour: text(saved.colour), order: saved.order }
}

/** Orders are rebuilt field by field so a half-written save cannot crash the Shop. */
function withOrders(value: unknown): Order[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): Order[] => {
    if (!item || typeof item !== 'object') return []
    const order = item as Partial<Order>
    if (typeof order.id !== 'string' || typeof order.no !== 'string' || typeof order.placed !== 'string') {
      return []
    }
    const lines = (Array.isArray(order.lines) ? order.lines : []).flatMap(
      (entry): OrderLine[] => {
        if (!entry || typeof entry !== 'object') return []
        const line = entry as Partial<OrderLine>
        const qty = Number(line.qty)
        if (typeof line.name !== 'string' || typeof line.colour !== 'string') return []
        if (!Number.isFinite(qty) || qty < 1) return []
        return [
          {
            product: text(line.product),
            name: line.name,
            colour: line.colour,
            qty: Math.round(qty),
          },
        ]
      },
    )
    if (lines.length === 0) return []
    return [
      {
        id: order.id,
        no: order.no,
        placed: order.placed,
        status: order.status === 'cancelled' ? 'cancelled' : 'reserved',
        lines,
        address: withAddress(order.address),
        contact: {
          name: text(order.contact?.name),
          email: text(order.contact?.email),
          phone: text(order.contact?.phone),
        },
        note: text(order.note),
      },
    ]
  })
}

/** Handles are lowercase and must pass the rule; anything else never loads. */
function withUsername(acct: Account): Account {
  const username = normalizeUsername(acct.username ?? '')
  return { ...acct, username: USERNAME_PATTERN.test(username) ? username : '' }
}

const CLAIM_TYPES: ClaimVisitType[] = [
  'Accident',
  'Illness',
  'Routine / Wellness',
  'Surgery / Hospitalisation',
  'Specialist / Imaging',
]

const CLAIM_ITEMS: ClaimItemId[] = [
  'invoice',
  'payment',
  'notes',
  'details',
  'preauth',
  'approval',
  'history',
  'prescription',
]

/** Claims are rebuilt field by field, so a half-written save cannot break the list. */
function withClaims(value: unknown): Claim[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): Claim[] => {
    if (!item || typeof item !== 'object') return []
    const claim = item as Partial<Claim> & { id?: unknown }
    const id = Number(claim.id)
    if (!Number.isFinite(id)) return []
    const files = claim.itemFiles && typeof claim.itemFiles === 'object' ? claim.itemFiles : {}
    const items: Claim['itemFiles'] = {}
    for (const key of CLAIM_ITEMS) {
      const file = files[key]
      if (file && typeof file === 'object') items[key] = file
    }
    const window = Number(claim.window)
    const visitId = Number(claim.visitId)
    return [
      {
        id,
        updated: text(claim.updated) || new Date().toISOString(),
        status: claim.status === 'ready' ? 'ready' : 'draft',
        insurer: text(claim.insurer),
        policy: text(claim.policy),
        treatmentDate: text(claim.treatmentDate),
        symptomDate: text(claim.symptomDate),
        visitType: CLAIM_TYPES.includes(claim.visitType as ClaimVisitType)
          ? (claim.visitType as ClaimVisitType)
          : 'Illness',
        amount: text(claim.amount),
        visitId: Number.isFinite(visitId) && visitId > 0 ? visitId : undefined,
        paidBy: claim.paidBy === 'vet' ? 'vet' : 'owner',
        practice: text(claim.practice),
        vetReg: text(claim.vetReg),
        preauth: text(claim.preauth),
        meds: claim.meds === true,
        window: Number.isFinite(window) && window > 0 ? Math.round(window) : 90,
        itemFiles: items,
        checked: Array.isArray(claim.checked)
          ? claim.checked.filter((key): key is ClaimItemId => CLAIM_ITEMS.includes(key as ClaimItemId))
          : [],
        tipDismissed: claim.tipDismissed === true,
      },
    ]
  })
}

/** Appointments are rebuilt field by field so a half-written save cannot break the list. */
function withAppts(value: unknown): Appointment[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): Appointment[] => {
    if (!item || typeof item !== 'object') return []
    const appt = item as Partial<Appointment>
    const id = Number(appt.id)
    const date = text(appt.date)
    if (!Number.isFinite(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return []
    const time = text(appt.time)
    return [
      {
        id,
        date,
        time: /^\d{2}:\d{2}$/.test(time) ? time : '',
        vet: text(appt.vet).trim(),
        reason: text(appt.reason).trim(),
      },
    ]
  })
}

/** Calendar reminders are kept only while they name a date and a short text. */
function withReminders(value: unknown): CalendarReminder[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): CalendarReminder[] => {
    if (!item || typeof item !== 'object') return []
    const reminder = item as Partial<CalendarReminder>
    const id = Number(reminder.id)
    const date = text(reminder.date)
    const body = text(reminder.text).trim()
    if (!Number.isFinite(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !body) return []
    return [{ id, date, text: body }]
  })
}

/** A plan task is kept only while it names a weekday and a task. */
function withWeek(value: unknown): WeekTask[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): WeekTask[] => {
    if (!item || typeof item !== 'object') return []
    const task = item as Partial<WeekTask>
    const id = Number(task.id)
    const day = Number(task.day)
    const what = text(task.what).trim()
    if (!Number.isFinite(id) || !Number.isFinite(day) || day < 0 || day > 6 || !what) return []
    return [{ id, day: Math.round(day), what }]
  })
}

/** One pet rebuilt field by field, whether it came from a slot or from pre-multi-pet data. */
function withPetSlot(value: unknown, index: number): PetData {
  const slot = (value && typeof value === 'object' ? value : {}) as Partial<PetData>
  const pet = withCardNo({ ...DEFAULT_PET, ...(slot.pet ?? {}) })
  if (pet.sitterNote !== undefined && typeof pet.sitterNote !== 'string') delete pet.sitterNote
  if (pet.sitterLinkMade !== undefined && typeof pet.sitterLinkMade !== 'boolean') {
    delete pet.sitterLinkMade
  }
  return {
    id: slot.id || 'pet-' + (index + 1),
    pet,
    vax: arr(slot.vax),
    rec: arr(slot.rec),
    visits: arr(slot.visits),
    appts: withAppts(slot.appts),
    reminders: withReminders(slot.reminders),
    claims: withClaims(slot.claims),
    files: arr(slot.files),
    log: arr(slot.log),
    week: withWeek(slot.week),
    food: { prices: {}, ...(slot.food ?? {}) },
    lost: slot.lost ?? {},
    tracker: withTracker(slot.tracker),
  }
}

/**
 * Accounts saved before multiple pets had their one pet's fields at the top
 * level. Those fields become the `pet-1` slot on the way in, so nothing has to
 * be rewritten on disk and the same code path serves old and new saves.
 */
export function normalizeUserData(raw: unknown): UserData {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserData>
  const savedAcct = saved.acct as (Partial<Account> & { address?: unknown }) | undefined
  // Pet is the only active role. Business accounts keep their role; every other
  // account, including new ones, is a pet account.
  const kind = savedAcct?.kind === 'business' ? 'business' : 'pet'
  // Before the address moved to Account it was saved on the pet.
  const legacyHome = (saved.pet as { home?: string } | undefined)?.home
  const savedSlots = Array.isArray(saved.pets) ? saved.pets : []
  const list = savedSlots.length ? savedSlots : [saved]
  const pets = list.map((slot, index) => withPetSlot(slot, index))
  const active =
    typeof saved.active === 'string' && pets.some((slot) => slot.id === saved.active)
      ? saved.active
      : pets[0].id
  const current = pets.find((slot) => slot.id === active) ?? pets[0]

  return {
    pet: current.pet,
    pets,
    active,
    vax: current.vax,
    visits: current.visits,
    appts: current.appts,
    reminders: current.reminders,
    files: current.files,
    acct: withUsername({
      ...DEFAULT_USER_DATA.acct,
      ...(savedAcct ?? {}),
      address: withAddress(savedAcct?.address, legacyHome ?? ''),
      kind,
    }),
    rec: current.rec,
    claims: current.claims,
    log: current.log,
    week: current.week,
    exp: arr(saved.exp),
    places: arr(saved.places),
    dir: arr(saved.dir),
    extra: saved.extra ?? {},
    lost: current.lost,
    food: current.food,
    market: arr(saved.market),
    listings: arr(saved.listings),
    done:
      saved.done && typeof saved.done === 'object' && !Array.isArray(saved.done)
        ? (saved.done as Record<string, string>)
        : {},
    cart: withCart(saved.cart),
    orders: withOrders(saved.orders),
    tracker: current.tracker,
  }
}

/** Copy the active pet's fields back into its slot, so the swap survives a save. */
export function foldPet(data: UserData): UserData {
  const slot = data.pets.find((item) => item.id === data.active)
  if (slot) Object.assign(slot, petFieldsOf(data))
  return data
}

/**
 * The saved copy: every pet folded into `pets`, with the active pet stored once.
 * Storing the mirror too would double every photo and attachment in the browser.
 */
export function storedUserData(data: UserData): StoredUserData {
  const saved: Record<string, unknown> = { ...foldPet(data) }
  for (const key of Object.keys(petFieldsOf(data))) delete saved[key]
  return saved as unknown as StoredUserData
}

/** Make one pet's stored fields the ones the screens read. */
export function loadPet(data: UserData, id: string): UserData {
  const slot = data.pets.find((item) => item.id === id)
  if (!slot) return data
  data.active = slot.id
  Object.assign(data, petFieldsOf(slot))
  return data
}

export function loadStore(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { users: [], data: {} }

    const parsed = JSON.parse(raw) as Partial<Stored> & Partial<AppState>
    if (parsed.data && typeof parsed.data === 'object') {
      return { users: arr(parsed.users), data: parsed.data, stamps: parsed.stamps, synced: parsed.synced }
    }

    // Older layout: one shared data set alongside the accounts. Hand it to the
    // first account, or hold it until the first account is created. Write the
    // converted layout back at once so later saves cannot drop it.
    const { users, ...rest } = parsed
    const legacy = normalizeUserData(rest)
    const list = arr(users as Credential[] | undefined)
    const converted: Stored = list.length
      ? { users: list, data: { [list[0].email]: storedUserData(legacy) } }
      : { users: [], data: {}, synced: {}, carry: storedUserData(legacy) }
    saveStore(converted)
    return converted
  } catch {
    return { users: [], data: {} }
  }
}

export function saveStore(store: Stored): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    /* storage full or unavailable: keep the in-memory session */
  }
}

/** Remove this device's app data, keeping only the install flags. */
export function clearDeviceData(): void {
  try {
    const keep = new Set([INSTALLED_KEY, DOWNLOADED_KEY])
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (key && !keep.has(key)) localStorage.removeItem(key)
    }
  } catch {
    /* storage unavailable: nothing to clear */
  }
}
