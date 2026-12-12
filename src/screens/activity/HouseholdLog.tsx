import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input } from '../../components/ui/Field'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { CARE_KINDS, ICON_CHOICES, careKindsFor, logTone } from '../../lib/careLog'
import { today, ymd } from '../../lib/format'
import { Icon, type IconName } from '../../lib/icons'
import { usePet } from '../../store/PetStore'
import type { LogEntry } from '../../types'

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

/** "Today" and "Yesterday" name the day; any older day gets its weekday. */
const dayLabel = (iso: string): string => {
  const date = new Date(iso)
  const key = ymd(date)
  if (key === today()) return 'Today'
  if (key === ymd(new Date(Date.now() - 864e5))) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'long' })
}

const longDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

/** The log holds enough days to look back through, not only this morning. */
const LOG_LIMIT = 200

export function HouseholdLog({ onOpenCalendar }: { onOpenCalendar?: () => void }) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const who = state.acct.owner.trim() || 'You'
  const kinds = careKindsFor(state.acct)
  const custom = state.acct.logKinds ?? []
  // The tile that was just tapped, so every tap replays the press animation
  // even when that kind was already logged today.
  const [popped, setPopped] = useState('')
  /** The activity being typed, and the icon it will carry. */
  const [name, setName] = useState('')
  const [icon, setIcon] = useState<IconName>('paw')
  const [error, setError] = useState('')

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

  const addKind = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const label = name.trim().replace(/\s+/g, ' ')
    if (label.length < 2) {
      setError('Give the activity a name.')
      return
    }
    if (kinds.some((kind) => kind.label.toLowerCase() === label.toLowerCase())) {
      setError('That activity is already in the log.')
      return
    }
    setError('')
    update((draft) => {
      draft.acct.logKinds = [
        ...(draft.acct.logKinds ?? []),
        { what: label, label, icon, tone: 'other' },
      ]
    })
    setName('')
    setIcon('paw')
    notify(label + ' added to the log')
  }

  const removeKind = (what: string) => {
    const removed = custom.find((kind) => kind.what === what)
    update((draft) => {
      draft.acct.logKinds = (draft.acct.logKinds ?? []).filter((kind) => kind.what !== what)
    })
    notify(what + ' removed', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          if (removed) draft.acct.logKinds = [...(draft.acct.logKinds ?? []), removed]
        }),
    })
  }

  // One group per day, newest first. The stored log is already newest first, so
  // a new day starts a group and the entries after it belong to that day.
  const history = useMemo(() => {
    const groups: { key: string; label: string; date: string; entries: LogEntry[] }[] = []
    for (const entry of state.log) {
      const key = ymd(new Date(entry.t))
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.entries.push(entry)
      else
        groups.push({
          key,
          label: dayLabel(entry.t),
          date: longDate(entry.t),
          entries: [entry],
        })
    }
    return groups
  }, [state.log])

  return (
    <>
      <SectionTitle>Household log</SectionTitle>

      <Card>
        <div className="k">Latest care</div>
        <div
          className="grid"
          style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 6 }}
        >
          {CARE_KINDS.map((item) => {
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
      </Card>

      <Card className={state.log.length === 0 ? 'tap-card is-ready' : 'tap-card'}>
        <div className="tap-head">
          <div>
            <div className="k">One tap</div>
            <div className="tap-title">Tap a button to log it</div>
          </div>
          <span className="tag">No typing</span>
        </div>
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
        <p className="tap-hint">Ticks stay filled until midnight.</p>
        <Note>Logging as {who}.</Note>
      </Card>

      <Card>
        <div className="tap-head">
          <div>
            <div className="k">Make it yours</div>
            <div className="tap-title">Add an activity</div>
          </div>
          <span className="tag">Your icon</span>
        </div>
        <form className="kind-form" onSubmit={addKind} noValidate>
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
          <div className="kind-pick" role="group" aria-label="Pick an icon for this activity">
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
          <Button type="submit">Add activity</Button>
        </form>
        {custom.length > 0 && (
          <div className="kind-list">
            {custom.map((kind) => (
              <span className="kind-chip" key={kind.what}>
                <Icon name={kind.icon as IconName} size={12} />
                {kind.label}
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
        )}
      </Card>

      <Card>
        <div className="tap-head">
          <div>
            <div className="k">History</div>
            <div className="tap-title">Every log, newest first</div>
          </div>
          {onOpenCalendar && (
            <button type="button" className="cal-today" onClick={onOpenCalendar}>
              Calendar
            </button>
          )}
        </div>
        {history.length === 0 ? (
          <Note>No entries yet. Tap a button above to start the log.</Note>
        ) : (
          <div className="log-list">
            {history.map((group) => (
              <div key={group.key}>
                <div className="log-day">
                  <b>{group.label}</b>
                  <span>{group.date}</span>
                </div>
                {group.entries.map((entry) => (
                  <div className="log-row" key={entry.t + entry.what}>
                    <span
                      className={`log-dot log-dot-${logTone(entry.what)}`}
                      aria-hidden="true"
                    />
                    <div className="log-what">
                      <b>{entry.what}</b>
                      <span>{entry.who}</span>
                    </div>
                    <span className="log-when">{clock(entry.t)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  )
}
