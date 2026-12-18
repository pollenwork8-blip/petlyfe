import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { careReaction, labelForEntry, logTone, taskLook } from '../../lib/careLog'
import { Icon } from '../../lib/icons'
import { petName } from '../../lib/pet'
import { pullSitterTicks } from '../../lib/sitter'
import { usePet } from '../../store/PetStore'
import type { LogEntry, WeekTask } from '../../types'
import { CareCalendar } from '../records/CareCalendar'
import { CareStreak } from './CareStreak'
import { WeeklyPlan } from './WeeklyPlan'
import { WeeklyRecap } from './WeeklyRecap'

/** The weekday the weekly plan uses: 0 is Monday and 6 is Sunday. */
const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

const WEEK_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEK_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The most recent entry of one plan task, whatever order the stored log has. */
const latestForTask = (entries: LogEntry[], id: number): LogEntry | null =>
  entries.reduce<LogEntry | null>(
    (newest, entry) => (entry.task === id && (!newest || entry.t > newest.t) ? entry : newest),
    null,
  )

/** A tick belongs to the day it was earned: yesterday's tap is not today's. */
const sameDay = (iso: string): boolean =>
  new Date(iso).toDateString() === new Date().toDateString()

const loggedTaskToday = (entries: LogEntry[], id: number): boolean =>
  entries.some((entry) => entry.task === id && sameDay(entry.t))

/** A short, clear date for the log: “12 Dec 2026”. */
const shortDate = (date: Date): string =>
  date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

/** The log holds enough days to look back through, not only this morning. */
const LOG_LIMIT = 200

type SlideProps = {
  id: string
  label: string
  active: boolean
  onEnter: () => void
  /** The box that holds the slide's content, measured to size the block. */
  contentRef?: (node: HTMLDivElement | null) => void
  children: ReactNode
}

/**
 * One slide of the log block. The slide that is off screen cannot take a tap or
 * a key, and a reader does not read it: it is inert and hidden. If a focus still
 * lands in it, the block moves that slide into view.
 */
function Slide({ id, label, active, onEnter, contentRef, children }: SlideProps) {
  return (
    <div
      className="log-pane"
      id={id}
      role="tabpanel"
      aria-label={label}
      aria-hidden={active ? undefined : true}
      onFocus={active ? undefined : onEnter}
      ref={(node) => {
        if (!node) return
        // Set during commit, so the slide is out of reach before the first paint.
        if (active) node.removeAttribute('inert')
        else node.setAttribute('inert', '')
      }}
    >
      <div className="log-pane-inner" ref={contentRef}>
        {children}
      </div>
    </div>
  )
}

/**
 * Today's log. The one-tap buttons are the tasks on today's weekly plan, so a
 * tap here and a tick on the plan are the same action. The calendar sits one
 * swipe to the right, and the weekly plan one swipe more.
 */
