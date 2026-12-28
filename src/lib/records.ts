import type { AppState } from '../types'
import { age, fmt } from './format'

/**
 * One flat record for the passport, the reminders list and the calendar. `key`
 * names the record and its due date, so ticking a reminder done leaves a newer
 * date for the same record still visible.
 */
export type FlatRecord = {
  key: string
  /** Where the reminder comes from: a vaccine, a health record, an appointment or the calendar. */
  kind: 'vax' | 'rec' | 'appt' | 'rem'
  type: string
  date: string
  next?: string
  batch?: string
  /** Vet appointment time (HH:mm), clinic name and reason. */
  time?: string
  vet?: string
  reason?: string
}

/** The done-map key for one vaccination and its due date. */
export const vaxDoneKey = (v: { id: number; next?: string }): string =>
  'v' + v.id + '|' + (v.next || '')

/** The done-map key for one health record and its due date. */
export const recDoneKey = (r: { id: number; next?: string }): string =>
  'r' + r.id + '|' + (r.next || '')

/** The done-map key for one vet appointment and its date. */
export const apptDoneKey = (a: { id: number; date: string }): string =>
  'a' + a.id + '|' + a.date

/** The done-map key for one calendar reminder and its date. */
export const remDoneKey = (r: { id: number; date: string }): string =>
  'm' + r.id + '|' + r.date

/** Delete a calendar reminder and its done mark, so it leaves every list. */
export function dropReminder(draft: AppState, reminder: { id: number; date: string }): void {
  draft.reminders = (draft.reminders ?? []).filter((item) => item.id !== reminder.id)
  delete draft.done[remDoneKey(reminder)]
}

/** Name of an appointment with its clinic and time, as shown on screen. */
export const apptLabel = (a: { vet?: string; time?: string }): string =>
  'Vet appointment' +
  (a.vet ? ' · ' + a.vet : '') +
  (a.time ? ' at ' + a.time : '')

/** Appointment details as plain text, ready to send on WhatsApp. */
export function apptText(
  pet: string,
  a: { date: string; time?: string; vet?: string; reason?: string },
): string {
  const lines = [
    'Vet appointment for ' + pet + ':',
    fmt(a.date) + (a.time ? ' at ' + a.time : ''),
  ]
  if (a.vet) lines.push('At: ' + a.vet)
  if (a.reason) lines.push('For: ' + a.reason)
  return lines.join('\n')
}

/** One reminder as plain text, ready to send on WhatsApp. */
export function reminderShareText(pet: string, record: FlatRecord): string {
  if (record.kind === 'appt') {
    return apptText(pet, {
      date: record.date,
      time: record.time,
      vet: record.vet,
      reason: record.reason,
    })
  }
  if (record.kind === 'rem') return pet + ': ' + record.type + ' on ' + fmt(record.date)
  return pet + ': ' + record.type + ' due ' + fmt(record.next)
}

export const allRecords = (state: AppState): FlatRecord[] => [
  ...state.vax.map((v) => ({
    key: vaxDoneKey(v),
    kind: 'vax' as const,
    type: v.name,
    date: v.date,
    next: v.next,
  })),
  ...state.rec.map((r) => ({
    key: recDoneKey(r),
    kind: 'rec' as const,
    type: r.type,
    date: r.date,
    next: r.next,
    batch: r.batch,
  })),
  ...(state.appts ?? []).map((a) => ({
    key: apptDoneKey(a),
    kind: 'appt' as const,
    type: apptLabel(a),
    date: a.date,
    next: a.date,
    vet: a.vet,
    time: a.time,
    reason: a.reason,
  })),
  ...(state.reminders ?? []).map((r) => ({
    key: remDoneKey(r),
    kind: 'rem' as const,
    type: r.text,
    date: r.date,
    next: r.date,
  })),
]

export function passportText(state: AppState): string {
  const { pet, extra } = state
  const lines = allRecords(state)
    .filter((r) => r.date && r.kind !== 'rem')
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(
      (r) =>
        '• ' +
        r.type +
        ' – ' +
        fmt(r.date) +
        (r.next && r.next !== r.date ? ' (next ' + fmt(r.next) + ')' : '') +
        (r.batch ? ' batch ' + r.batch : ''),
    )
    .join('\n')

  return (
    'PET PASSPORT\n' +
    (pet.name.trim() || 'Pet') +
    ' · ' +
    pet.gender +
    ' · ' +
    age(pet.birthday) +
    '\nBorn: ' +
    fmt(pet.birthday) +
    '\nMicrochip: ' +
    (pet.microchip || '—') +
    '\n\nVaccinations & treatments:\n' +
    (lines || '—') +
    '\n\nVet: ' +
    (extra.vet || '—') +
    ' ' +
    (extra.vp || '') +
    '\nEmergency contact: ' +
    (extra.ec || '—') +
    ' ' +
    (extra.ep || '')
  )
}

export function lostText(state: AppState): string {
  const { pet, lost, acct } = state
  return (
    'MISSING: ' +
    (pet.name.trim() || 'Pet') +
    '\n' +
    pet.gender +
    ' · ' +
    age(pet.birthday) +
    (pet.breed ? ' · ' + pet.breed : '') +
    '\nMicrochip: ' +
    (pet.microchip || '—') +
    '\nLast seen: ' +
    (lost.last || '—') +
    (lost.pin ? '\nMap: https://maps.google.com/?q=' + lost.pin : '') +
    (lost.reward ? '\nReward: R' + lost.reward : '') +
    '\nCall/WhatsApp: ' +
    (lost.phone || acct.phone || '—') +
    '\nPlease share in your suburb and estate groups.'
  )
}
