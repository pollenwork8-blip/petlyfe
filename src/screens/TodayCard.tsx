import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ShareWhatsApp } from '../components/ui/ShareWhatsApp'
import { Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { latestTaskToday, loggedTaskToday, tasksForDay, useCareTick } from '../lib/careTick'
import { taskLook } from '../lib/careLog'
import { TIMELINE_ID, addForumPost, getCommunity } from '../lib/community'
import { age, dleft, isMonthlyBirthday, ymd } from '../lib/format'
import { Icon, type IconName } from '../lib/icons'
import type { PetMoment } from '../lib/momentShare'
import { petName } from '../lib/pet'
import { allRecords, reminderShareText, type FlatRecord } from '../lib/records'
import { careStreak } from '../lib/streak'
import {
  cachedWeather,
  refreshWeather,
  weatherKind,
  weatherLabel,
  type WeatherKind,
  type WeatherNow,
} from '../lib/weather'
import { usePet } from '../store/PetStore'
import type { Tab, WeekTask } from '../types'

/** Days ahead that still count as coming up on the Today card. */
const SOON_DAYS = 7
/** Most rows the card lists before it points to the full list. */
const MAX_ROWS = 3

const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

function dueLabel(left: number): string {
  if (left < 0) {
    const days = Math.abs(left)
    return days + (days === 1 ? ' day overdue' : ' days overdue')
  }
  if (left === 0) return 'Today'
  return 'In ' + left + (left === 1 ? ' day' : ' days')
}

/** Icon and brand tone for a due row, by the kind of record. */
function dueLook(kind: FlatRecord['kind'], left: number): { icon: IconName; tone: string } {
  if (kind === 'vax') return { icon: 'syringe', tone: 'tone-meds' }
  if (kind === 'appt') return { icon: 'calendar', tone: 'tone-walk' }
  if (kind === 'rem') return { icon: 'bell', tone: left < 0 ? 'tone-over' : 'tone-feed' }
  return { icon: 'clip', tone: 'tone-other' }
}

const SUN = '#F2C84B'
const MOON = '#F4DE9B'
const CLOUD = '#FFFDF8'
const RAIN = '#7FB8D6'
const CLOUD_EDGE = 'rgba(41,45,41,.12)'

/** One flat cloud silhouette, kept centred on (48, 48) with x and y as offsets. */
function Cloud({ x = 0, y = 0, scale = 0.8 }: { x?: number; y?: number; scale?: number }) {
  const tx = x + 48 * (1 - scale)
  const ty = y + 48 * (1 - scale)
  return (
    <g transform={`translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale})`}>
      <path
        d="M77.4 40.2C74.7 26.4 62.6 16 48 16c-11.6 0-21.6 6.6-26.6 16.2C9.4 33.4 0 43.6 0 56c0 13.2 10.8 24 24 24h52c11 0 20-9 20-20 0-10.6-8.2-19.1-18.6-19.8Z"
        fill={CLOUD}
        stroke={CLOUD_EDGE}
        strokeWidth="1.6"
      />
    </g>
  )
}

function SunRays() {
  return (
    <g className="wx-spin" stroke={SUN} strokeWidth="4" strokeLinecap="round">
      <path d="M48 14v6M48 76v6M14 48h6M76 48h6" />
      <path d="M24 24l4.2 4.2M67.8 67.8 72 72M24 72l4.2-4.2M67.8 28.2 72 24" />
    </g>
  )
}

function Moon() {
  return (
    <>
      <mask id="wx-moon-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96">
        <rect width="96" height="96" fill="#fff" />
        <circle cx="64" cy="38" r="21" fill="#000" />
      </mask>
      <circle cx="48" cy="48" r="25" fill={MOON} mask="url(#wx-moon-cut)" />
    </>
  )
}

function Stars() {
  return (
    <g className="wx-twinkle" fill={MOON}>
      <path d="M23 22l1.7 4.4 4.4 1.7-4.4 1.7L23 34.2l-1.7-4.4-4.4-1.7 4.4-1.7L23 22Z" />
      <circle cx="78" cy="22" r="1.9" />
      <circle cx="84" cy="36" r="1.3" />
    </g>
  )
}

/** Small flat drawing for the weather beside the greeting. */
function WeatherArt({ kind }: { kind: WeatherKind }) {
  return (
    <svg className="wx-svg" viewBox="0 0 96 96" width="88" height="88" aria-hidden="true">
      {kind === 'sun' && (
        <g className="wx-sun">
          <SunRays />
          <circle cx="48" cy="48" r="18" fill={SUN} />
        </g>
      )}
      {kind === 'moon' && (
        <>
          <Stars />
          <g className="wx-bob">
            <Moon />
          </g>
        </>
      )}
      {kind === 'partly' && (
        <>
          <g className="wx-sun">
            <circle cx="36" cy="34" r="12" fill={SUN} />
            <g stroke={SUN} strokeWidth="3.6" strokeLinecap="round">
              <path d="M36 12v5M14 34h5M21.5 19.5l3.2 3.2M50.5 19.5l-3.2 3.2" />
            </g>
          </g>
          <g className="wx-bob">
            <Cloud x={2} y={10} scale={0.84} />
          </g>
        </>
      )}
      {kind === 'moon-cloud' && (
        <>
          <Stars />
          <g className="wx-bob">
            <g transform="translate(-10 -12)">
              <Moon />
            </g>
            <Cloud x={2} y={18} scale={0.72} />
          </g>
        </>
      )}
      {kind === 'cloud' && (
        <g className="wx-bob">
          <Cloud y={0} scale={0.86} />
        </g>
      )}
      {kind === 'fog' && (
        <>
          <g className="wx-bob">
            <Cloud y={-13} scale={0.78} />
          </g>
          <g className="wx-fog" stroke={CLOUD} strokeWidth="4.6" strokeLinecap="round">
            <path d="M26 72h44" />
            <path d="M33 81h36" />
            <path d="M40 90h24" />
          </g>
        </>
      )}
      {kind === 'rain' && (
        <>
          <g className="wx-bob">
            <Cloud y={-13} scale={0.78} />
          </g>
          <g className="wx-rain" stroke={RAIN} strokeWidth="4" strokeLinecap="round">
            <path d="M36 70l-3 10" />
            <path d="M50 70l-3 10" />
            <path d="M64 70l-3 10" />
          </g>
        </>
      )}
      {kind === 'snow' && (
        <>
          <g className="wx-bob">
            <Cloud y={-13} scale={0.78} />
          </g>
          <g fill={CLOUD} stroke={CLOUD_EDGE} strokeWidth="1.4">
            <circle className="wx-flake" cx="36" cy="73" r="4" />
            <circle className="wx-flake" cx="50" cy="84" r="4" />
            <circle className="wx-flake" cx="64" cy="73" r="4" />
          </g>
        </>
      )}
      {kind === 'storm' && (
        <>
          <g className="wx-bob">
            <Cloud y={-15} scale={0.78} />
          </g>
          <g className="wx-bolt">
            <path d="M52 60 42 76h7l-3 12 12-16h-7l4-12Z" fill={SUN} />
          </g>
        </>
      )}
    </svg>
  )
}

type TodayCardProps = {
  /** Open a tab from the card, such as Friends from the share prompt. */
  onOpen: (tab: Tab) => void
  /** Open the screen for one due row: a vaccine, a health record or an appointment. */
  onOpenRecord: (record: FlatRecord) => void
  /** Show the greeting by the owner's name. The Pet profile turns it off. */
  showGreeting?: boolean
}

/**
 * Today card on the home screen. On a new day it greets the owner by name
 * beside a small weather drawing, then shows due dates and reminders first,
 * then today's plan, then the pet's age. It reads only what is already on the
 * phone, plus saved weather, so it works offline.
 */
export function TodayCard({ onOpen, onOpenRecord, showGreeting = true }: TodayCardProps) {
  const { state, session, update } = usePet()
  const { notify } = useToast()
  const tickTask = useCareTick()
  const [wx, setWx] = useState<WeatherNow | null>(() => cachedWeather())
  const [popped, setPopped] = useState<number | null>(null)
  const [sharing, setSharing] = useState(false)
  const [moment, setMoment] = useState<PetMoment | null>(null)
  const [posting, setPosting] = useState(false)

  useEffect(() => {
    let live = true
    void refreshWeather().then((next) => {
      if (live && next) setWx(next)
    })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!moment) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoment(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [moment])

  const now = new Date()
  const name = petName(state.pet)
  const owner = String(state.acct.owner ?? '').trim()
  const hour = now.getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const greeting = owner ? hello + ', ' + owner : hello
  const art = wx
    ? weatherKind(wx.code, wx.isDay)
    : hour >= 6 && hour < 18
      ? 'sun'
      : 'moon'

  // Overdue dates, dates due today, and dates in the next few days. Dates
  // marked done on the reminders list stay hidden until their date changes.
  const due = allRecords(state)
    .flatMap((record) => {
      if (!record.next || state.done?.[record.key]) return []
      const left = dleft(record.next)
      return left <= SOON_DAYS ? [{ ...record, next: record.next, left }] : []
    })
    .sort((a, b) => a.next.localeCompare(b.next))

  const tasks = tasksForDay(state.week ?? [], now)
  const doneTasks = tasks.filter((task) => loggedTaskToday(state.log, task.id, now)).length
  const streak = careStreak(state.log, now)
  const streakTitle = streak.active
    ? streak.careDays + (streak.careDays === 1 ? ' care day in a row' : ' care days in a row')
    : 'Start a gentle streak'
  const streakNote = !streak.active
    ? 'Tick a task to begin'
    : streak.todayLogged
      ? 'Today is in'
      : 'Tick a task to keep it going'

  const ageText = state.pet.birthday ? age(state.pet.birthday) : ''
  // The age card shows only on the pet's monthly birthday, and goes once the
  // owner shares it that day. It comes back on the next monthly birthday.
  const showAge =
    Boolean(ageText) &&
    isMonthlyBirthday(state.pet.birthday, now) &&
    state.pet.momentShared !== ymd(now)

  const headDate = now.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const dueTitle = due.some((item) => item.left < 0)
    ? 'Care is due'
    : due[0]?.left === 0
      ? 'Due today'
      : 'Coming up soon'

  const tick = (task: WeekTask) => {
    setPopped(task.id)
    window.setTimeout(() => setPopped((current) => (current === task.id ? null : current)), 500)
    tickTask(task)
  }

  /** Build the milestone card, then let the owner check it before posting. */
  const shareAge = async () => {
    if (sharing) return
    if (!state.acct.username) {
      notify('Choose your Pet Friends username first')
      onOpen('neighbourhood')
      return
    }
    setSharing(true)
    try {
      const { petMoment } = await import('../lib/momentShare')
      const next = await petMoment(state.pet, name, ageText)
      if (!next) {
        notify('Could not make the share image. Try again.')
        return
      }
      setMoment(next)
    } catch {
      notify('Could not make the share image. Try again.')
    } finally {
      setSharing(false)
    }
  }

  const postMoment = async () => {
    if (!moment || posting) return
    const username = state.acct.username
    if (!username) {
      notify('Choose your Pet Friends username first')
      setMoment(null)
      onOpen('neighbourhood')
      return
    }
    setPosting(true)
    try {
      if (!getCommunity().userId) {
        notify('Connect to the internet to post to Friends.')
        return
      }
      addForumPost(TIMELINE_ID, {
        author: username,
        email: session ?? '',
        text: moment.text,
        photo: { name: moment.fileName, type: 'image/jpeg', data: moment.dataUrl },
        petPhoto: state.pet.photo?.data ?? null,
      })
      // Shared today: hide the age card until the next monthly birthday.
      update((draft) => {
        draft.pet.momentShared = ymd(new Date())
      })
      setMoment(null)
      notify('Shared to Friends', {
        label: 'View',
        run: () => onOpen('neighbourhood'),
      })
    } finally {
      setPosting(false)
    }
  }

  return (
    <>
      <Card className="today-card">
      <div className="today-hero">
        <div className="today-hero-copy">
          {showGreeting && <div className="today-greet">{greeting}</div>}
          <div className={'today-streak' + (streak.active ? ' is-on' : '')} role="status">
            <span className="today-streak-ic" aria-hidden="true">
              <Icon name={streak.active ? 'paw' : 'sparkle'} size={12} />
            </span>
            <b>{streakTitle}</b>
            <span className="today-streak-sub">{streakNote}</span>
          </div>
          <div className="k with-ic today-date">
            <Icon name="clock" size={12} />
            <span>Today · {headDate}</span>
          </div>
          {wx ? (
            <div className="today-wx">
              <b>{Math.round(wx.temp)}°</b>
              <span>
                {weatherLabel(wx.code)}
                {wx.place ? ' · ' + wx.place : ''}
              </span>
            </div>
          ) : null}
        </div>
        <div className="today-art">
          <WeatherArt kind={art} />
        </div>
      </div>

      {due.length > 0 && (
        <>
          <div className="today-title">{dueTitle}</div>
          <div className="today-list">
            {due.slice(0, MAX_ROWS).map((item) => {
              // An appointment keeps its time on its own line, so the row is
              // easy to read on the day. The full label is still used for sharing.
              const title =
                item.kind === 'appt'
                  ? 'Vet appointment' + (item.vet ? ' · ' + item.vet : '')
                  : item.type
              const look = dueLook(item.kind, item.left)
              return (
                <div key={item.key} className="today-row today-row-share">
                  <button
                    type="button"
                    className="today-row-main"
                    onClick={() => onOpenRecord(item)}
                  >
                    <span className={'today-ic ' + look.tone} aria-hidden="true">
                      <Icon name={look.icon} size={15} />
                    </span>
                    <span className="today-due-copy">
                      <span className="today-what">{title}</span>
                      {item.kind === 'appt' && item.time ? (
                        <span className="today-when">
                          <Icon name="clock" size={11} />
                          {item.time}
                        </span>
                      ) : null}
                    </span>
                    <Tag warn={item.left < 0}>{dueLabel(item.left)}</Tag>
                  </button>
                  <ShareWhatsApp
                    share={reminderShareText(name, item)}
                    label={'Share ' + item.type + ' reminder on WhatsApp'}
                  />
                </div>
              )
            })}
          </div>
          {due.length > MAX_ROWS && (
            <small className="note today-more">
              {due.length - MAX_ROWS} more on the reminders list.
            </small>
          )}
        </>
      )}

      {tasks.length > 0 && (
        <>
          <div className="today-title-row">
            <div className="today-title">Today’s plan</div>
            <span className="today-count">
              {doneTasks} of {tasks.length} done
            </span>
          </div>
          <div
            className="today-progress"
            role="progressbar"
            aria-label="Today’s plan done"
            aria-valuemin={0}
            aria-valuemax={tasks.length}
            aria-valuenow={doneTasks}
          >
            <i style={{ width: Math.round((doneTasks / tasks.length) * 100) + '%' }} />
          </div>
          <div className="today-list">
            {tasks.slice(0, MAX_ROWS).map((task) => {
              const entry = latestTaskToday(state.log, task.id, now)
              const done = Boolean(entry)
              const look = taskLook(task.what)
              return (
                <button
                  key={task.id}
                  type="button"
                  className={
                    'today-row today-tick' +
                    (done ? ' is-done' : '') +
                    (popped === task.id ? ' is-pop' : '')
                  }
                  aria-pressed={done}
                  aria-label={
                    done
                      ? task.what + ' logged today. Tap to log it again'
                      : 'Log ' + task.what + ' now'
                  }
                  onClick={() => tick(task)}
                >
                  <span className={'today-tick-ic ' + look.tone} aria-hidden="true">
                    <Icon name={look.icon} size={14} />
                  </span>
                  <span className="today-tick-copy">
                    <span className="today-what">{task.what}</span>
                    <span className="today-tick-when">
                      {entry ? clock(entry.t) + ' · logged' : 'Tap to log'}
                    </span>
                  </span>
                  <span className="today-tick-check" aria-hidden="true">
                    {done ? '✓' : '+'}
                  </span>
                </button>
              )
            })}
          </div>
          {tasks.length > MAX_ROWS && (
            <small className="note today-more">
              {tasks.length - MAX_ROWS} more in today’s plan.
            </small>
          )}
        </>
      )}

      {showAge && (
        <div
          className={
            'today-age' + (due.length > 0 || tasks.length > 0 ? ' has-top' : '')
          }
        >
          <div className="today-title today-age-title">
            <span className="today-age-ic" aria-hidden="true">
              <Icon name="cake" size={14} />
            </span>
            {name} is {ageText} today.
          </div>
          <Button
            type="button"
            variant="ghost"
            className="today-share"
            onClick={() => void shareAge()}
            disabled={sharing}
          >
            <Icon name="share" size={14} />
            {sharing ? 'Making your card…' : 'Share to Friends'}
          </Button>
        </div>
      )}

      {!due.length && !tasks.length && !showAge && (
        <div className="today-title">Nothing due today.</div>
      )}
      </Card>
      {moment && (
        <div
          className="moment-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Share to Friends"
          onClick={() => {
            if (!posting) setMoment(null)
          }}
        >
          <div className="moment-card" onClick={(event) => event.stopPropagation()}>
            <img className="moment-art" src={moment.dataUrl} alt={moment.text} />
            <div className="moment-copy">
              <b>{moment.text}</b>
              <span className="note">
                Posts to the Friends timeline as @{state.acct.username}.
              </span>
            </div>
            <div className="moment-actions">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setMoment(null)}
                disabled={posting}
              >
                Cancel
              </Button>
              <Button type="button" onClick={() => void postMoment()} disabled={posting}>
                {posting ? 'Posting…' : 'Post to Friends'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
