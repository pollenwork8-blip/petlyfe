import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useToast } from '../../components/ui/Toast'
import { Icon } from '../../lib/icons'
import { enablePush, loadPush, needsInstall, pushSupported } from '../../lib/push'

/** Dismissing the card keeps it off Activity on this phone from then on. */
const OFF_KEY = 'petlyfe.push.promptOff'

const wasDismissed = (): boolean => {
  try {
    return localStorage.getItem(OFF_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * A small card on Activity that asks for phone reminders while push is off.
 * It sits here, not only in Account, so a new owner sees it after the first
 * care log. "Not now" hides it for good on this phone.
 */
export function PushPrompt() {
  const { notify } = useToast()
  const [ready, setReady] = useState(false)
  const [on, setOn] = useState(false)
  const [dismissed, setDismissed] = useState(wasDismissed)
  const [busy, setBusy] = useState(false)
  const supported = pushSupported()

  useEffect(() => {
    let live = true
    if (!supported) {
      setReady(true)
      return
    }
    void loadPush().then((state) => {
      if (!live) return
      setOn(state.on)
      setReady(true)
    })
    return () => {
      live = false
    }
  }, [supported])

  if (!ready || dismissed || on || !supported) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(OFF_KEY, '1')
    } catch {
      /* storage unavailable: the card stays hidden for this visit */
    }
  }

  const turnOn = async () => {
    if (busy) return
    setBusy(true)
    const result = await enablePush()
    setBusy(false)
    if (result === 'on') {
      setOn(true)
      notify('Reminders are on for this phone')
      return
    }
    if (result === 'blocked') {
      notify('Tap Turn on reminders again and choose Allow when your phone asks')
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
    notify('Could not turn on reminders. Check your connection and try again.')
  }

  // Three cases need words, not a button: blocked by the phone, iPhone not on
  // the Home Screen yet, or ready to ask.
  const blocked = Notification.permission === 'denied'
  const installFirst = needsInstall()
  const title = blocked
    ? 'Reminders are blocked on this phone'
    : installFirst
      ? 'Add PetLyfe to your Home Screen'
      : 'Turn on care reminders'
  const body = blocked
    ? 'Open the site settings in your phone browser and set Notifications to Allow.'
    : installFirst
      ? 'On iPhone, tap Share, then Add to Home Screen. Open PetLyfe from the new icon, then turn on reminders there.'
      : 'Get a message when a care date is due and when today’s tasks are still open.'

  return (
    <Card className="push-prompt">
      <div className="push-prompt-head">
        <span className="push-prompt-ic" aria-hidden="true">
          <Icon name="bell" size={16} />
        </span>
        <div className="push-prompt-copy">
          <div className="k">Phone reminders</div>
          <div className="push-prompt-title">{title}</div>
          <p>{body}</p>
        </div>
        <button
          type="button"
          className="push-prompt-x"
          aria-label="Dismiss reminder prompt"
          onClick={dismiss}
        >
          ×
        </button>
      </div>
      {!blocked && !installFirst && (
        <div className="push-prompt-actions">
          <Button type="button" disabled={busy} onClick={() => void turnOn()}>
            {busy ? 'Turning on…' : 'Turn on reminders'}
          </Button>
          <button type="button" className="link-btn" onClick={dismiss}>
            Not now
          </button>
        </div>
      )}
    </Card>
  )
}
