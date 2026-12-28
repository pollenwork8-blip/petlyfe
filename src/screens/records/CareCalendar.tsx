import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input } from '../../components/ui/Field'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { dayIndex } from '../../lib/careTick'
import { formText } from '../../lib/file'
import { dleft, fmt, today, ymd } from '../../lib/format'
import { CARE_KINDS, careKindsFor } from '../../lib/careLog'
import { Icon } from '../../lib/icons'
import { petDaysInMonth } from '../../lib/petDays'
import {
  apptDoneKey,
  apptLabel,
  dropReminder,
  recDoneKey,
  remDoneKey,
  vaxDoneKey,
} from '../../lib/records'
import { usePet } from '../../store/PetStore'

type CareEvent = {
  date: string
  label: string
  kind: 'due' | 'done' | 'logged' | 'day' | 'task'
  /** True when this due date was marked done on the reminders or vaccines list. */
  markedDone?: boolean
  /** Set on a calendar reminder, so the day list can delete it. */
  reminderId?: number
  /** Set on a weekly plan task, so the day list can remove it. */
  taskId?: number
}

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The open form under a selected day, if any. */
type AddKind = 'vet' | 'reminder' | 'task' | null

type CareCalendarProps = {
  /** Inside the household log block: no section title and no card of its own. */
  embedded?: boolean
}

