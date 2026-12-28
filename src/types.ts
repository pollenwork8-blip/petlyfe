/**
 * An uploaded file. Images hold their public URL in `data`. A document in the
 * private store holds its object path in `path` instead, and the app asks for a
 * signed link when it shows it. Old saves still hold a data URL in `data`.
 */
export type FileData = { name: string; type: string; data: string; path?: string } | null

/** One step on the Pet profile progress card. */
export type ProfileStepName = 'photo' | 'birthday' | 'microchip' | 'vax' | 'files'

export type Pet = {
  name: string
  emoji: string
  gender: string
  breed?: string
  birthday: string
  microchip?: string
  cardNo?: string
  photo?: FileData
  /** Profile steps the owner marked as not held, such as no microchip. */
  skipped?: ProfileStepName[]
  /** Date (yyyy-mm-dd) when the age card was last shared to Friends. */
  momentShared?: string
  /** The insurer saved with the last claim, so a new claim starts filled in. */
  insurer?: string
  /** The policy number saved with the last claim. */
  policy?: string
  /** A short note for the pet sitter, shared only through a sitter link. */
  sitterNote?: string
  /** True once a sitter link was made for this pet, so the passport badge stays earned. */
  sitterLinkMade?: boolean
}

export type Vax = { id: number; name: string; date: string; next: string; file: FileData }

export type Theme = 'auto' | 'light' | 'dark'

/** Delivery-ready home address for the account. */
export type Address = {
  street: string
  suburb: string
  city: string
  province: string
  postal: string
}

/** One line in the shop cart: a shop product and how many. */
export type CartLine = { productId: string; qty: number }

/** A cart line frozen into an order, while pricing is still to be set. */
export type OrderLine = { product: string; name: string; colour: string; qty: number }

/**
 * A reservation made while the shop still took them. It stays on this device;
 * nothing is sent anywhere, and nothing new is created now pricing is unset.
 */
export type Order = {
  id: string
  /** The number shown to the person, e.g. PL-2026-1001. */
  no: string
  /** ISO timestamp of when it was placed. */
  placed: string
  status: 'reserved' | 'cancelled'
  lines: OrderLine[]
  address: Address
  contact: { name: string; email: string; phone: string }
  note: string
}

/**
 * The account's own tracker, recorded once it is activated. The tracking screens
 * stay off until this exists: a reservation alone does not switch them on.
 */
export type Tracker = {
  /** ISO timestamp of the activation — the moment tracking started. */
  activated: string
  /** The colour the tracker was reserved in. */
  colour: string
  /** The order that supplied it, so cancelling that order can switch it off again. */
  order: string
}

/** One activity the owner added to the household log, with the icon it shows. */
export type LogKind = { what: string; label: string; icon: string; tone: string }

/** What the account is for. Unset means the person has not been asked yet. */
export type AccountKind = 'pet' | 'business'

export type Account = {
  owner: string
  email: string
  phone: string
  /** Pet Friends handle. Chosen once and never edited. */
  username: string
  /** Where the person lives; places them in their estate group, prints on the ID card and
   * will fill in shop deliveries. */
  address: Address
  theme: Theme
  alerts: boolean
  geofence: boolean
  reminders: boolean
  /** A short buzz when a control is tapped, where the phone supports it. */
  haptics: boolean
  /** Friends updates: estate group posts, comments and likes on your posts.
   * Off means no bell rows and no pushes for Friends, on every device. */
  friendsPush?: boolean
  /** The Market area this account last picked, so another account on the same
   * phone keeps its own. */
  marketArea?: string
  /** True for a grooming business: it skips pet setup and opens on the Market. */
  kind?: AccountKind
  /** Activities this owner added to the household log, each with its own icon. */
  logKinds?: LogKind[]
  /** New names and icons for the default tap buttons, keyed by the kind they keep. */
  tapEdits?: Record<string, { label: string; icon: string }>
  /** Default tap buttons this owner removed, by the kind they came from. */
  tapHidden?: string[]
  /** Tap buttons left out of the daily status, by the kind they came from. */
  dailyOff?: string[]
}

