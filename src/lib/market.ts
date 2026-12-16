import type { FileData, MarketListing } from '../types'
import { fmt, waNum } from './format'
import { LISTINGS_OPEN } from './listing'
import { supabase } from './supabase'

/**
 * The Market in the live app, open to anyone. A groomer can open this address on
 * any phone to look up a listed business, and can send it to customers.
 */
export const MARKET_LINK = 'https://www.petlyfe.co.za/app?tab=market'

/** An approved listing with the account it belongs to. */
export type MarketProvider = { key: string; email: string; listing: MarketListing }

/**
 * Approved listings from every account, read from the PetLyfe database. A
 * decision made in the admin console reaches every phone, which is why the
 * Market no longer reads the other accounts saved in this browser.
 *
 * Null means the read failed (offline, or the table is not there yet), so the
 * screen can keep showing the copy it already had.
 */
export async function loadApprovedProviders(): Promise<MarketProvider[] | null> {
  try {
    const { data, error } = await supabase
      .from('market_listings')
      .select(
        'id,business,phone,areas,services,experience,insurance,qualification,vehicle,about,logo,cover,gallery,status,submitted_at',
      )
      .eq('status', 'approved')
      .order('business')
    if (error || !data) return null
    return (data as ListingRow[]).map((row) => ({
      key: String(row.id),
      email: '',
      listing: toListing(row),
    }))
  } catch {
    return null
  }
}

type ListingRow = {
  id: number
  business: string
  phone: string
  areas: string
  services: string
  experience: string
  insurance: string
  qualification: string
  vehicle: string
  about: string
  logo: string | null
  cover: string | null
  gallery: string[] | null
  status: MarketListing['status']
  submitted_at: string
}

type PrivateRow = {
  listing_id: number
  owner: string
  email: string
  proof: FileData
  decline_reason: string
}

const image = (url: string | null): FileData =>
  url ? { name: '', type: 'image/jpeg', data: url } : null

/** A database row as the screens know a listing. */
function toListing(row: ListingRow, priv?: PrivateRow): MarketListing {
  return {
    id: Number(row.id),
    business: row.business,
    owner: priv?.owner ?? '',
    phone: row.phone,
    email: priv?.email ?? '',
    areas: row.areas,
    services: row.services,
    experience: row.experience,
    insurance: row.insurance,
    qualification: row.qualification,
    vehicle: row.vehicle,
    about: row.about,
    logo: image(row.logo),
    cover: image(row.cover),
    gallery: (row.gallery ?? []).filter(Boolean).map(image),
    proof: priv?.proof ?? null,
    submittedBy: '',
    submitted: row.submitted_at.slice(0, 10),
    status: row.status,
    declineReason: priv?.decline_reason || undefined,
  }
}

/**
 * This account's own application, whatever its status. Undefined means the
 * read failed and the screen should keep its local copy; null means the account
 * has no application, so the "Ask to be listed" card can show.
 */
export async function loadMyListing(): Promise<MarketListing | null | undefined> {
  try {
    const { data: session } = await supabase.auth.getSession()
    if (!session.session) return undefined
    const { data, error } = await supabase
      .from('market_listings')
      .select(
        'id,business,phone,areas,services,experience,insurance,qualification,vehicle,about,logo,cover,gallery,status,submitted_at',
      )
      .eq('submitted_by', session.session.user.id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) return undefined
    if (!data) return null
    const row = data as ListingRow
    const { data: priv } = await supabase
      .from('market_listing_private')
      .select('listing_id,owner,email,proof,decline_reason')
      .eq('listing_id', row.id)
      .maybeSingle()
    return toListing(row, (priv as PrivateRow | null) ?? undefined)
  } catch {
    return undefined
  }
}

/**
 * Sends an application, or sends a declined one again. The owner is taken from
 * the signed-in account, so a listing can never be filed under another person.
 * Photos are uploaded by the form before this runs.
 */
export async function saveListing(listing: MarketListing): Promise<boolean> {
  try {
    const { data: session } = await supabase.auth.getSession()
    if (!session.session) return false
    const now = new Date().toISOString()
    const row = {
      business: listing.business,
      phone: listing.phone,
      areas: listing.areas,
      services: listing.services,
      experience: listing.experience,
      insurance: listing.insurance,
      qualification: listing.qualification,
      vehicle: listing.vehicle,
      about: listing.about,
      logo: listing.logo?.data || null,
      cover: listing.cover?.data || null,
      gallery: (listing.gallery ?? []).map((photo) => photo?.data).filter(Boolean),
      status: 'pending' as const,
      submitted_at: now,
      updated_at: now,
    }
    const { data: saved, error: saveError } = await supabase
      .from('market_listings')
      .update(row)
      .eq('id', listing.id)
      .select('id')
    if (saveError) return false
    if (!saved?.length) {
      const { error: insertError } = await supabase.from('market_listings').insert({
        id: listing.id,
        ...row,
      })
      if (insertError) return false
    }
    const { error: privateError } = await supabase
      .from('market_listing_private')
      .upsert(
        {
          listing_id: listing.id,
          owner: listing.owner,
          email: listing.email,
          // A private file is named by its path. A signed link would expire.
          proof: listing.proof
            ? {
                name: listing.proof.name,
                type: listing.proof.type,
                path: listing.proof.path ?? '',
              }
            : null,
          decline_reason: '',
        },
        { onConflict: 'listing_id' },
      )
    return !privateError
  } catch {
    return false
  }
}

/** Withdraws an application that has not been approved. */
export async function withdrawListing(id: number): Promise<boolean> {
  try {
    const { error } = await supabase.from('market_listings').delete().eq('id', id)
    return !error
  } catch {
    return false
  }
}

/** What the customer tells the groomer before the chat opens. */
export type BookingDetails = { pet: string; suburb: string; day: string; service: string }

/**
 * The WhatsApp chat with the groomer, carrying the pet, the suburb, the day and
 * the service, so the groomer has the booking in the first message. Empty
 * fields are left out rather than sent blank. The app link ends the message so
 * the groomer can find PetLyfe. The claim invite is added while listing sign-up
 * is open.
 */
export function bookingWhatsApp(
  business: string,
  phone: string,
  details?: BookingDetails,
): string {
  let text = `Hi ${business}, I found you on PetLyfe’s Market. I’d like to book a mobile groom at home for my pet.`
  if (details) {
    const rows: [string, string][] = [
      ['Pet', details.pet],
      ['Suburb', details.suburb],
      ['Preferred day', details.day ? fmt(details.day) : ''],
      ['Service', details.service],
    ]
    const filled = rows.filter(([, value]) => value.trim())
    if (filled.length) {
      text += '\n\n' + filled.map(([label, value]) => `${label}: ${value.trim()}`).join('\n')
    }
  }
  text += '\n\nPetLyfe app: ' + MARKET_LINK
  if (LISTINGS_OPEN) {
    text +=
      '\n\nIs this your business? Claim your listing on PetLyfe: open the app, find your profile and tap “Claim this profile”.'
  }
  const number = waNum(phone)
  return (number ? 'https://wa.me/' + number : 'https://wa.me/') + '?text=' + encodeURIComponent(text)
}
