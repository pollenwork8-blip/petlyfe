import type { IconName } from './icons'

export type CareKind = { what: string; label: string; icon: IconName; tone: string }

/** The one-tap care kinds; the log keeps the full text in `what`. */
export const CARE_KINDS: CareKind[] = [
  { what: 'Fed', label: 'Fed', icon: 'paw', tone: 'feed' },
  { what: 'Medication given', label: 'Meds', icon: 'heart', tone: 'meds' },
  { what: 'Walked', label: 'Walked', icon: 'map', tone: 'walk' },
]

/** The tile colour an entry belongs to, so the log rows read at a glance. */
export function logTone(what: string): string {
  const key = what.trim().toLowerCase()
  return CARE_KINDS.find((kind) => kind.what.toLowerCase() === key)?.tone ?? 'other'
}
