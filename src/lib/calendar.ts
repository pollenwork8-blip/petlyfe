import type { AppState } from '../types'
import { ymd } from './format'
import { petName } from './pet'
import { allRecords } from './records'

const DAY = 864e5

/** Text values in iCalendar are escaped so commas and semicolons stay literal. */
const escape = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** A content line is folded at 75 characters; each continuation starts with a space. */
function fold(line: string): string {
  const parts: string[] = []
  let rest = line
  while (rest.length > 75) {
    parts.push(rest.slice(0, 75))
    rest = rest.slice(75)
  }
  parts.push(rest)
  return parts.join('\r\n ')
}

/** The moment this file was made, in the UTC form the format asks for. */
const stamp = (): string => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

const day = (date: string): string => date.replace(/-/g, '')

const nextDay = (date: string): string => ymd(new Date(new Date(date + 'T00:00:00').getTime() + DAY))

const validDate = (date: string): boolean => !Number.isNaN(new Date(date + 'T00:00:00').getTime())

/**
 * An iCalendar file of every next-due care date, one all-day event each, so the
 * dates already in the records can live in the calendar the person actually uses.
 */
export function careIcs(state: AppState): string {
  const pet = petName(state.pet)
  const due = allRecords(state)
    .filter((record) => record.next && validDate(record.next))
    .sort((a, b) => (a.next ?? '').localeCompare(b.next ?? ''))
    .map((record, index) => ({ ...record, index }))

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PetLyfe//Care dates//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + escape(pet + ' care dates'),
  ]

  for (const record of due) {
    const date = record.next as string
    const title =
      record.kind === 'appt' || record.kind === 'rem'
        ? pet + ': ' + record.type
        : pet + ': ' + record.type + ' due'
    lines.push(
      'BEGIN:VEVENT',
      'UID:care-' + record.index + '-' + day(date) + '@petlyfe',
      'DTSTAMP:' + stamp(),
      'DTSTART;VALUE=DATE:' + day(date),
      'DTEND;VALUE=DATE:' + day(nextDay(date)),
      'SUMMARY:' + escape(title),
      'DESCRIPTION:' + escape('From your PetLyfe records. Log it again once it is done.'),
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escape(title),
      'END:VALARM',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