/** The kinds of visit an insurer asks about. Each one changes which documents are needed. */
export type ClaimVisitType =
  | 'Accident'
  | 'Illness'
  | 'Routine / Wellness'
  | 'Surgery / Hospitalisation'
  | 'Specialist / Imaging'

/** One document or detail the claim checklist asks for. */
export type ClaimItemId =
  | 'invoice'
  | 'payment'
  | 'notes'
  | 'details'
  | 'preauth'
  | 'approval'
  | 'history'
  | 'prescription'

/**
 * One insurance claim for the active pet: the visit facts, the documents and
 * the owner's own check marks. It stays on this device with the rest of the
 * pet's records.
 */
export type Claim = {
  id: number
  /** ISO date of the last change, so the list can show the newest first. */
  updated: string
  status: 'draft' | 'ready'
  insurer: string
  policy: string
  treatmentDate: string
  symptomDate: string
  visitType: ClaimVisitType
  amount: string
  /** The doctor visit this claim comes from, when the owner linked one. */
  visitId?: number
  /** "owner" means the owner paid the vet and now claims it back. */
  paidBy: 'owner' | 'vet'
  practice: string
  vetReg: string
  preauth: string
  /** The claim includes medicine the vet handed over. */
  meds: boolean
  /** Days the insurer allows to submit, counted from the treatment date. */
  window: number
  itemFiles: Partial<Record<ClaimItemId, FileData>>
  /** Items the owner has looked at and marked as right. */
  checked: ClaimItemId[]
  /** The "at the vet" tip was closed for this claim. */
  tipDismissed: boolean
}

/** One trip to the doctor: who saw the pet, why, and the receipt for it. */
export type Visit = {
  id: number
  date: string
  doctor: string
  reason: string
  /** Amount paid in Rand. Missing when the owner has not added it yet. */
  amt?: number
  /** The receipt or invoice: a photo, or a PDF in the private store. */
  file: FileData
}

/** A short dated reminder the owner added from the care calendar. */
export type CalendarReminder = {
  id: number
  /** yyyy-mm-dd */
  date: string
  text: string
}

/** A planned vet visit, shown as a reminder and shared on WhatsApp. */
export type Appointment = {
  id: number
  /** yyyy-mm-dd */
  date: string
  /** HH:mm, or blank when the owner has not set a time. */
  time: string
  /** Vet or clinic name. */
  vet: string
  reason: string
}

export type HealthRecord = {
  id: number
  type: string
  date: string
  next: string
  batch: string
  wt: string
  notes: string
  file: FileData
}

export type Credential = { name: string; email: string; salt: string; hash: string; created: string }

export type PetFile = {
  id: number
  title: string
  type: string
  ref: string
  notes: string
  added: string
  file: FileData
}

export type LogEntry = {
  t: string
  who: string
  what: string
  /** The weekly-plan task this entry came from, so the tick stays on that task. */
  task?: number
  /** The sitter tick id when a sitter's Done tap added this entry, so it is not added twice. */
  tickId?: number
}

/** One task in the owner's own weekly plan, on one weekday. */
export type WeekTask = {
  id: number
  /** 0 is Monday and 6 is Sunday, so the week reads the way it is worked. */
  day: number
  what: string
}

export type Expense = { id: number; cat: string; amt: number; date: string; note: string }

export type Place = { id: number; name: string; type: string; note: string }

export type Contact = { id: number; name: string; type: string; phone: string }

export type Extra = { vet?: string; vp?: string; ec?: string; ep?: string }

export type Lost = { last?: string; reward?: string; phone?: string; pin?: string }

/** A local supplier a pet owner has suggested for the Market. */
export type MarketSuggestion = {
  id: number
  name: string
  area: string
  contact: string
  note: string
}

