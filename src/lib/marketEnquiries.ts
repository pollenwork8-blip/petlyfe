import { supabase } from './supabase'

/**
 * A groomer's claim of a PetLyfe pick profile. Bookings now start from the
 * groomer's own WhatsApp, so the only message the app sends is a claim. It goes
 * to the PetLyfe database and is read in the admin console.
 *
 * Anyone may send one. The list and the close action go through the admin
 * function, which checks the admin key, so contact details stay private.
 */
export type MarketEnquiry = {
  id: string
  /** Business the enquiry is about, as the seed card shows it. */
  business: string
  /** Older rows may still say 'enquiry'; the app only sends claims now. */
  kind: 'enquiry' | 'claim' | 'seller'
  /** The person's name and how to reach them. */
  name: string
  contact: string
  suburb: string
  message: string
  created: string
  status: 'new' | 'done'
}

export type EnquiryDraft = {
  business: string
  groomerId: string
  name: string
  contact: string
  suburb: string
  message: string
}

type EnquiryRow = {
  id: string
  business: string
  groomer_id?: string
  kind: 'enquiry' | 'claim'
  name: string
  contact: string
  suburb: string
  message: string
  created_at: string
  status: 'new' | 'done'
}

const toEnquiry = (row: EnquiryRow): MarketEnquiry => ({
  id: row.id,
  business: row.business,
  kind: row.groomer_id === 'shop-seller' ? 'seller' : row.kind,
  name: row.name,
  contact: row.contact,
  suburb: row.suburb,
  message: row.message,
  created: row.created_at,
  status: row.status,
})

/** Sends one claim. It holds who wrote it, when the account is signed in. */
export async function sendClaim(draft: EnquiryDraft): Promise<'sent' | 'failed'> {
  let email = ''
  try {
    const { data } = await supabase.auth.getSession()
    email = data.session?.user.email ?? ''
  } catch {
    /* no session: the claim still goes, without a reply address */
  }
  try {
    const { error } = await supabase.from('market_enquiries').insert({
      business: draft.business,
      groomer_id: draft.groomerId,
      kind: 'claim',
      name: draft.name.trim(),
      contact: draft.contact.trim(),
      suburb: draft.suburb.trim(),
      message: draft.message.trim(),
      user_email: email,
    })
    return error ? 'failed' : 'sent'
  } catch {
    return 'failed'
  }
}

/**
 * Reads every enquiry for the admin console. Null means the request was
 * refused: the admin key is wrong or missing, or the app is offline.
 * The list is read by a server function, so a browser never holds the
 * service key and cannot read other people's contact details.
 */
export async function loadEnquiries(adminKey: string): Promise<MarketEnquiry[] | null> {
  try {
    const response = await fetch('/api/enquiries', {
      headers: { 'x-admin-key': adminKey },
      cache: 'no-store',
    })
    if (!response.ok) return null
    const rows = (await response.json()) as EnquiryRow[]
    return rows.map(toEnquiry)
  } catch {
    return null
  }
}

/** Marks one enquiry as handled. */
export async function closeEnquiry(adminKey: string, id: string): Promise<boolean> {
  try {
    const response = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'x-admin-key': adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    return response.ok
  } catch {
    return false
  }
}
