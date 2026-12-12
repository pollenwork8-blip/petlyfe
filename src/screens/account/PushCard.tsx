import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { Toggle } from '../../components/ui/Toggle'
import {
  disablePush,
  enablePush,
  loadPush,
  needsInstall,
  pushSupported,
  sendTestPush,
} from '../../lib/push'
import { usePet } from '../../store/PetStore'

/**
 * The switch for push on this phone. It sits with the email switch, because it
 * is the other setting that leaves the browser: a daily job sends the message,
 * so it arrives with the app closed.
 */
export function PushCard() {
  const { session } = usePet()
  const { notify } = useToast()
  const [ready, setReady] = useState(false)
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const supported = pushSupported()

  useEffect(() => {
    let live = true
    void loadPush().then((state) => {
      if (!live) return
      setOn(state.on)
      setReady(true)
    })
    return () => {
      live = false
    }
  }, [])

  const change = async () => {
    if (busy) return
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
      return
    }
    if (result === 'off') {
      setOn(false)
      notify('Push is off for this phone')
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
  // daily job.
  const sendTest = async () => {
    if (testing) return
    setTesting(true)
    const result = await sendTestPush()
    setTesting(false)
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
        description="Care dates and the tap buttons still open today"
        on={on}
        onToggle={() => {
          void change()
        }}
      />
      <Note>
        Allow notifications when your phone asks. A message arrives when a date is due in the next
        week, and in the evening when tap buttons are still open.
      </Note>
      {on && (
        <Button
          variant="ghost"
          style={{ marginTop: 10 }}
          disabled={testing}
          onClick={() => {
            void sendTest()
          }}
        >
          {testing ? 'Sending…' : 'Send a test message'}
        </Button>
      )}
    </Card>
  )
}