/** A service provider's application for a Market listing, held for owner approval. */
export type MarketListing = {
  id: number
  business: string
  owner: string
  phone: string
  email: string
  /** Suburbs or towns the provider travels to. */
  areas: string
  services: string
  experience: string
  insurance: string
  qualification: string
  vehicle: string
  about: string
  /** Business logo, shown on the Market card. */
  logo?: FileData
  /** Wide cover photo for the top of the listing. */
  cover?: FileData
  /** Extra photos of the business, up to four. */
  gallery?: FileData[]
  /** Optional proof of qualification or insurance, read locally. */
  proof: FileData
  /** The account that sent the application, for matching it to a review. */
  submittedBy: string
  submitted: string
  /** A short note from PetLyfe saying why an application was declined. */
  declineReason?: string
  status: 'pending' | 'approved' | 'rejected'
}

export type Food = { brand?: string; kg?: string; g?: string; start?: string; prices: Record<string, string> }

/** Everything that belongs to one pet: its profile and its own history. */
export type PetData = {
  /** Stable id for switching; the first pet from a single-pet account keeps "pet-1". */
  id: string
  pet: Pet
  vax: Vax[]
  rec: HealthRecord[]
  /** Doctor visits, each with the reason and the receipt. */
  visits: Visit[]
  /** Planned vet appointments, each a reminder until marked done. */
  appts: Appointment[]
  /** Dated reminders added from the care calendar. */
  reminders: CalendarReminder[]
  /** Insurance claims: drafts and ready packets, each with its documents. */
  claims: Claim[]
  files: PetFile[]
  log: LogEntry[]
  /** The owner's own weekly plan for this pet, one list of tasks per day. */
  week: WeekTask[]
  food: Food
  lost: Lost
  /** Null until a tracker is activated for this pet on this device. */
  tracker: Tracker | null
}

/**
 * Everything that belongs to one account.
 *
 * `pets` holds every pet on the account. The pet whose id is `active` is also
 * mirrored in `pet`, `vax`, `rec`, `files`, `log`, `food`, `lost` and
 * `tracker`, so screens read one pet without knowing about the others. The
 * store copies those fields back into the slot before every save.
 */
export type UserData = {
  pet: Pet
  pets: PetData[]
  active: string
  vax: Vax[]
  visits: Visit[]
  appts: Appointment[]
  reminders: CalendarReminder[]
  claims: Claim[]
  files: PetFile[]
  acct: Account
  rec: HealthRecord[]
  log: LogEntry[]
  week: WeekTask[]
  exp: Expense[]
  places: Place[]
  dir: Contact[]
  extra: Extra
  lost: Lost
  food: Food
  market: MarketSuggestion[]
  listings: MarketListing[]
  /** Reminders marked done on this account: key is record id and due date. */
  done: Record<string, string>
  cart: CartLine[]
  orders: Order[]
  /** The active pet's tracker; null until one is activated on this device. */
  tracker: Tracker | null
}

export type AppState = UserData & { users: Credential[] }

/** An estate forum: shared by everyone who lives there, kept on this device. */
export type ForumMember = { email: string; name: string; address: string; joined: string }

export type ForumReply = { id: string; author: string; email: string; text: string; t: string }

export type ForumPost = {
  id: string
  author: string
  email: string
  text: string
  photo?: FileData
  /** How the poster feels, e.g. Loved. */
  feeling?: string
  /** Where the poster is, e.g. Delta Park. */
  place?: string
  /** The poster's pet profile photo, carried with the post. */
  petPhoto?: string | null
  t: string
  replies: ForumReply[]
  /** Emails of the members who liked the post. */
  likes: string[]
}

export type Forum = {
  id: string
  name: string
  estate: string
  address: string
  created: string
  createdBy: { email: string; name: string }
  members: ForumMember[]
  posts: ForumPost[]
}

export type PlaceReview = {
  id: string
  placeId: string
  rating: number
  text: string
  author: string
  /** The account that wrote it — how "your review" is recognised on another device. */
  userId: string
  t: string
}

export type Tab =
  | 'activity'
  | 'profile'
  | 'vax'
  | 'wallet'
  | 'files'
  | 'claims'
  | 'safety'
  | 'market'
  | 'neighbourhood'
  | 'budget'
  | 'settings'
  | 'shop'

export type Group = 'activity' | 'pet' | 'shop' | 'market' | 'neighbourhood'

