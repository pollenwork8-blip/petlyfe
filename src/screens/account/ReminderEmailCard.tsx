import { useEffect, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { Toggle } from '../../components/ui/Toggle'
import { loadReminderPrefs, saveReminderPrefs } from '../../lib/reminders'
import { usePet } from '../../store/PetStore'

/**
 * The switch for email reminders. It is kept apart from the on-device toggles
 * because it is the only one that leaves the browser.
 */
export function ReminderEmailCard() {
  const { state, session } = usePet()
  const { notify } = useToast()
  const [ready, setReady] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)

  const fallback = state.acct.email || session || ''

  useEffect(() => {
    let live = true
    void loadReminderPrefs().then((prefs) => {
      if (!live) return
      if (prefs) {
        setEnabled(prefs.enabled)
        setEmail(prefs.email || '')
      }
      setReady(true)
    })
    return () => {
      live = false
    }
  }, [])

  const change = async (on: boolean) => {
    if (!session) {
      notify('Sign in to get reminders by email')
      return
    }
    setSaving(true)
    const next = { email: email || fallback, enabled: on }
    const ok = await saveReminderPrefs(next)
    setSaving(false)
    if (!ok) {
      notify('Could not save that. Check your connection and try again.')
      return
    }
    setEnabled(on)
    setEmail(next.email)
    notify(on ? 'We will email you before a date is due' : 'Email reminders are off')
  }

  if (!ready) return null

  return (
    <Card style={{ paddingTop: 4 }}>
      <Toggle
        label="Reminders by email"
        description={
          fallback
            ? '7 days before a due date, to ' + (email || fallback)
            : 'Add an email to your details first'
        }
        on={enabled}
        onToggle={() => {
          if (!saving) void change(!enabled)
        }}
      />
      <Note>
        The email lists every date that is due in the next week. It goes out once a day, and only
        when something is due. Turn it off here at any time.
      </Note>
    </Card>
  )
}
