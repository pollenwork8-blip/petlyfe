import { useEffect, useState } from 'react'
import { Card } from '../components/ui/Card'
import { Tag } from '../components/ui/Tag'
import { age, dleft, today, ymd } from '../lib/format'
import { Icon } from '../lib/icons'
import { petName } from '../lib/pet'
import { allRecords } from '../lib/records'
import { usePet } from '../store/PetStore'
import type { Tab } from '../types'

/** Days ahead that still count as coming up on the Today card. */
const SOON_DAYS = 7
/** Most rows the card lists before it points to the full list. */
const MAX_ROWS = 3

/** Monday first, the same weekday rule the weekly plan uses. */
const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

/** The day this account closed the card, kept on the phone so it works offline. */
const offKey = (who: string): string => 'petlyfe.today.off.' + who

function readOff(who: string): string {
  try {
    return localStorage.getItem(offKey(who)) ?? ''
  } catch {
    return ''
  }
}

function dueLabel(left: number): string {
  if (left < 0) {
    const days = Math.abs(left)
    return days + (days === 1 ? ' day overdue' : ' days overdue')
  }
  if (left === 0) return 'Due today'
  return 'In ' + left + (left === 1 ? ' day' : ' days')
}

type TodayCardProps = {
  /** Open the screen that holds the item the user tapped. */
  onOpen: (tab: Tab) => void
}

/**
 * Today card on the home screen. On a new day it shows due dates and
 * reminders first, then today's plan, then the pet's age. It reads only what
 * is already on the phone, so it works offline. The close button hides it
 * until the next day.
 */
export function TodayCard({ onOpen }: TodayCardProps) {
  const { state, session } = usePet()
  const who = session || state.acct.email || 'local'
  const current = today()
  const [off, setOff] = useState(() => readOff(who))

  useEffect(() => {
    setOff(readOff(who))
  }, [who])

  if (off === current) return null

  const now = new Date()
  const name = petName(state.pet)
  const owner = String(state.acct.owner ?? '').trim()
  const hour = now.getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const greeting = owner ? hello + ', ' + owner : hello

  const dismiss = () => {
    setOff(current)
    try {
      localStorage.setItem(offKey(who), current)
    } catch {
      /* storage unavailable: the card stays hidden for this visit */
    }
  }

  // Overdue dates, dates due today, and dates in the next few days. Dates
  // marked done on the reminders list stay hidden until their date changes.
  const due = allRecords(state)
    .flatMap((record) => {
      if (!record.next || state.done?.[record.key]) return []
      const left = dleft(record.next)
      return left <= SOON_DAYS ? [{ ...record, next: record.next, left }] : []
    })
    .sort((a, b) => a.next.localeCompare(b.next))

  const tasks = (state.week ?? []).filter((task) => task.day === dayIndex(now))
  const isDone = (id: number): boolean =>
    (state.log ?? []).some((entry) => {
      if (entry.task !== id) return false
      const when = new Date(entry.t)
      return !Number.isNaN(when.getTime()) && ymd(when) === current
    })

  const ageText = state.pet.birthday ? age(state.pet.birthday) : ''
  const kind = due.length > 0 ? 'due' : tasks.length > 0 ? 'plan' : ageText ? 'age' : null

  const headDate = now.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const dueTitle = due.some((item) => item.left < 0)
    ? 'Care is due'
    : due[0]?.left === 0
      ? 'Due today'
      : 'Coming up soon'

  return (
    <Card className="today-card">
      <div className="today-head">
        <div className="today-greet">{greeting}</div>
        <button
          type="button"
          className="today-x"
          aria-label="Close for today"
          onClick={dismiss}
        >
          ×
        </button>
      </div>
      <div className="k with-ic today-date">
        <Icon name="clock" size={12} />
        <span>Today · {headDate}</span>
      </div>

      {kind === 'due' && (
        <>
          <div className="today-title">{dueTitle}</div>
          <div className="today-list">
            {due.slice(0, MAX_ROWS).map((item) => (
              <button
                key={item.key}
                type="button"
                className="today-row"
                onClick={() => onOpen('wallet')}
              >
                <span className="today-what">{item.type}</span>
                <Tag warn={item.left < 0}>{dueLabel(item.left)}</Tag>
              </button>
            ))}
          </div>
          {due.length > MAX_ROWS && (
            <small className="note today-more">
              {due.length - MAX_ROWS} more on the reminders list.
            </small>
          )}
        </>
      )}

      {kind === 'plan' && (
        <>
          <div className="today-title">Today’s plan</div>
          <div className="today-list">
            {tasks.slice(0, MAX_ROWS).map((task) => {
              const done = isDone(task.id)
              return (
                <button
                  key={task.id}
                  type="button"
                  className="today-row"
                  onClick={() => onOpen('activity')}
                >
                  <span className="today-what">{task.what}</span>
                  {done && <Tag>Done</Tag>}
                </button>
              )
            })}
          </div>
          {tasks.length > MAX_ROWS && (
            <small className="note today-more">
              {tasks.length - MAX_ROWS} more in today’s plan.
            </small>
          )}
        </>
      )}

      {kind === 'age' && (
        <div className="today-title">
          {name} is {ageText} today.
        </div>
      )}

      {!kind && <div className="today-title">Nothing due today.</div>}
    </Card>
  )
}
