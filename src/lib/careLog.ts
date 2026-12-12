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

/**
 * The three defaults the owner kept, then the activities the owner added, each
 * with its icon. A default keeps its stored name in `what`, so old entries still
 * match after a rename; only the name and icon on the tile change.
 */
export function careKindsFor(acct: Account): CareKind[] {
  const edits = acct.tapEdits ?? {}
  const hidden = acct.tapHidden ?? []
  return [
    ...CARE_KINDS.filter((kind) => !hidden.includes(kind.what)).map((kind) => {
      const edit = edits[kind.what]
      return edit ? { ...kind, label: edit.label, icon: edit.icon as IconName } : kind
    }),
    ...(acct.logKinds ?? []).map((kind) => ({ ...kind, icon: kind.icon as IconName })),
  ]
}

/** The tile colour an entry belongs to, so the log rows read at a glance. */
export function logTone(what: string): string {
  const key = what.trim().toLowerCase()
  return CARE_KINDS.find((kind) => kind.what.toLowerCase() === key)?.tone ?? 'other'
}
