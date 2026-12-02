import type { MarketListing } from '../types'
import { waNum } from './format'
import { loadStore } from './storage'

/** An approved listing with the account it belongs to. */
export type MarketProvider = { key: string; email: string; listing: MarketListing }

/**
 * Approved listings from the other accounts on this device. The console writes
 * decisions into those accounts, so the owner's Market reads them from the store.
 */
export function approvedProviders(exceptEmail?: string | null): MarketProvider[] {
  const store = loadStore()
  const providers: MarketProvider[] = []
  for (const [email, data] of Object.entries(store.data)) {
    if (email === exceptEmail) continue
    for (const listing of data.listings ?? []) {
      if (listing.status === 'approved') {
        providers.push({ key: email + ':' + listing.id, email, listing })
      }
    }
  }
  return providers.sort((a, b) => a.listing.business.localeCompare(b.listing.business))
}

/** Opens a chat with the groomer, addressed by the number on their application. */
export function providerWhatsApp(listing: MarketListing): string {
  const text = `Hi ${listing.business}, I found you on PetLyfe’s Market. I’d like to book a mobile groom at home for my pet.`
  const number = waNum(listing.phone)
  return (number ? 'https://wa.me/' + number : 'https://wa.me/') + '?text=' + encodeURIComponent(text)
}
