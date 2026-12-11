import type { AppState } from '../types'
import { age, fmt } from './format'

/**
 * One flat record for the passport, the reminders list and the calendar. `key`
 * names the record and its due date, so ticking a reminder done leaves a newer
 * date for the same record still visible.
 */
export type FlatRecord = {
  key: string
  type: string
  date: string
  next?: string
  batch?: string
}

export const allRecords = (state: AppState): FlatRecord[] => [
  ...state.vax.map((v) => ({
    key: 'v' + v.id + '|' + (v.next || ''),
    type: v.name,
    date: v.date,
    next: v.next,
  })),
  ...state.rec.map((r) => ({
    key: 'r' + r.id + '|' + (r.next || ''),
    type: r.type,
    date: r.date,
    next: r.next,
    batch: r.batch,
  })),
]

export function passportText(state: AppState): string {
  const { pet, extra } = state
  const lines = allRecords(state)
    .filter((r) => r.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(
      (r) =>
        '• ' +
        r.type +
        ' – ' +
        fmt(r.date) +
        (r.next ? ' (next ' + fmt(r.next) + ')' : '') +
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
