import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input } from '../../components/ui/Field'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { TipGuide } from '../../components/ui/TipGuide'
import { useToast } from '../../components/ui/Toast'
import { dayIndex, latestTaskToday } from '../../lib/careTick'
import { taskLook } from '../../lib/careLog'
import { Icon } from '../../lib/icons'
import { TIP_GUIDE } from '../../lib/tips'
import { usePet } from '../../store/PetStore'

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

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

/**
 * The owner's own weekly plan. Each day holds the tasks that owner set, and a
 * tap logs one into the pet's log, so the history reads in their own words. A
 * push message asks for the next week every Sunday at 16:00.
 */
export function WeeklyPlan({
  embedded = false,
  guide = false,
  onGuideClose,
}: {
  embedded?: boolean
  /** Show the tip guide above the add form. */
  guide?: boolean
  /** Close the tip guide. */
  onGuideClose?: () => void
}) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const todayIndex = dayIndex(new Date())
  const [day, setDay] = useState(todayIndex)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const tasks = state.week ?? []
  const shown = tasks.filter((task) => task.day === day)

  const doneCount = shown.filter((task) => latestTaskToday(state.log, task.id)).length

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
    if (guide) onGuideClose?.()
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
                  'week-day' +
                  (day === index ? ' on' : '') +
                  (index === todayIndex ? ' today' : '') +
                  (count ? ' has' : '')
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

        {shown.length > 0 && day === todayIndex && (
          <div
            className="week-progress"
            role="progressbar"
            aria-label="Tasks done today"
            aria-valuemin={0}
            aria-valuemax={shown.length}
            aria-valuenow={doneCount}
          >
            <i style={{ width: Math.round((doneCount / shown.length) * 100) + '%' }} />
          </div>
        )}

        {shown.length === 0 ? (
          <div className="week-empty">
            <span className="week-empty-ic" aria-hidden="true">
              +
            </span>
            <div>
              <b>No tasks on {DAY_NAMES[day]}</b>
              <span>Add a task below.</span>
            </div>
          </div>
        ) : (
          <div className="week-list">
            {shown.map((task) => {
              const entry = latestTaskToday(state.log, task.id)
              const look = taskLook(task.what)
              return (
                <div className={entry ? 'week-row is-done' : 'week-row'} key={task.id}>
                  <span className={'week-ic ' + look.tone} aria-hidden="true">
                    <Icon name={look.icon} size={15} />
                  </span>
                  <span className="week-what">
                    <b>{task.what}</b>
                    {entry && (
                      <span>
                        {clock(entry.t)} · {entry.who}
                      </span>
                    )}
                  </span>
                  {entry && (
                    <span className="week-done" role="img" aria-label="Done today">
                      ✓
                    </span>
                  )}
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

        {guide && tasks.length === 0 && (
          <TipGuide
            icon="check"
            title={TIP_GUIDE.tasks.title}
            note={TIP_GUIDE.tasks.note}
            focus
            onClose={() => onGuideClose?.()}
          />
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

        <div className="week-foot">
          <span>
            <Icon name="check" size={12} />
            Tick today’s tasks on the Today card
          </span>
          <span>
            <Icon name="bell" size={12} />
            Sunday plan reminder
          </span>
        </div>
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
