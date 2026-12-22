import { waNum } from './format'
import type { IconName } from './icons'

/**
 * Seller pages for the PetLyfe Shop.
 *
 * The Shop is opening soon, so no real sellers are listed yet. One example
 * shop stays in this list for previews, but the app hides it. When a seller
 * signs up and PetLyfe is ready to list them, add one entry here with their
 * own logo, photos, area and public WhatsApp number or email. The Shop tab
 * builds its tiles and pages from the listed sellers, so a new seller needs
 * no other change.
 */
export type ShopProduct = {
  /** Short product name, shown under the tile or photo. */
  name: string
  /** Photo in public/shop. Real sellers add their own product photos. */
  img?: string
  /** Icon on the flat tile while the product has no photo. */
  icon?: IconName
}

export type ShopSeller = {
  id: string
  business: string
  /** What the business sells, e.g. "Pet shop". */
  trade: string
  /** Town or suburbs the seller serves. */
  area: string
  bio: string
  logo: string
  /** Feature photo in public/shop. Real sellers add their own cover photo. */
  cover?: string
  /** WhatsApp number for questions and orders. The app opens a chat on it. */
  whatsapp?: string
  /** Public email for questions. */
  email?: string
  /** True for an example page that is not a real seller yet. */
  example?: boolean
  products: ShopProduct[]
}

export const SHOP_SELLERS: ShopSeller[] = [
  {
    id: 'paws-and-claws',
    business: 'Paws & Claws',
    trade: 'Pet shop',
    area: 'Bryanston, Johannesburg',
    bio: 'Food, treats, toys and cosy gear for dogs and cats.',
    logo: '/shop/logo.svg',
    // The example shop has no number of its own. Questions go to the PetLyfe
    // care desk until a real seller is listed.
    email: 'care@petlyfe.co.za',
    example: true,
    products: [
      { name: 'Kibble & treats', icon: 'shop' },
      { name: 'Rope toys', icon: 'star' },
      { name: 'Beds & bowls', icon: 'home' },
    ],
  },
]

/** Sellers the app shows. Example shops stay hidden until they go live. */
export const LISTED_SELLERS: ShopSeller[] = SHOP_SELLERS.filter((seller) => !seller.example)

/** Finds a listed seller only, so an example shop never opens from a link. */
export const findSeller = (id: string): ShopSeller | undefined =>
  LISTED_SELLERS.find((seller) => seller.id === id)

/** WhatsApp chat link with the first message already written. */
export function sellerWhatsApp(seller: ShopSeller): string {
  const number = waNum(seller.whatsapp ?? '')
  const text = 'Hi ' + seller.business + ', I saw your shop in PetLyfe. '
  return 'https://wa.me/' + number + '?text=' + encodeURIComponent(text)
}

/** Email link, with a subject that names the shop. */
export function sellerEmailLink(seller: ShopSeller): string {
  const subject = seller.example
    ? 'Question about the example shop in PetLyfe'
    : 'Question about ' + seller.business + ' from PetLyfe'
  return 'mailto:' + (seller.email ?? '') + '?subject=' + encodeURIComponent(subject)
}
