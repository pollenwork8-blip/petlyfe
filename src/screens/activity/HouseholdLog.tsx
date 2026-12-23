import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note } from '../../components/ui/Tag'
import { dayIndex, sameDay } from '../../lib/careTick'
import { labelForEntry, logTone } from '../../lib/careLog'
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
export function HouseholdLog({ initialSlide = 0 }: { initialSlide?: number }) {
  const { state, session, applySitterTicks } = usePet()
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
            label="Today"
            active={slide === 0}
            onEnter={() => showSlide(0)}
            contentRef={(node) => {
              todayRef.current = node
            }}
          >
            {todaysLog.length === 0 ? (
              <Note>
                Nothing logged yet today.{' '}
                {todayTasks.length > 0
                  ? 'Tap a task in the Today card above to start the log.'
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

      <WeeklyRecap />
    </>
  )
}
