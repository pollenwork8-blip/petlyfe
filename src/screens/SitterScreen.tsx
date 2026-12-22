import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Logo } from '../components/ui/Logo'
import { PetAvatar } from '../components/ui/PetAvatar'
import { Note } from '../components/ui/Tag'
import { waNum } from '../lib/format'
import {
  enableSitterPush,
  fetchSitterSheet,
  isSitterToken,
  shortDate,
  sitterPushOn,
  submitSitterDone,
  type SitterPushResult,
  type SitterSheet,
} from '../lib/sitter'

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

/** The weekday the care plan uses: 0 is Monday and 6 is Sunday. */
const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

const digits = (phone: string): string => phone.replace(/[^0-9]/g, '')
const telHref = (phone: string): string => 'tel:' + phone.replace(/[^0-9+]/g, '')

type View =
  | { state: 'loading' }
  | { state: 'ok'; sheet: SitterSheet; expiresAt: string; done: string[]; day: number | null }
  | { state: 'inactive' }
  | { state: 'failed' }

/**
 * The care page a pet sitter opens from the shared link. It needs no account or
 * install: the token in the address asks the server for one care sheet, and
 * this screen shows only the fields the owner chose to share. The only action
 * is a Done tap on today's tasks.
 */
export function SitterScreen({ token }: { token: string }) {
  const [view, setView] = useState<View>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [day, setDay] = useState(() => dayIndex(new Date()))
  const [done, setDone] = useState<string[]>([])
  const [saving, setSaving] = useState('')
  const [tapError, setTapError] = useState('')
  const [push, setPush] = useState<'off' | 'on' | 'checking'>('checking')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushMsg, setPushMsg] = useState('')

  // The address holds the secret token: keep search engines away and do not
  // pass the full address on to any outside link.
  useEffect(() => {
    const add = (name: string, content: string) => {
      const meta = document.createElement('meta')
      meta.name = name
      meta.content = content
      document.head.appendChild(meta)
      return meta
    }
    const robots = add('robots', 'noindex, nofollow')
    const referrer = add('referrer', 'no-referrer')
    return () => {
      robots.remove()
      referrer.remove()
    }
  }, [])

  // A phone that already allowed plan-update pushes shows them as on.
  useEffect(() => {
    let cancelled = false
    void sitterPushOn().then((on) => {
      if (!cancelled) setPush(on ? 'on' : 'off')
    })
    return () => {
      cancelled = true
    }
  }, [token])

  // The care sheet is read again every 15 seconds while the page is open, and
  // when the page comes back to the front. Tasks the owner adds or removes show
  // up without a reload; a silent check that fails keeps the page on screen.
  useEffect(() => {
    let cancelled = false
    let busy = false
    if (!isSitterToken(token)) {
      setView({ state: 'inactive' })
      return
    }
    setView({ state: 'loading' })
    setTapError('')

    const load = (silent: boolean) => {
      if (busy) return
      if (silent && document.visibilityState === 'hidden') return
      busy = true
      void fetchSitterSheet(token).then((result) => {
        busy = false
        if (cancelled) return
        if (result.state === 'ok') {
          if (!silent) setDay(result.day ?? dayIndex(new Date()))
          setDone(result.done)
          setView({
            state: 'ok',
            sheet: result.sheet,
            expiresAt: result.expiresAt,
            done: result.done,
            day: result.day,
          })
          return
        }
        if (result.state === 'inactive') {
          setDone([])
          setView({ state: 'inactive' })
          return
        }
        if (!silent) {
          setDone([])
          setView({ state: 'failed' })
        }
      })
    }

    load(false)
    const timer = window.setInterval(() => load(true), 15000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load(true)
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [token, attempt])

  const top = (
    <div className="sitter-top">
      <Logo height={24} />
      <span>Care page</span>
    </div>
  )

  if (view.state === 'loading') {
    return (
      <div className="sitter">
        {top}
        <Card className="sitter-state" aria-busy="true">
          <h1>Opening care page…</h1>
        </Card>
      </div>
    )
  }

  if (view.state === 'inactive') {
    return (
      <div className="sitter">
        {top}
        <Card className="sitter-state">
          <h1>This link is not active</h1>
          <p className="note">Ask the owner for a new sitter link.</p>
        </Card>
      </div>
    )
  }

  if (view.state === 'failed') {
    return (
      <div className="sitter">
        {top}
        <Card className="sitter-state">
          <h1>Could not open this link</h1>
          <p className="note">Check your connection and try again.</p>
          <Button type="button" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </Card>
      </div>
    )
  }

  const { sheet, expiresAt } = view
  const pet = sheet.pet ?? { name: '', type: '', breed: '', age: '', photo: '' }
  const week = Array.isArray(sheet.week) ? sheet.week : []
  const vets = (Array.isArray(sheet.vets) ? sheet.vets : []).filter(
    (vet) => vet && typeof vet.name === 'string' && vet.name,
  )
  const today = view.day ?? dayIndex(new Date())
  const shown = week.filter((task) => task && task.day === day && task.what)
  const shownDone = shown.filter((task) => done.includes(task.what)).length
  const facts = [pet.type, pet.breed, pet.age].filter(Boolean)

  const markDone = async (what: string) => {
    if (saving || done.includes(what)) return
    setSaving(what)
    setTapError('')
    const result = await submitSitterDone(token, what)
    setSaving('')
    if (result === 'ok') {
      setDone((current) => (current.includes(what) ? current : [...current, what]))
      return
    }
    if (result === 'inactive') {
      setView({ state: 'inactive' })
      return
    }
    setTapError(
      result === 'not-today'
        ? 'This task is not on today’s plan now. Reload the page to see the latest plan.'
        : 'Could not save this tap. Check your connection and try again.',
    )
  }
  const turnOnPush = async () => {
    if (pushBusy) return
    setPushBusy(true)
    setPushMsg('')
    const result: SitterPushResult = await enableSitterPush(token)
    setPushBusy(false)
    if (result === 'on') {
      setPush('on')
      return
    }
    if (result === 'inactive') {
      setView({ state: 'inactive' })
      return
    }
    setPushMsg(
      result === 'needs-install'
        ? 'On iPhone, add this page to your Home Screen first, then turn notifications on.'
        : result === 'denied'
          ? 'Notifications are blocked for this page. Allow them in your browser settings.'
          : result === 'blocked'
            ? 'Notifications were not allowed. Try again and choose Allow.'
            : result === 'unsupported'
              ? 'This browser cannot turn on notifications. Reload the page to see plan changes.'
              : 'Could not turn on notifications. Check your connection and try again.',
    )
  }
  const avatarPet = {
    name: pet.name || 'Pet',
    emoji: 'dog',
    gender: '',
    birthday: '',
    photo: pet.photo ? { name: 'photo', type: 'image/jpeg', data: pet.photo } : null,
  }

  return (
    <div className="sitter">
      {top}

      <Card className="sitter-hero">
        <PetAvatar pet={avatarPet} />
        <div>
          <h1 className="sitter-name">{pet.name || 'Your pet'}</h1>
          {facts.length > 0 && <p className="sitter-sub">{facts.join(' · ')}</p>}
          {sheet.owner && <p className="sitter-by">Shared by {sheet.owner}</p>}
        </div>
      </Card>

      {sheet.note && (
        <Card>
          <h2 className="sitter-h">Note from {sheet.owner || 'the owner'}</h2>
          <p className="sitter-note">{sheet.note}</p>
        </Card>
      )}

      <Card>
        <h2 className="sitter-h">Care tasks</h2>
        <div className="week-strip" role="tablist" aria-label="Days of the week">
          {DAYS.map((label, index) => {
            const count = week.filter((task) => task.day === index).length
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={day === index}
                aria-label={DAY_NAMES[index] + (count ? ', ' + count + ' tasks' : '')}
                className={
                  'week-day' + (day === index ? ' on' : '') + (index === today ? ' today' : '')
                }
                onClick={() => setDay(index)}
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
          {day === today && <span className="week-today">Today</span>}
          {shown.length > 0 && (
            <span>
              {day === today
                ? shownDone + ' of ' + shown.length + ' done'
                : shown.length + (shown.length === 1 ? ' task' : ' tasks')}
            </span>
          )}
        </div>
        {shown.length === 0 ? (
          <Note>No tasks planned for {DAY_NAMES[day]}.</Note>
        ) : day === today ? (
          <>
            <div className="sitter-task-list">
              {shown.map((task, index) => {
                const saved = done.includes(task.what)
                const busy = saving === task.what
                const locked = saved || Boolean(saving)
                return (
                  <div
                    className={'sitter-task-row' + (saved ? ' is-done' : '')}
                    key={task.day + '-' + index + '-' + task.what}
                  >
                    <b>{task.what}</b>
                    <button
                      type="button"
                      className={'sitter-done' + (saved ? ' on' : '')}
                      aria-pressed={saved}
                      aria-label={
                        saved
                          ? task.what + ' done'
                          : busy
                            ? 'Saving ' + task.what
                            : 'Mark ' + task.what + ' done'
                      }
                      disabled={locked}
                      onClick={() => void markDone(task.what)}
                    >
                      {saved ? '✓ Done' : busy ? 'Saving…' : 'Done'}
                    </button>
                  </div>
                )
              })}
            </div>
            {tapError && (
              <p className="auth-error sitter-tick-error" role="alert">
                {tapError}
              </p>
            )}
            <p className="sitter-tick-hint">
              Tap Done when a task is finished. It shows in the owner’s Today log as “Sitter”.
            </p>
          </>
        ) : (
          <ul className="sitter-tasks">
            {shown.map((task, index) => (
              <li key={task.day + '-' + index + '-' + task.what}>{task.what}</li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="sitter-h">Plan updates</h2>
        {push === 'on' ? (
          <p className="sitter-note">
            Notifications are on for this phone. You will get a message when{' '}
            {sheet.owner || 'the owner'} adds or removes a care task.
          </p>
        ) : (
          <>
            <p className="sitter-note">
              Turn on notifications to hear when {sheet.owner || 'the owner'} adds or removes a
              care task. This page also checks for changes while it is open.
            </p>
            <div className="sitter-push-actions">
              <Button type="button" onClick={() => void turnOnPush()} disabled={pushBusy}>
                {pushBusy ? 'Turning on…' : 'Turn on notifications'}
              </Button>
            </div>
            {pushMsg && (
              <p className="auth-error sitter-tick-error" role="alert">
                {pushMsg}
              </p>
            )}
          </>
        )}
      </Card>

      {(sheet.food?.brand || sheet.food?.g) && (
        <Card>
          <h2 className="sitter-h">Food</h2>
          <p className="sitter-food">
            {sheet.food.brand && <b>{sheet.food.brand}</b>}
            {sheet.food.g && <span>{sheet.food.g} g a day</span>}
          </p>
        </Card>
      )}

      {(sheet.phone || vets.length > 0) && (
        <Card>
          <h2 className="sitter-h">Who to call</h2>
          {sheet.phone && (
            <div className="sitter-contact">
              <div>
                <b>{sheet.owner || 'Owner'}</b>
                <span>{sheet.phone}</span>
              </div>
              {digits(sheet.phone) && (
                <div className="sitter-contact-actions">
                  <a className="btn" href={telHref(sheet.phone)}>
                    Call
                  </a>
                </div>
              )}
            </div>
          )}
          {vets.map((vet, index) => (
            <div className="sitter-contact" key={vet.name + '-' + index}>
              <div>
                <b>{vet.name}</b>
                <span>Vet{vet.phone ? ' · ' + vet.phone : ''}</span>
              </div>
              {vet.phone && digits(vet.phone) && (
                <div className="sitter-contact-actions">
                  <a className="btn ghost" href={telHref(vet.phone)}>
                    Call
                  </a>
                  <a
                    className="btn ghost"
                    href={'https://wa.me/' + waNum(vet.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp
                  </a>
                </div>
              )}
            </div>
          ))}
        </Card>
      )}

      <p className="sitter-stop">This link stops on {shortDate(expiresAt)}.</p>
    </div>
  )
}
