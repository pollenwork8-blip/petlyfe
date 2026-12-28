import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { Toggle } from '../../components/ui/Toggle'
import { usePlan } from '../../lib/plus'
import {
  disablePush,
  enablePush,
  loadPush,
  needsInstall,
  pushSupported,
  savedPhones,
  sendTestPush,
  type TestKind,
  type TestResult,
} from '../../lib/push'
import { usePet } from '../../store/PetStore'

/** The last test result stays on screen, so the owner can read it out later. */
const LAST_KEY = 'petlyfe.push.lastTest'

const readLast = (): string => {
  try {
    const raw = localStorage.getItem(LAST_KEY)
    if (!raw) return ''
    const saved = JSON.parse(raw) as { text?: string }
    return typeof saved?.text === 'string' ? saved.text : ''
  } catch {
    return ''
  }
}

const saveLast = (text: string): void => {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ text }))
  } catch {
    // A full or blocked store only costs the line, not the test.
  }
}

/** The name of each test, so the saved line says which one it was. */
const kindName: Record<TestKind, string> = {
  test: 'Last test at ',
  care: 'Last care date test at ',
  day: 'Last pet day test at ',
}

/** The cause of a test result, in words the owner can read to someone. */
const testWords = (result: TestResult): string => {
  if (result.state === 'sent') return 'sent. It should arrive in a moment.'
  if (result.state === 'none') return 'the server has no phone saved for this account.'
  if (result.state === 'signed-out') return 'you are not signed in.'
  if (result.state === 'refused') {
    return 'your phone service refused it. Error ' + (result.status || 'unknown') + '.'
  }
  if (result.status === 401) return 'your sign-in ran out. Sign out, then sign in again.'
  if (result.status) return 'the server said error ' + result.status + '.'
  return 'the app could not reach the server. Check your signal.'
}

/** Whether the server holds a phone for this account. */
const savedWords = (count: number | null, signedIn: boolean): string => {
  if (!signedIn) return 'Sign in to get push messages.'
  if (count === null) return 'Could not check the saved phone.'
  if (count === 0) return 'This phone is not saved for push. Turn the switch off, then on again.'
  if (count === 1) return 'This phone is saved for push.'
  return count + ' phones are saved for push.'
}

/**
 * The switch for push on this phone. It sits with the email switch, because it
 * is the other setting that leaves the browser: a daily job sends the message,
 * so it arrives with the app closed.
 */
