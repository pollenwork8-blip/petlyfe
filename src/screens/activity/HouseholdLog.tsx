import { useState } from 'react'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { CARE_KINDS } from '../../lib/careLog'
import { timeAgo } from '../../lib/format'
import { Icon } from '../../lib/icons'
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

export function HouseholdLog() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const who = state.acct.owner.trim() || 'You'
  // The tile that was just tapped, so every tap replays the press animation
  // even when that kind was already logged today.
  const [popped, setPopped] = useState('')

  const logNow = (what: string) => {
    const entry: LogEntry = { t: new Date().toISOString(), who, what }
    setPopped(what)
    window.setTimeout(() => setPopped((current) => (current === what ? '' : current)), 500)
    update((draft) => {
      draft.log.unshift(entry)
      draft.log = draft.log.slice(0, 30)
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
                <div className="v">{entry ? timeAgo(entry.t) : 'Not yet'}</div>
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
          {CARE_KINDS.map((item) => {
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
                <b>{done ? 'Logged' : item.label}</b>
              </button>
            )
          })}
        </div>
        <p className="tap-hint">Ticks stay filled until midnight.</p>
        <Note>Logs it as {who}. Change your name in Account if that’s not you.</Note>
      </Card>
    </>
  )
}
