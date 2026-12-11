import type { FileData, MarketListing } from '../types'

/**
 * The admin side of the listing queue. The list and the decisions go through a
 * server function that holds the service key, so a browser never reads another
 * person's contact details or proof.
 */
export type ListingRequest = { email: string; listing: MarketListing }

type ListingRow = {
  id: number
  business: string
  owner: string
  phone: string
  email: string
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
  proof_name: string
  proof_type: string
  proof_path: string
  proof_url: string
  status: MarketListing['status']
  decline_reason: string
  submitted_at: string
}

const image = (url: string | null): FileData =>
  url ? { name: '', type: 'image/jpeg', data: url } : null

const toListing = (row: ListingRow): MarketListing => ({
  id: Number(row.id),
  business: row.business,
  owner: row.owner,
  phone: row.phone,
  email: row.email,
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
  proof: row.proof_path
    ? { name: row.proof_name, type: row.proof_type, data: row.proof_url, path: row.proof_path }
    : null,
  submittedBy: row.email,
  submitted: row.submitted_at.slice(0, 10),
  status: row.status,
  declineReason: row.decline_reason || undefined,
})

/** Every application, newest first. Null means the key or the connection failed. */
export async function loadListingRequests(
  adminKey: string,
): Promise<ListingRequest[] | null> {
  try {
    const response = await fetch('/api/listings', {
      headers: { 'x-admin-key': adminKey },
      cache: 'no-store',
    })
    if (!response.ok) return null
    const rows = (await response.json()) as ListingRow[]
    return rows.map((row) => ({ email: row.email, listing: toListing(row) }))
  } catch {
    return null
  }
}

/** Approves, declines, or reopens one application. */
export async function decideListing(
  adminKey: string,
  id: number,
  status: MarketListing['status'],
  reason = '',
): Promise<boolean> {
  try {
    const response = await fetch('/api/listings', {
      method: 'POST',
      headers: { 'x-admin-key': adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, reason }),
    })
    return response.ok
  } catch {
    return false
  }
}
