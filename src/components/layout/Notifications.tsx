import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../lib/icons'
import { logTone } from '../../lib/careLog'
import { timeAgo } from '../../lib/format'
import { usePet } from '../../store/PetStore'
import type { LogEntry, Tab } from '../../types'

/** How many entries the panel lists; the Activity log keeps the full thirty. */
const SHOWN = 8

/**
 * When this device last opened the panel for a pet. It sits outside the saved
 * pet data: it is a reading marker, not part of the pet's history.
 */
const SEEN_KEY = 'pawtrack.notifications.seen.v1'

type Seen = Record<string, string>

function readSeen(): Seen {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([, at]) => typeof at === 'string' && !Number.isNaN(Date.parse(at)),
      ),
    ) as Seen
  } catch {
    return {}
  }
}

/**
 * Entries logged since the panel was last opened. A pet whose panel has never
 * been opened has nothing to compare against, so it starts with no badge.
 */
function unreadCount(log: LogEntry[], since: string | undefined): number {
  const after = since ? Date.parse(since) : NaN
  if (Number.isNaN(after)) return 0
  return log.filter((entry) => Date.parse(entry.t) > after).length
}

/** The header bell: recent care entries live here, not at the end of Activity. */
export function Notifications({ active }: { active: Tab }) {
  const { state } = usePet()
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState<Seen>(readSeen)
  const wrap = useRef<HTMLDivElement>(null)
  const bell = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const log = state.log
  const unread = unreadCount(log, seen[state.active])
  const shown = log.slice(0, SHOWN)

  // Opening the list reads it: the badge clears, and this moment is remembered
  // for this pet so an entry logged later can bring the badge back.
  function openPanel() {
    const moment = new Date().toISOString()
    const next = { ...seen, [state.active]: moment }
    setSeen(next)
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(next))
    } catch {
      /* storage unavailable: the badge still clears for this session */
    }
    setOpen(true)
  }

  /**
   * Closing from inside the panel hands the keyboard back to the bell, so a
   * reader who opened it by keyboard is not dropped somewhere else on the page.
   */
  function close(restoreFocus = false) {
    setOpen(false)
    if (restoreFocus) bell.current?.focus()
  }

  // A panel left open while you move around the app gets in the way.
  useEffect(() => {
    setOpen(false)
  }, [active, state.active])

  // The panel takes focus when it opens: the dialog name is announced, Tab
  // reaches its controls, and Escape is heard here rather than on the page.
  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const node = wrap.current
    const away = (event: PointerEvent) => {
      if (!node?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close(true)
    }
    // Tabbing past the panel closes it instead of leaving it floating beside
    // whatever now has focus. The focus that left is left where the reader put it.
    const leave = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null
      if (next && !node?.contains(next)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    node?.addEventListener('focusout', leave)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape)
      node?.removeEventListener('focusout', leave)
    }
  }, [open])

  const label =
    unread > 0
      ? `Notifications, ${unread} new ${unread === 1 ? 'entry' : 'entries'}`
      : 'Notifications'

  return (
    <div className="notif" ref={wrap}>
      <button
        type="button"
        ref={bell}
        className={open ? 'icon-btn on' : 'icon-btn'}
        onClick={() => (open ? close() : openPanel())}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? 'notifications' : undefined}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <Icon name="bell" size={18} />
        {unread > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="notif-panel"
          id="notifications"
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          ref={panel}
        >
          <div className="notif-head">
            <div>
              <b>Notifications</b>
              <span>Care logged on this device</span>
            </div>
            <button
              type="button"
              className="notif-close"
              aria-label="Close notifications"
              onClick={() => close(true)}
            >
              ✕
            </button>
          </div>

          {log.length === 0 ? (
            <p className="notif-empty">
              Nothing yet. Tap Fed, Meds or Walked on Activity and it lands here.
            </p>
          ) : (
            <>
              <div className="log-list">
                {shown.map((entry) => (
                  <div className="log-row" key={entry.t + entry.what}>
                    <span
                      className={`log-dot log-dot-${logTone(entry.what)}`}
                      aria-hidden="true"
                    />
                    <div className="log-what">
                      <b>{entry.what}</b>
                      <span>{entry.who}</span>
                    </div>
                    <time
                      className="log-when"
                      dateTime={entry.t}
                      title={new Date(entry.t).toLocaleString()}
                    >
                      {timeAgo(entry.t)}
                    </time>
                  </div>
                ))}
              </div>
              {log.length > SHOWN && (
                <p className="notif-more">
                  Newest {SHOWN} of {log.length}. The full log is on Activity.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
