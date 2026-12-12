import { useEffect, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { Toggle } from '../../components/ui/Toggle'
import { disablePush, enablePush, loadPush, pushSupported } from '../../lib/push'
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
      notify('Allow notifications in your browser, then try again')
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

  if (!ready) return null

  if (!supported) {
    return (
      <Card>
        <Note>This browser cannot get push messages. Open the app in Chrome or Safari on your phone.</Note>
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
    </Card>
  )
}
