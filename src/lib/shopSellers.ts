import { waNum } from './format'

/**
 * Seller pages for the PetLyfe Shop.
 *
 * The Shop is opening soon, so no real sellers are listed yet. One example
 * shop shows how a page looks. When a seller signs up and PetLyfe is ready to
 * list them, add one entry here with their own logo, photos, area and public
 * WhatsApp number or email. The Shop tab builds its tiles and pages from this
 * list, so a new seller needs no other change.
 */
export type ShopProduct = {
  /** Short product name, shown under the photo. */
  name: string
  /** Photo in public/shop. */
  img: string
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
  cover: string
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
    cover: '/shop/feature.jpg',
    // The example shop has no number of its own. Questions go to the PetLyfe
    // care desk until a real seller is listed.
    email: 'care@petlyfe.co.za',
    example: true,
    products: [
      { name: 'Kibble & treats', img: '/shop/food.jpg' },
      { name: 'Rope toys', img: '/shop/toys.jpg' },
      { name: 'Beds & bowls', img: '/shop/beds.jpg' },
    ],
  },
]

export const findSeller = (id: string): ShopSeller | undefined =>
  SHOP_SELLERS.find((seller) => seller.id === id)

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
