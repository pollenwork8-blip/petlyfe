import { useState } from 'react'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { dleft, fmt, today, ymd } from '../../lib/format'
import { CARE_KINDS, careKindsFor } from '../../lib/careLog'
import { petDaysInMonth } from '../../lib/petDays'
import { apptDoneKey, apptLabel, recDoneKey, vaxDoneKey } from '../../lib/records'
import { usePet } from '../../store/PetStore'

type CareEvent = {
  date: string
  label: string
  kind: 'due' | 'done' | 'logged' | 'day'
  /** True when this due date was marked done on the reminders or vaccines list. */
  markedDone?: boolean
}

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

type CareCalendarProps = {
  /** Inside the household log block: no section title and no card of its own. */
  embedded?: boolean
}

/** A month of care dates drawn from the records that are already stored. */
export function CareCalendar({ embedded = false }: CareCalendarProps) {
  const { state } = usePet()
  const now = new Date()
  const current = today()
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [selected, setSelected] = useState<string | null>(current)

  // A renamed tap button shows its new name on the calendar, not the stored one.
  // A default button the owner removed keeps the name it was given, so the
  // entries it already logged still read the same.
  const names = new Map(careKindsFor(state.acct).map((kind) => [kind.what, kind.label]))
  for (const base of CARE_KINDS) {
    if (!names.has(base.what)) {
      names.set(base.what, state.acct.tapEdits?.[base.what]?.label ?? base.label)
    }
  }

  const events: CareEvent[] = []
  for (const vax of state.vax) {
    if (vax.date) events.push({ date: vax.date, label: vax.name + ' given', kind: 'done' })
    if (vax.next) {
      events.push({
        date: vax.next,
        label: vax.name + ' due',
        kind: 'due',
        markedDone: Boolean(state.done[vaxDoneKey(vax)]),
      })
    }
  }
  for (const record of state.rec) {
    if (record.date) events.push({ date: record.date, label: record.type, kind: 'done' })
    if (record.next) {
      events.push({
        date: record.next,
        label: record.type + ' due',
        kind: 'due',
        markedDone: Boolean(state.done[recDoneKey(record)]),
      })
    }
  }
  for (const appt of state.appts ?? []) {
    events.push({
      date: appt.date,
      label: apptLabel(appt),
      kind: 'due',
      markedDone: Boolean(state.done[apptDoneKey(appt)]),
    })
  }
  // The household log belongs on the same calendar: each entry sits on the day
  // it happened, with the time it was logged.
  for (const entry of state.log) {
    const when = new Date(entry.t)
    if (Number.isNaN(when.getTime())) continue
    const time = when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    events.push({
      date: ymd(when),
      label:
        (names.get(entry.what) ?? entry.what) + ' · ' + time + (entry.tickId ? ' · ' + entry.who : ''),
      kind: 'logged',
    })
  }

  // Popular dog and cat days sit on the same calendar, so a fun day is not
  // missed. They carry no care date, and the legend names them apart.
  const monthDays = petDaysInMonth(cursor.y, cursor.m)
  for (const entry of monthDays) {
    events.push({ date: entry.date, label: entry.day.name, kind: 'day' })
  }

  const byDate = new Map<string, CareEvent[]>()
  for (const event of events) byDate.set(event.date, [...(byDate.get(event.date) ?? []), event])

  const days = new Date(cursor.y, cursor.m + 1, 0).getDate()
  const offset = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7
  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
  const shown = selected ? (byDate.get(selected) ?? []) : []
  const shortMonth = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: 'short' })

  const move = (delta: number) => {
    const next = new Date(cursor.y, cursor.m + delta, 1)
    setCursor({ y: next.getFullYear(), m: next.getMonth() })
    setSelected(null)
  }

  const body = (
    <>
      {events.every((event) => event.kind === 'day') && !embedded && <Note>No care dates yet.</Note>}
      <div className="cal-head">
        <b>{monthLabel}</b>
        <button type="button" className="cal-step" aria-label="Previous month" onClick={() => move(-1)}>
          ‹
        </button>
        <button type="button" className="cal-step" aria-label="Next month" onClick={() => move(1)}>
          ›
        </button>
        <button
          type="button"
          className="cal-today"
          onClick={() => {
            const day = new Date()
            setCursor({ y: day.getFullYear(), m: day.getMonth() })
            setSelected(current)
          }}
        >
          Today
        </button>
      </div>

      <div className="cal-grid">
        {WEEK.map((day, index) => (
          <span className="cal-w" key={index}>
            {day}
          </span>
        ))}
        {Array.from({ length: offset }, (_, index) => (
          <span key={'gap' + index} />
        ))}
        {Array.from({ length: days }, (_, index) => {
          const date = new Date(cursor.y, cursor.m, index + 1)
          const key = ymd(date)
          const dayEvents = byDate.get(key) ?? []
          const on = selected === key
          return (
            <button
              key={key}
              type="button"
              className={'cal-day' + (on ? ' on' : '') + (key === current ? ' today' : '')}
              aria-pressed={on}
              aria-label={fmt(key) + (dayEvents.length ? ', ' + dayEvents.length + ' entries' : '')}
              onClick={() => setSelected(key)}
            >
              {index + 1}
              {dayEvents.length > 0 && (
                <span className="cal-dots">
                  {dayEvents.slice(0, 3).map((event, dot) => (
                    <i className={'cal-dot ' + event.kind} key={dot} />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {monthDays.length > 0 && (
        <div className="cal-days">
          {monthDays.map((entry) => (
            <span key={entry.date}>
              <i className="cal-dot day" />
              {Number(entry.date.slice(8, 10))} {shortMonth} · {entry.day.name}
            </span>
          ))}
        </div>
      )}

      <div className="cal-legend">
        <span>
          <i className="cal-dot due" /> Due
        </span>
        <span>
          <i className="cal-dot" /> Logged
        </span>
        <span>
          <i className="cal-dot day" /> Pet day
        </span>
      </div>

      <div className="cal-items">
        {selected ? (
          shown.length > 0 ? (
            <>
              <div className="k">{fmt(selected)}</div>
              {shown.map((event, index) => {
                const left = dleft(event.date)
                return (
                  <div className="cal-item" key={event.label + index}>
                    <i className={'cal-dot ' + event.kind} />
                    <span>{event.label}</span>
                    {event.kind === 'day' && <Tag>Pet day</Tag>}
                    {event.kind === 'due' &&
                      (event.markedDone ? (
                        <Tag ok>Done</Tag>
                      ) : (
                        <Tag warn={left < 0}>
                          {left === 0 ? 'Today' : left > 0 ? 'in ' + left + ' days' : 'overdue'}
                        </Tag>
                      ))}
                  </div>
                )
              })}
            </>
          ) : (
            <Note>Nothing on this day.</Note>
          )
        ) : (
          <Note>Tap a day to see what’s due.</Note>
        )}
      </div>
    </>
  )

  if (embedded) return <div className="cal-embed">{body}</div>

  return (
    <>
      <SectionTitle>Care calendar</SectionTitle>
      <Card>{body}</Card>
    </>
  )
}
