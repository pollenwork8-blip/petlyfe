const DASH = '—'

/** R1 234.56 — cents kept, thousands spaced. */
export const rand = (value: number): string => {
  const [whole, cents] = Math.abs(value).toFixed(2).split('.')
  return (value < 0 ? '-R' : 'R') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + '.' + cents
}

export const fmt = (d?: string): string =>
  d
    ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : DASH

export const ymd = (d: Date): string =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')

export const today = (): string => ymd(new Date())

export const dleft = (d: string): number =>
  Math.round((new Date(d + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()) / 864e5)

export function age(birthday: string, on: Date = new Date()): string {
  const n = on
  const d = new Date(birthday + 'T00:00:00')
  let m = (n.getFullYear() - d.getFullYear()) * 12 + n.getMonth() - d.getMonth()
  // A month that is shorter than the birthday day counts on its last day.
  const lastDay = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()
  if (n.getDate() < Math.min(d.getDate(), lastDay)) m--
  const y = Math.floor(m / 12)
  m %= 12
  return (y ? y + ' yr ' : '') + m + ' mo'
}

/** True on the pet's monthly birthday: the same day of the month as the
 *  birthday, or the last day in a month that has fewer days. */
export function isMonthlyBirthday(birthday: string, on: Date = new Date()): boolean {
  if (!birthday) return false
  const d = new Date(birthday + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return false
  const start = new Date(on.getFullYear(), on.getMonth(), on.getDate())
  if (d.getTime() > start.getTime()) return false
  const lastDay = new Date(on.getFullYear(), on.getMonth() + 1, 0).getDate()
  return on.getDate() === Math.min(d.getDate(), lastDay)
}

export function bdayIn(birthday: string): number {
  const n = new Date()
  n.setHours(0, 0, 0, 0)
  const d = new Date(birthday + 'T00:00:00')
  let x = new Date(n.getFullYear(), d.getMonth(), d.getDate())
  if (x < n) x = new Date(n.getFullYear() + 1, d.getMonth(), d.getDate())
  return Math.round((x.getTime() - n.getTime()) / 864e5)
}

export const wa = (text: string): string => 'https://wa.me/?text=' + encodeURIComponent(text)

export const waNum = (phone: string): string => {
  const p = phone.replace(/[^0-9]/g, '')
  return p.startsWith('0') ? '27' + p.slice(1) : p
}

export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return minutes + ' min ago'
  const hours = Math.round(minutes / 60)
  if (hours < 24) return hours + ' h ago'
  const days = Math.round(hours / 24)
  if (days < 7) return days + ' d ago'
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
