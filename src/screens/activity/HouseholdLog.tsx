import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input } from '../../components/ui/Field'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { CARE_KINDS, ICON_CHOICES, careKindsFor, logTone, type CareKind } from '../../lib/careLog'
import { Icon, type IconName } from '../../lib/icons'
import { usePet } from '../../store/PetStore'
import type { LogEntry } from '../../types'
import { CareCalendar } from '../records/CareCalendar'
import { WeeklyPlan } from './WeeklyPlan'

/** The most recent entry of one kind, whatever order the stored log arrived in. */
const latest = (entries: LogEntry[], what: string): LogEntry | null =>
  entries.reduce<LogEntry | null>(
    (newest, entry) =>
      entry.what === what && (!newest || entry.t > newest.t) ? entry : newest,
    null,
  )

/** A highlight belongs to the day it was earned: yesterday's tap is not today's. */
const sameDay = (iso: string): boolean =>
  new Date(iso).toDateString() === new Date().toDateString()

/**
 * Each tile keeps its own filled state for the day: logging a walk does not rub
 * out the fact that the pet was fed, so every kind logged today stays lit.
 */
const loggedToday = (entries: LogEntry[], what: string): boolean =>
  entries.some((entry) => entry.what === what && sameDay(entry.t))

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

export function HouseholdLog() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const who = state.acct.owner.trim() || 'You'
  const kinds = careKindsFor(state.acct)
  const custom = state.acct.logKinds ?? []
  /** The default buttons still on the row: Latest care shows only these. */
  const primary = kinds.filter((kind) =>
    CARE_KINDS.some((base) => base.what === kind.what),
  )
  /** Default buttons the owner removed, with the name they were given. */
  const removedKinds = CARE_KINDS.filter((kind) =>
    (state.acct.tapHidden ?? []).includes(kind.what),
  ).map((kind) => {
    const edit = state.acct.tapEdits?.[kind.what]
    return edit ? { ...kind, label: edit.label, icon: edit.icon as IconName } : kind
  })
  /**
   * The name a stored entry shows: the tap button's current name. A default
   * button that was removed still keeps the name it was given, so its old
   * entries do not fall back to the original word.
   */
  const kindLabel = (what: string): string => {
    const shown = kinds.find((kind) => kind.what === what)
    if (shown) return shown.label
    const base = CARE_KINDS.find((kind) => kind.what === what)
    return base ? (state.acct.tapEdits?.[what]?.label ?? base.label) : what
  }
  // The tile that was just tapped, so every tap replays the press animation
  // even when that kind was already logged today.
  const [popped, setPopped] = useState('')
  /** The activity being typed, and the icon it will carry. */
  const [name, setName] = useState('')
  const [icon, setIcon] = useState<IconName>('paw')
  const [error, setError] = useState('')
  /** The setup for the owner's own tap buttons stays shut until asked for. */
  const [own, setOwn] = useState(false)
  /** The tap button being changed, if one is. */
  const [editing, setEditing] = useState<string | null>(null)
  /** Care is slide one; the calendar sits on slide two, to its right. */
  const [slide, setSlide] = useState(0)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const careRef = useRef<HTMLDivElement | null>(null)
  const calendarRef = useRef<HTMLDivElement | null>(null)
  /** The height of the slide in view, so the block never leaves empty space. */
  const [paneHeight, setPaneHeight] = useState<number | null>(null)

  useLayoutEffect(() => {
    const care = careRef.current
    const calendar = calendarRef.current
    if (!care || !calendar) return
    const shown = slide === 0 ? care : calendar
    const measure = () => setPaneHeight(shown.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(care)
    observer.observe(calendar)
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

  const logNow = (what: string) => {
    const entry: LogEntry = { t: new Date().toISOString(), who, what }
    setPopped(what)
    window.setTimeout(() => setPopped((current) => (current === what ? '' : current)), 500)
    update((draft) => {
      draft.log.unshift(entry)
      draft.log = draft.log.slice(0, LOG_LIMIT)
    })
    notify(what + ' logged', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          const index = draft.log.findIndex((item) => item.t === entry.t && item.what === entry.what)
          if (index >= 0) draft.log.splice(index, 1)
        }),
    })
  }

  /** Fill the form with a tap button, so its name and icon can be changed. */
  const startEdit = (kind: CareKind) => {
    setEditing(kind.what)
    setName(kind.label)
    setIcon(kind.icon)
    setError('')
  }

  const cancelEdit = () => {
    setEditing(null)
    setName('')
    setIcon('paw')
    setError('')
  }

  const submitKind = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const label = name.trim().replace(/\s+/g, ' ')
    if (label.length < 2) {
      setError('Give the activity a name.')
      return
    }
    if (
      kinds.some(
        (kind) => kind.what !== editing && kind.label.toLowerCase() === label.toLowerCase(),
      )
    ) {
      setError(editing ? 'Another tap button uses that name.' : 'That activity is already in the log.')
      return
    }
    setError('')

    if (!editing) {
      // A name that belongs to a removed default brings that button back, so the
      // owner never gets two buttons with one name.
      const back = removedKinds.find((kind) => kind.label.toLowerCase() === label.toLowerCase())
      if (back) {
        update((draft) => {
          draft.acct.tapHidden = (draft.acct.tapHidden ?? []).filter((key) => key !== back.what)
          draft.acct.tapEdits = { ...(draft.acct.tapEdits ?? {}), [back.what]: { label, icon } }
        })
        setName('')
        setIcon('paw')
        notify(label + ' added back')
        return
      }
      update((draft) => {
        draft.acct.logKinds = [
          ...(draft.acct.logKinds ?? []),
          { what: label, label, icon, tone: 'other' },
        ]
      })
      setName('')
      setIcon('paw')
      notify(label + ' added to the log')
      return
    }

    const key = editing
    const own = custom.some((kind) => kind.what === key)
    update((draft) => {
      if (own) {
        // The owner's own button carries its name in the log, so old entries
        // move to the new name with it.
        if (label !== key) {
          draft.log = draft.log.map((entry) =>
            entry.what === key ? { ...entry, what: label } : entry,
          )
          // The daily setting follows the button to its new name.
          draft.acct.dailyOff = (draft.acct.dailyOff ?? []).map((name) =>
            name === key ? label : name,
          )
        }
        draft.acct.logKinds = (draft.acct.logKinds ?? []).map((kind) =>
          kind.what === key ? { ...kind, what: label, label, icon } : kind,
        )
      } else {
        draft.acct.tapEdits = { ...(draft.acct.tapEdits ?? {}), [key]: { label, icon } }
      }
    })
    notify(label + ' updated')
    setEditing(null)
    setName('')
    setIcon('paw')
  }

  /** A button counts for today's status unless the owner left it out. */
  const countsDaily = (what: string): boolean =>
    !(state.acct.dailyOff ?? []).includes(what)

  /** Take a button in or out of today's status, so an occasional care stays out. */
  const toggleDaily = (what: string) => {
    const on = countsDaily(what)
    update((draft) => {
      const off = draft.acct.dailyOff ?? []
      draft.acct.dailyOff = on
        ? [...off.filter((key) => key !== what), what]
        : off.filter((key) => key !== what)
    })
    notify(kindLabel(what) + (on ? ' left out of today’s status' : ' counts for today’s status'))
  }

  /** Bring a removed default button back to the row. */
  const restoreKind = (what: string) => {
    const label = removedKinds.find((kind) => kind.what === what)?.label ?? what
    update((draft) => {
      draft.acct.tapHidden = (draft.acct.tapHidden ?? []).filter((key) => key !== what)
    })
    notify(label + ' added back')
  }

  const removeKind = (what: string) => {
    // A default button is only hidden, so the entries it logged keep their kind.
    const base = CARE_KINDS.some((kind) => kind.what === what)
    const removed = custom.find((kind) => kind.what === what)
    const label = kindLabel(what)
    if (editing === what) cancelEdit()
    update((draft) => {
      if (base) draft.acct.tapHidden = [...(draft.acct.tapHidden ?? []), what]
      else draft.acct.logKinds = (draft.acct.logKinds ?? []).filter((kind) => kind.what !== what)
    })
    notify(label + ' removed', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          if (base) {
            draft.acct.tapHidden = (draft.acct.tapHidden ?? []).filter((key) => key !== what)
          } else if (removed) {
            draft.acct.logKinds = [...(draft.acct.logKinds ?? []), removed]
          }
        }),
    })
  }

  // History keeps today only: older days sit on the calendar, one swipe away.
  const todaysLog = state.log.filter((entry) => sameDay(entry.t))
  /** Only the buttons the owner counts for the daily status, so an occasional
   * activity like Bath never holds the day open. */
  const dailyKinds = kinds.filter((kind) => countsDaily(kind.what))
  /** How many of those buttons are logged today, so the owner sees what is left. */
  const doneCount = dailyKinds.filter((kind) => loggedToday(state.log, kind.what)).length
  /** Every counted button was logged today, so the day's care is done. */
  const doneToday = dailyKinds.length > 0 && doneCount === dailyKinds.length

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
            {primary.length > 0 && (
              <div
                className="grid"
                style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 10 }}
              >
                {primary.map((item) => {
                  const entry = latest(state.log, item.what)
                  return (
                    <div key={item.what}>
                      <div className="k with-ic">
                        <Icon name={item.icon} size={12} />
                        <span>{item.label}</span>
                      </div>
                      <div className="v">{entry ? clock(entry.t) : 'Not yet'}</div>
                      {entry && <Note>{entry.who}</Note>}
                    </div>
                  )
                })}
              </div>
            )}

            <div
              className={`tap-card${primary.length > 0 ? ' log-tap' : ''}${
                state.log.length === 0 ? ' is-ready' : ''
              }`}
            >
              <div className="tap-head">
                <div>
                  <div className="k">One tap</div>
                  <div className="tap-title">
                    {kinds.length === 0 ? 'Add your first tap button' : 'Tap a button to log it'}
                  </div>
                </div>
                {kinds.length > 0 && <span className="tag">No typing</span>}
              </div>
              {kinds.length > 0 && (
                <div className="tap-row">
                  {kinds.map((item) => {
                  const done = loggedToday(state.log, item.what)
                  return (
                    <button
                      key={item.what}
                      type="button"
                      className={`tap-btn tap-${item.tone}${done ? ' is-logged' : ''}${
                        popped === item.what ? ' is-pop' : ''
                      }`}
                      onClick={() => logNow(item.what)}
                      aria-label={
                        done
                          ? `${item.label} logged. Tap to log another`
                          : `Add a ${item.label} entry to the log now`
                      }
                    >
                      <span className="tap-ic" aria-hidden="true">
                        <Icon name={item.icon} size={16} />
                      </span>
                      <span className="tap-plus" aria-hidden="true">
                        {done ? '✓' : '+'}
                      </span>
                        <b>{item.label}</b>
                      </button>
                    )
                  })}
                </div>
              )}
              {kinds.length > 0 && (
                <p className="tap-hint">Ticks stay filled until midnight.</p>
              )}
              {/* Setup is a small text action, not a tile: it changes the row, it
                  does not log care. */}
              <button
                type="button"
                className="tap-edit"
                aria-expanded={own}
                aria-controls="own-taps"
                onClick={() => setOwn((open) => !open)}
              >
                <Icon name="sparkle" size={11} />
                {own ? 'Hide setup' : kinds.length === 0 ? 'Set up your buttons' : 'Edit tap buttons'}
              </button>
              <Note>Logging as {who}.</Note>

              {own && (
                <div className="tap-setup" id="own-taps">
                  {/* With no buttons on the row, the list and its heading would
                      be an empty label above the form, so neither is drawn. */}
                  {kinds.length > 0 && (
                    <>
                      <div className="k with-ic">
                        <Icon name="sparkle" size={12} />
                        <span>
                          {editing ? 'Change ' + kindLabel(editing) : 'Your tap buttons'}
                        </span>
                      </div>
                      <div className="kind-list">
                        {kinds.map((kind) => (
                          <span className="kind-chip" key={kind.what}>
                            <Icon name={kind.icon} size={12} />
                            {kind.label}
                            <button
                              type="button"
                              className={countsDaily(kind.what) ? 'kind-daily on' : 'kind-daily'}
                              aria-pressed={countsDaily(kind.what)}
                              aria-label={'Count ' + kind.label + ' for today’s status'}
                              onClick={() => toggleDaily(kind.what)}
                            >
                              {countsDaily(kind.what) ? '✓' : ''}
                            </button>
                            <button
                              type="button"
                              className="kind-edit"
                              aria-label={'Edit ' + kind.label}
                              onClick={() => startEdit(kind)}
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              aria-label={'Remove ' + kind.label}
                              onClick={() => removeKind(kind.what)}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <Note>A ticked button counts for today’s status. Untick it to leave it out.</Note>
                    </>
                  )}
                  {removedKinds.length > 0 && (
                    <div className="kind-restore">
                      <div className="k">Removed</div>
                      <div className="kind-list">
                        {removedKinds.map((kind) => (
                          <span className="kind-chip is-off" key={kind.what}>
                            <Icon name={kind.icon} size={12} />
                            {kind.label}
                            <button
                              type="button"
                              aria-label={'Add back ' + kind.label}
                              onClick={() => restoreKind(kind.what)}
                            >
                              +
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <form className="kind-form" onSubmit={submitKind} noValidate>
                    <Field label="Activity">
                      <Input
                        name="label"
                        placeholder="Groomed, Training, Fresh water…"
                        maxLength={24}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                      />
                    </Field>
                    <div className="k with-ic">
                      <Icon name="sparkle" size={12} />
                      <span>Pick the icon</span>
                    </div>
                    <div
                      className="kind-pick"
                      role="group"
                      aria-label="Pick an icon for this activity"
                    >
                      {ICON_CHOICES.map((option) => (
                        <button
                          key={option}
                          type="button"
                          className={icon === option ? 'on' : undefined}
                          aria-pressed={icon === option}
                          aria-label={'Icon: ' + option}
                          onClick={() => setIcon(option)}
                        >
                          <Icon name={option} size={16} />
                        </button>
                      ))}
                    </div>
                    {error && (
                      <p className="auth-error" role="alert">
                        {error}
                      </p>
                    )}
                    <Button type="submit">{editing ? 'Save changes' : 'Add tap button'}</Button>
                    {editing && (
                      <Button type="button" variant="ghost" onClick={cancelEdit}>
                        Cancel
                      </Button>
                    )}
                  </form>
                </div>
              )}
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
        </div>
      </Card>

      <Card>
        <div className="log-history">
          <div className="tap-title">History</div>
          <button type="button" className="cal-today" onClick={() => showSlide(1)}>
            Calendar
          </button>
        </div>
        <div className="log-day">
          <b>Today</b>
          <span>{shortDate(new Date())}</span>
          {doneToday ? (
            <Tag>Done for the day</Tag>
          ) : (
            dailyKinds.length > 0 && (
              <span className="log-progress">
                {doneCount} of {dailyKinds.length} done
              </span>
            )
          )}
        </div>
        {todaysLog.length === 0 ? (
          <Note>Nothing logged yet today. Tap a button above to start the log.</Note>
        ) : (
          <div className="log-list">
            {todaysLog.map((entry) => (
              <div className="log-row" key={entry.t + entry.what}>
                <span
                  className={`log-dot log-dot-${logTone(entry.what)}`}
                  aria-hidden="true"
                />
                <div className="log-what">
                  <b>{kindLabel(entry.what)}</b>
                  <span>{entry.who}</span>
                </div>
                <span className="log-when">{clock(entry.t)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <WeeklyPlan />
    </>
  )
}
