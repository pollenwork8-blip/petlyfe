import type { Account } from '../types'
import type { IconName } from './icons'

export type CareKind = { what: string; label: string; icon: IconName; tone: string }

/** The one-tap care kinds; the log keeps the full text in `what`. */
export const CARE_KINDS: CareKind[] = [
  { what: 'Fed', label: 'Fed', icon: 'paw', tone: 'feed' },
  { what: 'Medication given', label: 'Meds', icon: 'heart', tone: 'meds' },
  { what: 'Walked', label: 'Walked', icon: 'map', tone: 'walk' },
]

/** The icons an owner can pick for an activity of their own. */
export const ICON_CHOICES: IconName[] = [
  'paw',
  'heart',
  'map',
  'clock',
  'star',
  'cake',
  'home',
  'bell',
  'users',
  'shop',
  'camera',
  'moon',
  'sparkle',
  'shield',
  'pin',
  'clip',
]

/** The three defaults, then the activities this owner added, each with its icon. */
export function careKindsFor(acct: Account): CareKind[] {
  return [
    ...CARE_KINDS,
    ...(acct.logKinds ?? []).map((kind) => ({ ...kind, icon: kind.icon as IconName })),
  ]
}

/** The tile colour an entry belongs to, so the log rows read at a glance. */
export function logTone(what: string): string {
  const key = what.trim().toLowerCase()
  return CARE_KINDS.find((kind) => kind.what.toLowerCase() === key)?.tone ?? 'other'
}