/** A month of care dates drawn from the records that are already stored. */
export function CareCalendar({ embedded = false }: CareCalendarProps) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const now = new Date()
  const current = today()
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [selected, setSelected] = useState<string | null>(current)
  const [addKind, setAddKind] = useState<AddKind>(null)
  const [error, setError] = useState('')

  // A renamed tap button shows its new name on the calendar, not the stored one.
  // A default button the owner removed keeps the name it was given, so the
  // entries it already logged still read the same.
  const names = new Map(careKindsFor(state.acct).map((kind) => [kind.what, kind.label]))
  for (const base of CARE_KINDS) {
    if (!names.has(base.what)) {
      names.set(base.what, state.acct.tapEdits?.[base.what]?.label ?? base.label)
    }
  }

  const days = new Date(cursor.y, cursor.m + 1, 0).getDate()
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
  for (const reminder of state.reminders ?? []) {
    events.push({
      date: reminder.date,
      label: reminder.text,
      kind: 'due',
      markedDone: Boolean(state.done[remDoneKey(reminder)]),
      reminderId: reminder.id,
    })
  }
  // Weekly plan tasks sit on every matching weekday, the same way the Today card
  // shows them, so a task added here is visible on the calendar at once.
  for (let day = 1; day <= days; day++) {
    const date = new Date(cursor.y, cursor.m, day)
    const weekday = dayIndex(date)
    for (const task of state.week ?? []) {
      if (task.day === weekday) {
        events.push({ date: ymd(date), label: task.what, kind: 'task', taskId: task.id })
      }
    }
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

  const offset = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7
  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
  const shown = selected ? (byDate.get(selected) ?? []) : []
  const shortMonth = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: 'short' })
  const selectedWeekday = selected ? dayIndex(new Date(selected + 'T00:00:00')) : 0

  const clearAdd = () => {
    setAddKind(null)
    setError('')
  }

  const move = (delta: number) => {
    const next = new Date(cursor.y, cursor.m + delta, 1)
    setCursor({ y: next.getFullYear(), m: next.getMonth() })
    setSelected(null)
    clearAdd()
  }

  const saveVet = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    const data = new FormData(event.currentTarget)
    const date = selected
    update((draft) => {
      draft.appts.push({
        id: Date.now(),
        date,
        time: formText(data, 'time'),
        vet: formText(data, 'vet'),
        reason: formText(data, 'reason'),
      })
    })
    clearAdd()
    notify('Vet visit saved for ' + fmt(date))
  }

  const saveReminder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    const data = new FormData(event.currentTarget)
    const body = formText(data, 'text').replace(/\s+/g, ' ')
    if (body.length < 2) {
      setError('Type a short reminder.')
      return
    }
    const date = selected
    update((draft) => {
      draft.reminders = [...(draft.reminders ?? []), { id: Date.now(), date, text: body }]
    })
    clearAdd()
    notify('Reminder saved for ' + fmt(date))
  }

  /** Delete a calendar reminder and its done mark, with Undo in case of a mistap. */
  const removeReminder = (id: number) => {
    const reminder = (state.reminders ?? []).find((item) => item.id === id)
    if (!reminder) return
    const doneAt = state.done[remDoneKey(reminder)]
    update((draft) => dropReminder(draft, reminder))
    notify('Reminder deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.reminders = [...(draft.reminders ?? []), reminder]
          if (doneAt) draft.done[remDoneKey(reminder)] = doneAt
        }),
    })
  }

  /** Remove a weekly task, which takes it off every matching weekday. */
  const removeTask = (id: number) => {
    const task = (state.week ?? []).find((item) => item.id === id)
    if (!task) return
    update((draft) => {
      draft.week = (draft.week ?? []).filter((item) => item.id !== id)
    })
    notify(task.what + ' removed from ' + DAY_NAMES[task.day] + '’s plan', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.week = [...(draft.week ?? []), task]
        }),
    })
  }

  const saveTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    const data = new FormData(event.currentTarget)
    const what = formText(data, 'what').replace(/\s+/g, ' ')
    if (what.length < 2) {
      setError('Give the task a name.')
      return
    }
    const weekday = dayIndex(new Date(selected + 'T00:00:00'))
    const duplicate = (state.week ?? []).some(
      (task) => task.day === weekday && task.what.toLowerCase() === what.toLowerCase(),
    )
    if (duplicate) {
      setError('That task is already on ' + DAY_NAMES[weekday] + '.')
      return
    }
    update((draft) => {
      draft.week = [...(draft.week ?? []), { id: Date.now(), day: weekday, what }]
    })
    clearAdd()
    notify(what + ' added to ' + DAY_NAMES[weekday] + '’s plan')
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
            clearAdd()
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
              onClick={() => {
                setSelected(key)
                clearAdd()
              }}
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
              <Icon name="sparkle" size={11} />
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
          <i className="cal-dot task" /> Task
        </span>
        <span>
          <i className="cal-dot day" /> Pet day
        </span>
      </div>

      <div className="cal-items">
        {selected ? (
          <>
            <div className="k">{fmt(selected)}</div>
            {shown.length > 0 ? (
              shown.map((event, index) => {
                const left = dleft(event.date)
                const reminderId = event.kind === 'due' ? event.reminderId : undefined
                const taskId = event.kind === 'task' ? event.taskId : undefined
                return (
                  <div className="cal-item" key={event.label + index}>
                    <span className={'cal-ic ' + event.kind} aria-hidden="true">
                      <Icon
                        name={
                          event.kind === 'due'
                            ? 'bell'
                            : event.kind === 'task'
                              ? 'check'
                              : event.kind === 'day'
                                ? 'sparkle'
                                : event.kind === 'done'
                                  ? 'shield'
                                  : 'paw'
                        }
                        size={12}
                      />
                    </span>
                    <span>{event.label}</span>
                    {event.kind === 'day' && <Tag>Pet day</Tag>}
                    {event.kind === 'task' && <Tag>Task</Tag>}
                    {event.kind === 'due' &&
                      (event.markedDone ? (
                        <Tag ok>Done</Tag>
                      ) : (
                        <Tag warn={left < 0}>
                          {left === 0 ? 'Today' : left > 0 ? 'in ' + left + ' days' : 'overdue'}
                        </Tag>
                      ))}
                    {reminderId !== undefined && (
                      <button
                        type="button"
                        className="cal-del"
                        aria-label={'Delete reminder ' + event.label}
                        onClick={() => removeReminder(reminderId)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                    {taskId !== undefined && (
                      <button
                        type="button"
                        className="cal-del"
                        aria-label={'Delete task ' + event.label}
                        onClick={() => removeTask(taskId)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                )
              })
            ) : (
              <Note>Nothing on this day.</Note>
            )}

            {addKind === null ? (
              <div className="cal-add" role="group" aria-label={'Add to ' + fmt(selected)}>
                <button
                  type="button"
                  className="cal-add-btn vet"
                  onClick={() => {
                    setAddKind('vet')
                    setError('')
                  }}
                >
                  <Icon name="syringe" size={13} />
                  Vet visit
                </button>
                <button
                  type="button"
                  className="cal-add-btn rem"
                  onClick={() => {
                    setAddKind('reminder')
                    setError('')
                  }}
                >
                  <Icon name="bell" size={13} />
                  Reminder
                </button>
                <button
                  type="button"
                  className="cal-add-btn task"
                  onClick={() => {
                    setAddKind('task')
                    setError('')
                  }}
                >
                  <Icon name="check" size={13} />
                  Task
                </button>
              </div>
            ) : null}

            {addKind === 'vet' && (
              <form className="cal-form" onSubmit={saveVet} noValidate>
                <div className="k">Vet visit</div>
                <div className="grid">
                  <Field label="Time">
                    <Input type="time" name="time" />
                  </Field>
                  <Field label="Vet or clinic">
                    <Input name="vet" placeholder="Dr Nkosi, Sunridge Vet" autoComplete="off" />
                  </Field>
                </div>
                <Field label="Reason">
                  <Input name="reason" placeholder="Annual check-up" autoComplete="off" />
                </Field>
                {error && (
                  <p className="auth-error cal-err" role="alert">
                    {error}
                  </p>
                )}
                <div className="cal-actions">
                  <Button type="button" variant="ghost" onClick={clearAdd}>
                    Cancel
                  </Button>
                  <Button type="submit">Save visit</Button>
                </div>
              </form>
            )}

            {addKind === 'reminder' && (
              <form className="cal-form" onSubmit={saveReminder} noValidate>
                <div className="k">Reminder</div>
                <Field label="What is it for?">
                  <Input
                    name="text"
                    placeholder="Buy food, groomer at 10:00"
                    maxLength={60}
                    autoComplete="off"
                  />
                </Field>
                {error && (
                  <p className="auth-error cal-err" role="alert">
                    {error}
                  </p>
                )}
                <div className="cal-actions">
                  <Button type="button" variant="ghost" onClick={clearAdd}>
                    Cancel
                  </Button>
                  <Button type="submit">Save reminder</Button>
                </div>
              </form>
            )}

            {addKind === 'task' && (
              <form className="cal-form" onSubmit={saveTask} noValidate>
                <div className="k">Task</div>
                <Field label="Task name">
                  <Input
                    name="what"
                    placeholder="Morning walk, Brush coat…"
                    maxLength={32}
                    autoComplete="off"
                  />
                </Field>
                <Note>This task goes on {DAY_NAMES[selectedWeekday]} in your weekly plan.</Note>
                {error && (
                  <p className="auth-error cal-err" role="alert">
                    {error}
                  </p>
                )}
                <div className="cal-actions">
                  <Button type="button" variant="ghost" onClick={clearAdd}>
                    Cancel
                  </Button>
                  <Button type="submit">Add task</Button>
                </div>
              </form>
            )}
          </>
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
