import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { dayIndex, sameDay } from '../../lib/careTick'
import { labelForEntry, logIcon, logTone } from '../../lib/careLog'
import { Icon } from '../../lib/icons'
import { usePlan } from '../../lib/plus'
import { pullSitterTicks } from '../../lib/sitter'
import { usePet } from '../../store/PetStore'
import { CareCalendar } from '../records/CareCalendar'
import { WeeklyPlan } from './WeeklyPlan'
import { WeeklyRecap } from './WeeklyRecap'

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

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
 * Today's log: the care logged today, the calendar, and the weekly plan.
 * Today's tasks are ticked once, on the Today card above, so the log lists what
 * was logged and does not repeat the ticks.
 */
export function HouseholdLog({
  initialSlide = 0,
  planGuide = false,
  onGuideClose,
}: {
  initialSlide?: number
  /** Show the tip guide in the Weekly plan slide. */
  planGuide?: boolean
  /** Close the tip guide. */
  onGuideClose?: () => void
}) {
  const { state, session, applySitterTicks } = usePet()
  const plan = usePlan()
  const careOn = plan.ready && plan.active
  /** Today is slide one, the calendar slide two, the weekly plan slide three. */
  const [slide, setSlide] = useState(initialSlide)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const todayRef = useRef<HTMLDivElement | null>(null)
  const calendarRef = useRef<HTMLDivElement | null>(null)
  const planRef = useRef<HTMLDivElement | null>(null)
  /** The height of the slide in view, so the block never leaves empty space. */
  const [paneHeight, setPaneHeight] = useState<number | null>(null)

  // Sitter Done taps are saved at the server. Pull them while Today's log is on
  // screen, so a tap made on the care page joins the owner's log as Sitter.
  useEffect(() => {
    if (!session || !careOn) return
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
  }, [applySitterTicks, session, careOn])

  // A home tip can ask Activity to open on the Weekly plan. Place the track on
  // that slide before first paint; later slide taps scroll through showSlide.
  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track || initialSlide === 0) return
    const place = () => {
      if (track.clientWidth > 0) track.scrollLeft = initialSlide * track.clientWidth
    }
    place()
    const frame = window.requestAnimationFrame(place)
    return () => window.cancelAnimationFrame(frame)
    // The first slide is set once when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useLayoutEffect(() => {
    const today = todayRef.current
    const calendar = calendarRef.current
    const plan = planRef.current
    if (!today || !calendar || !plan) return
    const shown = slide === 0 ? today : slide === 1 ? calendar : plan
    const measure = () => setPaneHeight(shown.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(today)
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

  // Today only: older days sit on the calendar, one swipe away.
  const todaysLog = state.log.filter((entry) => sameDay(entry.t))
  const todayTasks = state.week.filter((task) => task.day === dayIndex(new Date()))

  // One tile per care kind logged today, so the day reads at a glance.
  const counts = new Map<string, { label: string; what: string; count: number }>()
  for (const entry of todaysLog) {
    const label = labelForEntry(state.acct, entry.what)
    const row = counts.get(label) ?? { label, what: entry.what, count: 0 }
    row.count += 1
    counts.set(label, row)
  }
  const kindTiles = [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label),
  )
  const owner = String(state.acct.owner ?? '').trim()

  return (
    <>
      <SectionTitle>Today’s log</SectionTitle>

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
            <Icon name="paw" size={13} />
            Today
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={slide === 1}
            aria-controls="log-calendar"
            className={slide === 1 ? 'log-tab on' : 'log-tab'}
            onClick={() => showSlide(1)}
          >
            <Icon name="calendar" size={13} />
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
            <Icon name="check" size={13} />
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
            label="Today"
            active={slide === 0}
            onEnter={() => showSlide(0)}
            contentRef={(node) => {
              todayRef.current = node
            }}
          >
            {todaysLog.length === 0 ? (
              <div className="log-empty">
                <span className="log-empty-ic" aria-hidden="true">
                  <Icon name="paw" size={18} />
                </span>
                <div className="log-empty-copy">
                  <b>No care logged yet</b>
                  <span>
                    {todayTasks.length > 0
                      ? 'Tick a task on the Today card.'
                      : 'Add a task to today’s plan.'}
                  </span>
                </div>
                {todayTasks.length === 0 && (
                  <button type="button" className="log-empty-btn" onClick={() => showSlide(2)}>
                    Plan
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="log-summary" aria-label="Today at a glance">
                  {kindTiles.slice(0, 4).map((row) => (
                    <span className={'log-tile ' + logTone(row.what)} key={row.label}>
                      <span className="log-tile-ic" aria-hidden="true">
                        <Icon name={logIcon(state.acct, row.what)} size={13} />
                      </span>
                      <b>{row.count}</b>
                      <small>{row.label}</small>
                    </span>
                  ))}
                  {kindTiles.length > 4 && (
                    <span className="log-tile-more">+{kindTiles.length - 4}</span>
                  )}
                </div>
                <div className="log-list">
                  {todaysLog.map((entry) => {
                    const showWho = Boolean(entry.who) && entry.who !== owner && entry.who !== 'You'
                    return (
                      <div className="log-row" key={entry.t + '-' + (entry.task ?? entry.what)}>
                        <span className={'log-ic ' + logTone(entry.what)} aria-hidden="true">
                          <Icon name={logIcon(state.acct, entry.what)} size={15} />
                        </span>
                        <div className="log-what">
                          <b>{labelForEntry(state.acct, entry.what)}</b>
                          {showWho && <span className="log-who">{entry.who}</span>}
                        </div>
                        <span className="log-when">{clock(entry.t)}</span>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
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
            <WeeklyPlan embedded guide={planGuide} onGuideClose={onGuideClose} />
          </Slide>
        </div>
      </Card>

      <WeeklyRecap />
    </>
  )
}
