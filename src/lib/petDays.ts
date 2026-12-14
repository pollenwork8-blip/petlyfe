/**
 * Popular dog and cat days.
 *
 * Each day keeps the same month and day every year, so the list needs no table
 * of dates. The care calendar shows them, and api/reminders.ts sends one push
 * message on the morning of each one.
 *
 * The names and dates are the published ones: the AVMA pet awareness calendar
 * and the pet-sitter association calendars for the pet days, and the World
 * Health Organization for World Rabies Day.
 */
export type PetDay = {
  /** Month and day, as mm-dd. */
  md: string
  name: string
  /** One short line, used in the push and in the day's details. */
  line: string
}

export const PET_DAYS: PetDay[] = [
  { md: '02-20', name: 'Love Your Pet Day', line: 'Give your pet one extra minute today.' },
  { md: '03-23', name: 'National Puppy Day', line: 'The first year sets up the care that follows.' },
  { md: '03-28', name: 'Respect Your Cat Day', line: 'Let the cat choose the pace today.' },
  { md: '04-11', name: 'National Pet Day', line: 'Today is for the pet in your life.' },
  { md: '04-30', name: 'Adopt a Shelter Pet Day', line: 'A shelter pet needs a home every day.' },
  { md: '06-04', name: 'Hug Your Cat Day', line: 'A calm cat is the one that sits with you.' },
  { md: '07-31', name: 'National Mutt Day', line: 'Every mix has a story.' },
  { md: '08-08', name: 'International Cat Day', line: 'Cats need their records too.' },
  { md: '08-15', name: 'Check the Chip Day', line: 'Check the microchip number saved in your pet record.' },
  { md: '08-17', name: 'Black Cat Appreciation Day', line: 'Give the black cat a second look.' },
  { md: '08-26', name: 'International Dog Day', line: 'One walk becomes a habit.' },
  { md: '09-28', name: 'World Rabies Day', line: 'A rabies vaccination protects your pet and your home.' },
  { md: '10-04', name: 'World Animal Day', line: 'One day for every animal.' },
]

/** The days of one month, as yyyy-mm-dd dates. The month counts from zero. */
export function petDaysInMonth(year: number, month: number): { date: string; day: PetDay }[] {
  const mm = String(month + 1).padStart(2, '0')
  return PET_DAYS.filter((day) => day.md.startsWith(mm + '-')).map((day) => ({
    date: year + '-' + mm + '-' + day.md.slice(3),
    day,
  }))
}

/** The day that falls on this date, or null. The date is yyyy-mm-dd. */
export function petDayOn(date: string): PetDay | null {
  const md = date.slice(5, 10)
  return PET_DAYS.find((day) => day.md === md) ?? null
}

/** The next day on or after this date, or null within a year. */
export function nextPetDay(date: string): { date: string; day: PetDay } | null {
  const parts = date.split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null
  const [year, month, day] = parts
  for (let ahead = 0; ahead < 366; ahead++) {
    const when = new Date(Date.UTC(year, month - 1, day + ahead)).toISOString().slice(0, 10)
    const found = petDayOn(when)
    if (found) return { date: when, day: found }
  }
  return null
}