export function HouseholdLog() {
  const { state, update, session, applySitterTicks } = usePet()
  const { notify } = useToast()
  const who = state.acct.owner.trim() || 'You'
  const todayTasks = state.week.filter((task) => task.day === dayIndex(new Date()))
  // The tile that was just tapped, so every tap replays the press animation
  // even when that task was already logged today.
  const [popped, setPopped] = useState<number | null>(null)
  /** Care is slide one, the calendar slide two, the weekly plan slide three. */
  const [slide, setSlide] = useState(0)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const careRef = useRef<HTMLDivElement | null>(null)
  const calendarRef = useRef<HTMLDivElement | null>(null)
  const planRef = useRef<HTMLDivElement | null>(null)
  /** The height of the slide in view, so the block never leaves empty space. */
  const [paneHeight, setPaneHeight] = useState<number | null>(null)

  // Sitter Done taps are saved at the server. Pull them while Today's log is on
  // screen, so a tap made on the care page joins the owner's log as Sitter.
  useEffect(() => {
    if (!session) return
    let cancelled = false
    let busy = false
    const sync = async () => {
      if (busy || document.visibilityState === 'hidden') return
      busy = true
      try {
        const ticks = await pullSitterTicks()
        if (!cancelled && ticks.length > 0) applySitterTicks(ticks)
      } finally {
        busy = false
      }
    }
    void sync()
    const timer = window.setInterval(() => void sync(), 30000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [applySitterTicks, session])

  useLayoutEffect(() => {
    const care = careRef.current
    const calendar = calendarRef.current
    const plan = planRef.current
    if (!care || !calendar || !plan) return
    const shown = slide === 0 ? care : slide === 1 ? calendar : plan
    const measure = () => setPaneHeight(shown.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(care)
    observer.observe(calendar)
    observer.observe(plan)
    return () => observer.disconnect()
  }, [slide])

  const showSlide = (index: number) => {
    setSlide(index)
    const track = trackRef.current
    if (track) track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' })
  }

  const syncSlide = () => {
    const track = trackRef.current
    if (!track || track.clientWidth === 0) return
    const index = Math.round(track.scrollLeft / track.clientWidth)
    setSlide((current) => (current === index ? current : index))
  }

  const logTask = (task: WeekTask) => {
    const entry: LogEntry = { t: new Date().toISOString(), who, what: task.what, task: task.id }
    setPopped(task.id)
    window.setTimeout(() => setPopped((current) => (current === task.id ? null : current)), 500)
    update((draft) => {
      draft.log.unshift(entry)
      draft.log = draft.log.slice(0, LOG_LIMIT)
    })
    notify(task.what + ' logged. ' + careReaction(petName(state.pet), task.what, state.log.length), {
      label: 'Undo',
      run: () =>
        update((draft) => {
          const index = draft.log.findIndex(
            (item) => item.t === entry.t && item.what === entry.what && item.task === task.id,
          )
          if (index >= 0) draft.log.splice(index, 1)
        }),
    })
  }

  // History keeps today only: older days sit on the calendar, one swipe away.
  const todaysLog = state.log.filter((entry) => sameDay(entry.t))
  /** How many of today's plan tasks are logged, so the owner sees what is left. */
  const doneCount = todayTasks.filter((task) => loggedTaskToday(state.log, task.id)).length
  /** Every task on today's plan was logged, so the day's care is done. */
  const doneToday = todayTasks.length > 0 && doneCount === todayTasks.length
  /** Seven paws, Monday to Sunday: a filled paw means care was logged that day. */
  const now = new Date()
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - dayIndex(now))
  const careWeek = WEEK_LABELS.map((label, index) => {
    const day = new Date(monday)
    day.setDate(monday.getDate() + index)
    const next = new Date(day)
    next.setDate(day.getDate() + 1)
    const cared = state.log.some((entry) => {
      const when = new Date(entry.t)
      return when >= day && when < next
    })
    return {
      label,
      name: WEEK_NAMES[index],
      key: day.toISOString(),
      cared,
      today: index === dayIndex(now),
      future: index > dayIndex(now),
    }
  })
  const careDays = careWeek.filter((day) => day.cared).length

  return (
    <>
      <div className="log-title">
        <SectionTitle>Today’s log</SectionTitle>
        <p className="log-date">{shortDate(new Date())}</p>
      </div>

      {/* One block for care: latest care and one tap fill the first slide, and
          the calendar waits one swipe to the right. */}
      <Card className="log-block">
        <div className="log-tabs" role="tablist" aria-label="Today’s log views">
          <button
            type="button"
            role="tab"
            aria-selected={slide === 0}
            aria-controls="log-care"
            className={slide === 0 ? 'log-tab on' : 'log-tab'}
            onClick={() => showSlide(0)}
          >
            Latest care
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={slide === 1}
            aria-controls="log-calendar"
            className={slide === 1 ? 'log-tab on' : 'log-tab'}
            onClick={() => showSlide(1)}
          >
            Calendar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={slide === 2}
            aria-controls="log-plan"
            className={slide === 2 ? 'log-tab on' : 'log-tab'}
            onClick={() => showSlide(2)}
          >
            Weekly plan
          </button>
        </div>

        <div
          className="log-slide"
          ref={trackRef}
          onScroll={syncSlide}
          style={paneHeight === null ? undefined : { height: paneHeight }}
        >
          <Slide
            id="log-care"
            label="Latest care"
            active={slide === 0}
            onEnter={() => showSlide(0)}
            contentRef={(node) => {
              careRef.current = node
            }}
          >
            {todayTasks.length > 0 && (
              <div
                className="grid"
                style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 10 }}
              >
                {todayTasks.map((task) => {
                  const entry = latestForTask(state.log, task.id)
                  const look = taskLook(task.what)
                  return (
                    <div key={task.id}>
                      <div className="k with-ic">
                        <Icon name={look.icon} size={12} />
                        <span>{task.what}</span>
                      </div>
                      <div className="v">{entry ? clock(entry.t) : 'Not yet'}</div>
                      {entry && <Note>{entry.who}</Note>}
                    </div>
                  )
                })}
              </div>
            )}

            {state.log.length === 0 && todayTasks.length > 0 && (
              <div className="first-tap" role="status">
                <span className="first-tap-ic" aria-hidden="true">
                  <Icon name="paw" size={16} />
                </span>
                <div>
                  <b>Start with one tap</b>
                  <p>Log your first care for {petName(state.pet)} below. It takes a second.</p>
                </div>
              </div>
            )}

            <div
              className={`tap-card${todayTasks.length > 0 ? ' log-tap' : ''}${
                state.log.length === 0 && todayTasks.length > 0 ? ' is-ready' : ''
              }`}
            >
              <div className="tap-head">
                <div>
                  <div className="k">One tap</div>
                  <div className="tap-title">
                    {todayTasks.length === 0
                      ? 'No tasks planned for today'
                      : 'Tap a task to log it'}
                  </div>
                </div>
                {todayTasks.length > 0 && <span className="tag">From your plan</span>}
              </div>
              {todayTasks.length > 0 ? (
                <>
                  <div className="tap-row">
                    {todayTasks.map((task) => {
                      const done = loggedTaskToday(state.log, task.id)
                      const look = taskLook(task.what)
                      return (
                        <button
                          key={task.id}
                          type="button"
                          className={`tap-btn tap-${look.tone}${done ? ' is-logged' : ''}${
                            popped === task.id ? ' is-pop' : ''
                          }`}
                          onClick={() => logTask(task)}
                          aria-label={
                            done
                              ? task.what + ' logged. Tap to log it again'
                              : 'Log ' + task.what + ' now'
                          }
                        >
                          <span className="tap-ic" aria-hidden="true">
                            <Icon name={look.icon} size={16} />
                          </span>
                          <span className="tap-plus" aria-hidden="true">
                            {done ? '✓' : '+'}
                          </span>
                          <b>{task.what}</b>
                        </button>
                      )
                    })}
                  </div>
                  <p className="tap-hint">Ticks stay filled until midnight.</p>
                </>
              ) : (
                <>
                  <p className="tap-hint">
                    Add tasks to today in your weekly plan. They show here as tap buttons.
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    className="tap-plan-btn"
                    onClick={() => showSlide(2)}
                  >
                    Open weekly plan
                  </Button>
                </>
              )}
              <Note>Logging as {who}.</Note>
            </div>
          </Slide>

          <Slide
            id="log-calendar"
            label="Care calendar"
            active={slide === 1}
            onEnter={() => showSlide(1)}
            contentRef={(node) => {
              calendarRef.current = node
            }}
          >
            <CareCalendar embedded />
          </Slide>

          <Slide
            id="log-plan"
            label="Weekly plan"
            active={slide === 2}
            onEnter={() => showSlide(2)}
            contentRef={(node) => {
              planRef.current = node
            }}
          >
            <WeeklyPlan embedded />
          </Slide>
        </div>
      </Card>

      <CareStreak />

      <WeeklyRecap />

      <Card>
        <div className="log-history">
          <div className="tap-title">History</div>
          <button type="button" className="cal-today" onClick={() => showSlide(1)}>
            Calendar
          </button>
        </div>
        <div className="paw-week">
          <div className="paw-week-head">
            <span className="k">This week</span>
            <span className="paw-week-count">
              {careDays === 0 ? 'Start today' : careDays + ' of 7 days'}
            </span>
          </div>
          <ol className="paw-days" role="list" aria-label="Care logged this week">
            {careWeek.map((day) => (
              <li
                key={day.key}
                className={
                  (day.cared ? 'is-cared ' : '') +
                  (day.today ? 'is-today ' : '') +
                  (day.future ? 'is-future' : '')
                }
              >
                <span
                  className="paw-mark"
                  role="img"
                  aria-label={
                    day.name +
                    (day.cared
                      ? ': care logged'
                      : day.future
                        ? ': later this week'
                        : ': no care logged')
                  }
                >
                  <Icon name="paw" size={16} />
                </span>
                <span className="paw-day" aria-hidden="true">
                  {day.label}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="log-day">
          <b>Today</b>
          <span>{shortDate(new Date())}</span>
          {doneToday ? (
            <Tag>Done for the day</Tag>
          ) : (
            todayTasks.length > 0 && (
              <span className="log-progress">
                {doneCount} of {todayTasks.length} done
              </span>
            )
          )}
        </div>
        {todaysLog.length === 0 ? (
          <Note>
            Nothing logged yet today.{' '}
            {todayTasks.length > 0
              ? 'Tap a task above to start the log.'
              : 'Add tasks to today in your weekly plan to start the log.'}
          </Note>
        ) : (
          <div className="log-list">
            {todaysLog.map((entry) => (
              <div className="log-row" key={entry.t + '-' + (entry.task ?? entry.what)}>
                <span
                  className={`log-dot log-dot-${logTone(entry.what)}`}
                  aria-hidden="true"
                />
                <div className="log-what">
                  <b>{labelForEntry(state.acct, entry.what)}</b>
                  <span>{entry.who}</span>
                </div>
                <span className="log-when">{clock(entry.t)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  )
}
