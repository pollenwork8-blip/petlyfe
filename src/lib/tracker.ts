import type { Order, Tracker } from '../types'

/** The catalogue id of the only device that produces tracking readings. */
export const TRACKER_PRODUCT = 'tracker'

/** Whether an order contains the tracker at all, cancelled or not. */
export const holdsTracker = (order: Order): boolean =>
  order.lines.some((line) => line.product === TRACKER_PRODUCT)

/**
 * The newest order that still holds a tracker. Cancelling that order frees this, so
 * tracking can never outlive the reservation it came from.
 */
export function trackerOrder(orders: Order[]): Order | undefined {
  return orders.find((order) => order.status === 'reserved' && holdsTracker(order))
}

export const hasTracker = (orders: Order[]): boolean => Boolean(trackerOrder(orders))

/**
 * Tracking only runs while a tracker is activated on this device: a reservation
 * alone does not switch the readings on.
 */
export const isTrackerActive = (tracker: Tracker | null): boolean => Boolean(tracker?.activated)

/** What activating an order's tracker records: the colour it was reserved in. */
export function activationFor(order: Order): Tracker | null {
  const line = order.lines.find((entry) => entry.product === TRACKER_PRODUCT)
  if (!line) return null
  return { activated: new Date().toISOString(), colour: line.colour, order: order.no }
}

/** “Active since 5 March 2026” — the day the tracker was switched on. */
export const activatedOn = (tracker: Tracker): string =>
  new Date(tracker.activated).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