export function PushCard({ onOpenCare }: { onOpenCare?: () => void }) {
  const { session } = usePet()
  const { notify } = useToast()
  const plan = usePlan()
  const locked = plan.ready && !plan.active
  const [ready, setReady] = useState(false)
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState<'' | TestKind>('')
  const [saved, setSaved] = useState<number | null>(null)
  const [last, setLast] = useState(readLast)
  const supported = pushSupported()

  const refreshSaved = async () => {
    const count = await savedPhones()
    setSaved(count)
  }

  useEffect(() => {
    let live = true
    void loadPush().then((state) => {
      if (!live) return
      setOn(state.on)
      setReady(true)
    })
    if (session) void refreshSaved()
    return () => {
      live = false
    }
  }, [session])

  const change = async () => {
    if (busy) return
    if (locked) {
      onOpenCare?.()
      return
    }
    if (!session) {
      notify('Sign in to get push messages')
      return
    }
    setBusy(true)
    const result = on ? await disablePush() : await enablePush()
    setBusy(false)
    if (result === 'on') {
      setOn(true)
      notify('Push is on for this phone')
      void refreshSaved()
      return
    }
    if (result === 'off') {
      setOn(false)
      notify('Push is off for this phone')
      void refreshSaved()
      return
    }
    if (result === 'blocked') {
      notify('Tap the switch again and choose Allow when your phone asks')
      return
    }
    if (result === 'denied') {
      notify('This site is blocked on your phone. Open the site settings and set Notifications to Allow.')
      return
    }
    if (result === 'needs-install') {
      notify('Add PetLyfe to your Home Screen first')
      return
    }
    if (result === 'unsupported') {
      notify('This browser cannot get push messages')
      return
    }
    if (result === 'signed-out') {
      notify('Sign in to get push messages')
      return
    }
    notify('Could not turn on push. Check your connection and try again.')
  }

  // Send one message now, so the owner sees push work without waiting for a
  // daily job. A care test uses the words of the daily message. The line stays
  // on screen after the tap, so the wording can be read at any time.
  const sendTest = async (kind: TestKind) => {
    if (testing) return
    setTesting(kind)
    const result = await sendTestPush(kind)
    setTesting('')
    const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const said = result.body ? ' The message said: "' + result.body + '".' : ''
    const note = result.sample
      ? kind === 'day'
        ? ' Today is not a pet day, so the next one is used.'
        : ' No date is due this week, so the date is a sample.'
      : ''
    const line = kindName[kind] + at + ': ' + testWords(result) + said + note
    setLast(line)
    saveLast(line)
    if (result.state === 'sent' || result.state === 'none' || result.state === 'refused') {
      void refreshSaved()
    }
    if (result.state === 'sent') {
      notify('Test message sent. It should arrive in a moment.')
      return
    }
    if (result.state === 'none') {
      notify('This phone is not saved for push. Turn the switch off, then on again.')
      return
    }
    if (result.state === 'signed-out') {
      notify('Sign in to get push messages')
      return
    }
    if (result.state === 'refused') {
      notify('Your phone refused the message. Error ' + (result.status || 'unknown') + '.')
      return
    }
    if (result.status === 401) {
      notify('Your sign-in ran out. Sign out, then sign in again.')
      return
    }
    if (result.status) {
      notify('Could not send the test message. Error ' + result.status + '.')
      return
    }
    notify('Could not reach the app. Check your signal and try again.')
  }

  if (!ready) return null

  if (!supported) {
    return (
      <Card>
        <Note>This browser cannot get push messages. Open the app in Chrome or Safari on your phone.</Note>
      </Card>
    )
  }

  // iPhone sends push messages only to an app on the Home Screen.
  if (needsInstall()) {
    return (
      <Card style={{ paddingTop: 4 }}>
        <Note>
          On iPhone, add PetLyfe to your Home Screen first. Tap Share, then Add to Home Screen.
          Open PetLyfe from the new icon and turn this switch on there.
        </Note>
      </Card>
    )
  }

  return (
    <Card style={{ paddingTop: 4 }}>
      <Toggle
        label="Push on this phone"
        description={
          locked
            ? 'Part of PetLyfe Care'
            : 'Care dates, pet days, the tap buttons still open today, and Friends updates'
        }
        on={locked ? false : on}
        disabled={busy}
        onToggle={() => {
          void change()
        }}
      />
      {locked ? (
        <>
          <Note>Push messages are part of PetLyfe Care. Your phone reminders stay free.</Note>
          {onOpenCare && (
            <div style={{ marginTop: 8 }}>
              <Button type="button" variant="ghost" onClick={onOpenCare}>
                See PetLyfe Care
              </Button>
            </div>
          )}
        </>
      ) : (
        <Note>
          Allow notifications when your phone asks. A message arrives when a date is due in the next
          week, on a popular pet day, in the evening when tap buttons are still open, and when
          someone posts in your estate group, comments on your post, or likes your post. Friends
          updates have their own switch in the bell at the top of the app.
        </Note>
      )}
      {on && !locked && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          <Button
            variant="ghost"
            disabled={Boolean(testing)}
            onClick={() => {
              void sendTest('test')
            }}
          >
            {testing === 'test' ? 'Sending…' : 'Send a test message'}
          </Button>
          <Button
            variant="ghost"
            disabled={Boolean(testing)}
            onClick={() => {
              void sendTest('care')
            }}
          >
            {testing === 'care' ? 'Sending…' : 'Send a care date test'}
          </Button>
          <Button
            variant="ghost"
            disabled={Boolean(testing)}
            onClick={() => {
              void sendTest('day')
            }}
          >
            {testing === 'day' ? 'Sending…' : 'Send a pet day test'}
          </Button>
        </div>
      )}
      {on && !locked && (
        <div style={{ marginTop: 8 }}>
          <Note>{savedWords(saved, Boolean(session))}</Note>
          {last ? <Note>{last}</Note> : null}
        </div>
      )}
    </Card>
  )
}
