import type { Account } from '../types'
import type { IconName } from './icons'

export type CareKind = { what: string; label: string; icon: IconName; tone: string }

/** The one-tap care kinds; the log keeps the full text in `what`. */
export const CARE_KINDS: CareKind[] = [
  { what: 'Fed', label: 'Fed', icon: 'paw', tone: 'feed' },
  { what: 'Medication given', label: 'Meds', icon: 'heart', tone: 'meds' },
  { what: 'Walked', label: 'Walked', icon: 'map', tone: 'walk' },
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

/** The shown name for a stored entry: the old button name, else the text itself. */
export function labelForEntry(acct: Account, what: string): string {
  const kind = careKindsFor(acct).find((item) => item.what === what)
  if (kind) return kind.label
  const base = CARE_KINDS.find((item) => item.what === what)
  return base ? (acct.tapEdits?.[what]?.label ?? base.label) : what
}

/** The icon and colour a weekly-plan task takes on the log tile. */
export function taskLook(what: string): { icon: IconName; tone: string } {
  const key = what.trim().toLowerCase()
  if (/\b(feed|fed|food|meal|breakfast|lunch|dinner|kibble|water)\b/.test(key)) {
    return { icon: 'paw', tone: 'feed' }
  }
  if (/\b(med|meds|medicine|medication|pill|pills|tablet|tablets|dose)\b/.test(key)) {
    return { icon: 'heart', tone: 'meds' }
  }
  if (/\b(walk|walked|run|hike|play|train|training|exercise)\b/.test(key)) {
    return { icon: 'map', tone: 'walk' }
  }
  return { icon: 'paw', tone: 'other' }
}

/** The tile colour an entry belongs to, so the log rows read at a glance. */
export function logTone(what: string): string {
  const key = what.trim().toLowerCase()
  const exact = CARE_KINDS.find((kind) => kind.what.toLowerCase() === key)
  return exact ? exact.tone : taskLook(what).tone
}
