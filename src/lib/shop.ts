import type { Order } from '../types'

/**
 * The one thing PetLyfe sells directly today: the 4G GPS tracker. It has no price
 * yet — pricing is confirmed before launch, so the shop only joins the waitlist.
 */
export type ShopProduct = {
  id: string
  name: string
  sub: string
  colours: { name: string; hex: string; filter: string }[]
}

export const TRACKER: ShopProduct = {
  id: 'tracker',
  name: 'PetLyfe 4G GPS tracker',
  sub: 'Collar-mounted · 4G + GPS · built for this app',
  // The product photos are of the lime device, so the other colourways are shown
  // by shifting that photo. The filters are tuned by eye against each swatch:
  // Lime is the photo as shot, and the rest stay muted rather than neon.
  colours: [
    { name: 'Sand', hex: '#D9CDBD', filter: 'hue-rotate(-50deg) saturate(0.22) brightness(0.86)' },
    { name: 'Orange', hex: '#F28A3C', filter: 'hue-rotate(-58deg) saturate(1.15) brightness(0.8)' },
    { name: 'Sage', hex: '#A8C99A', filter: 'hue-rotate(18deg) saturate(0.5) brightness(0.86)' },
    { name: 'Forest', hex: '#6F8B6B', filter: 'hue-rotate(28deg) saturate(0.55) brightness(0.72)' },
    { name: 'Rose', hex: '#E8A9B0', filter: 'hue-rotate(-82deg) saturate(0.7) brightness(0.87)' },
    { name: 'Lime', hex: '#D4F36A', filter: 'none' },
  ],
}

/** The Shop tab is open while the shop itself gets ready. */
export const SHOP_ENABLED = true

/** The tracker stays on the waitlist until Ozow raises the site's payment limit. */
export const TRACKER_WAITLIST_ONLY = true

export const DEFAULT_COLOUR = 'Lime'

export const colourHex = (name: string): string =>
  TRACKER.colours.find((colour) => colour.name === name)?.hex ?? TRACKER.colours[0].hex

/**
 * The photo filter that shows the lime product photo as the chosen colourway.
 * The image is a cut-out on transparency, so the filter touches the device only.
 */
export const colourFilter = (name: string): string =>
  TRACKER.colours.find((colour) => colour.name === name)?.filter ?? 'none'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const emailProblem = (email: string): string | null =>
  EMAIL.test(email.trim()) ? null : 'Enter a valid email address'

export const placedOn = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export const orderStatus = (order: Order): string =>
  order.status === 'cancelled' ? 'Cancelled' : 'Reserved'
