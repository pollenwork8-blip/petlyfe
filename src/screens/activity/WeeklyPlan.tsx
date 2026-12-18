import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input } from '../../components/ui/Field'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { careReaction } from '../../lib/careLog'
import { petName } from '../../lib/pet'
import { usePet } from '../../store/PetStore'
import type { LogEntry } from '../../types'

/** Monday first, so the plan reads the way a week is worked. */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

/** The weekday the plan uses: 0 is Monday and 6 is Sunday. */
const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

const sameDay = (iso: string): boolean =>
  new Date(iso).toDateString() === new Date().toDateString()

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

/** The log holds enough days to look back through, not only this morning. */
const LOG_LIMIT = 200

/**
 * The owner's own weekly plan. Each day holds the tasks that owner set, and a
 * tap logs one into the pet's log, so the history reads in their own words. A
 * push message asks for the next week every Sunday at 16:00.
 */
export function WeeklyPlan({ embedded = false }: { embedded?: boolean }) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const who = state.acct.owner.trim() || 'You'
  const todayIndex = dayIndex(new Date())
  const [day, setDay] = useState(todayIndex)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const tasks = state.week ?? []
  const shown = tasks.filter((task) => task.day === day)

  /**
   * The newest entry of one task today, so the row shows when it was logged.
   * The entry carries the task id, so a task with the same name on another day
   * does not light this tick.
   */
  const loggedToday = (id: number): LogEntry | null =>
    state.log.reduce<LogEntry | null>(
      (newest, entry) =>
        entry.task === id && sameDay(entry.t) && (!newest || entry.t > newest.t)
          ? entry
          : newest,
      null,
    )

  const doneCount = shown.filter((task) => loggedToday(task.id)).length

  const logTask = (id: number, what: string) => {
    const entry: LogEntry = { t: new Date().toISOString(), who, what, task: id }
    update((draft) => {
      draft.log.unshift(entry)
      draft.log = draft.log.slice(0, LOG_LIMIT)
    })
    notify(what + ' logged. ' + careReaction(petName(state.pet), what, state.log.length), {
      label: 'Undo',
      run: () =>
        update((draft) => {
          const index = draft.log.findIndex(
            (item) => item.t === entry.t && item.what === entry.what && item.task === id,
          )
          if (index >= 0) draft.log.splice(index, 1)
        }),
    })
  }

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const what = name.trim().replace(/\s+/g, ' ')
    if (what.length < 2) {
      setError('Give the task a name.')
      return
    }
    if (tasks.some((task) => task.day === day && task.what.toLowerCase() === what.toLowerCase())) {
      setError('That task is already on ' + DAY_NAMES[day] + '.')
      return
    }
    setError('')
    update((draft) => {
      draft.week = [...(draft.week ?? []), { id: Date.now(), day, what }]
    })
    setName('')
    notify(what + ' added to ' + DAY_NAMES[day])
  }

  const remove = (id: number) => {
    const task = tasks.find((item) => item.id === id)
    if (!task) return
    update((draft) => {
      draft.week = (draft.week ?? []).filter((item) => item.id !== id)
    })
    notify(task.what + ' removed', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.week = [...(draft.week ?? []), task]
        }),
    })
  }

  const body = (
    <>
        <div className="week-top">
          <span className="k">This week</span>
          <span className="tag">
            {tasks.length === 0
              ? 'Nothing planned'
              : tasks.length + (tasks.length === 1 ? ' task' : ' tasks')}
          </span>
        </div>

        <div className="week-strip" role="tablist" aria-label="Days of the week">
          {DAYS.map((label, index) => {
            const count = tasks.filter((task) => task.day === index).length
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={day === index}
                aria-label={DAY_NAMES[index] + (count ? ', ' + count + ' tasks' : '')}
                className={
                  'week-day' + (day === index ? ' on' : '') + (index === todayIndex ? ' today' : '')
                }
                onClick={() => {
                  setDay(index)
                  setError('')
                }}
              >
                <span className="week-d">{label}</span>
                <span className="week-dots" aria-hidden="true">
                  {Array.from({ length: Math.min(count, 3) }, (_, dot) => (
                    <i key={dot} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>

        <div className="week-head">
          <b>{DAY_NAMES[day]}</b>
          {day === todayIndex && <span className="week-today">Today</span>}
          {shown.length > 0 && (
            <span>
              {day === todayIndex
                ? doneCount + ' of ' + shown.length + ' done'
                : shown.length + (shown.length === 1 ? ' task' : ' tasks')}
            </span>
          )}
        </div>

        {shown.length === 0 ? (
          <div className="week-empty">
            <span className="week-empty-ic" aria-hidden="true">
              +
            </span>
            <div>
              <b>No tasks on {DAY_NAMES[day]}</b>
              <span>Add one below to start your plan.</span>
            </div>
          </div>
        ) : (
          <div className="week-list">
            {shown.map((task) => {
              const entry = loggedToday(task.id)
              return (
                <div className={entry ? 'week-row is-done' : 'week-row'} key={task.id}>
                  <button
                    type="button"
                    className={entry ? 'week-tick on' : 'week-tick'}
                    aria-pressed={Boolean(entry)}
                    aria-label={
                      entry
                        ? task.what + ' logged today. Tap to log it again'
                        : 'Log ' + task.what + ' now'
                    }
                    onClick={() => logTask(task.id, task.what)}
                  >
                    {entry ? '✓' : '+'}
                  </button>
                  <span className="week-what">
                    <b>{task.what}</b>
                    {entry && (
                      <span>
                        {clock(entry.t)} · {entry.who}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="week-del"
                    aria-label={'Remove ' + task.what + ' from ' + DAY_NAMES[day]}
                    onClick={() => remove(task.id)}
                  >
                    ×
                  </button>
                </div>
              )
            })}
          </div>
        )}

        <form className="week-add" onSubmit={add} noValidate>
          <Field label={'Add to ' + DAY_NAMES[day]}>
            <Input
              name="task"
              placeholder="Morning walk, Brush coat…"
              maxLength={32}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Button type="submit" className="week-add-btn">
            Add
          </Button>
          {error && (
            <p className="auth-error week-err" role="alert">
              {error}
            </p>
          )}
        </form>

        <Note>
          Tap a task to log it. Today’s tasks are the tap buttons in Today’s log. A push message
          comes every Sunday at 16:00 to set up the next week.
        </Note>
    </>
  )

  // Inside the log block the plan is one slide, so it brings no title or card.
  if (embedded) return <div className="week-card week-embed">{body}</div>

  return (
    <>
      <SectionTitle>Weekly plan</SectionTitle>
      <Card className="week-card">{body}</Card>
    </>
  )
}
