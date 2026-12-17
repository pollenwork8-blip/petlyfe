import { Card } from '../../components/ui/Card'
import { Icon } from '../../lib/icons'
import { labelForEntry, logTone } from '../../lib/careLog'
import { petName } from '../../lib/pet'
import { usePet } from '../../store/PetStore'

/** The weekday the weekly plan uses: 0 is Monday and 6 is Sunday. */
const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

/**
 * The week that ends today, from Monday 00:00 to next Monday 00:00.
 * The recap is shown only on Sunday, when all seven days are in.
 */
function thisWeek(now: Date): { start: Date; end: Date } {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - dayIndex(now))
  const end = new Date(start)
  end.setDate(start.getDate() + 7)
  return { start, end }
}

/**
 * Weekly recap: the care logged this week, plus a short note from the pet.
 * On Sunday it shows every week. After the first week (the log holds an entry
 * from before this Monday) it shows on any day. It reads the local log only,
 * so every account gets it for free, even offline.
 */
export function WeeklyRecap() {
  const { state } = usePet()
  const now = new Date()
  const sunday = dayIndex(now) === 6
  const { start, end } = thisWeek(now)
  const afterFirstWeek = state.log.some((entry) => {
    const when = new Date(entry.t)
    return !Number.isNaN(when.getTime()) && when < start
  })
  if (!sunday && !afterFirstWeek) return null

  const entries = state.log.filter((entry) => {
    const when = new Date(entry.t)
    return when >= start && when < end
  })

  const days = new Set(
    entries.map((entry) => new Date(entry.t).toDateString()),
  ).size

  const counts = new Map<string, { label: string; what: string; count: number }>()
  for (const entry of entries) {
    const label = labelForEntry(state.acct, entry.what)
    const row = counts.get(label) ?? { label, what: entry.what, count: 0 }
    row.count += 1
    counts.set(label, row)
  }
  const activities = [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  )
  const shown = activities.slice(0, 5)
  const more = activities.length - shown.length

  const who = petName(state.pet)
  const Who = who.charAt(0).toUpperCase() + who.slice(1)
  const note =
    entries.length === 0
      ? 'No care logged this week yet. One tap for ' + who + ' today still counts.'
      : days >= 6
        ? Who + ' had a full week of care. Thank you for every tap.'
        : days >= 3
          ? Who + ' had a steady week of care. Thank you for showing up.'
          : Who + ' is grateful for the care you logged this week.'

  return (
    <Card className="recap">
      <div className="recap-head">
        <span className="k">{sunday ? 'Sunday recap' : 'Weekly recap'}</span>
        <span className="recap-week">{sunday ? 'This week' : 'So far this week'}</span>
      </div>
      <h3 className="recap-title">{Who + '’s week in care'}</h3>

      <p className="recap-note">
        <Icon name="paw" size={15} />
        <span>{note}</span>
      </p>

      <div className="recap-stats">
        <div className="recap-stat">
          <b>
            {days}
            <span> / 7</span>
          </b>
          <span>Days with care</span>
        </div>
        <div className="recap-stat">
          <b>{entries.length}</b>
          <span>{entries.length === 1 ? 'Entry logged' : 'Entries logged'}</span>
        </div>
      </div>

      {shown.length > 0 && (
        <div className="recap-list">
          {shown.map((row) => (
            <div className="recap-row" key={row.label}>
              <i
                className={'log-dot log-dot-' + logTone(row.what)}
                aria-hidden="true"
              />
              <span className="recap-what">{row.label}</span>
              <span className="recap-count">
                {row.count} {row.count === 1 ? 'time' : 'times'}
              </span>
            </div>
          ))}
          {more > 0 && (
            <span className="recap-more">
              {more === 1 ? '1 more activity' : more + ' more activities'}
            </span>
          )}
        </div>
      )}
    </Card>
  )
}
