import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { Toggle } from '../../components/ui/Toggle'
import { usePlan } from '../../lib/plus'
import { loadReminderPrefs, saveReminderPrefs } from '../../lib/reminders'
import { usePet } from '../../store/PetStore'

/**
 * The switch for email reminders. It is kept apart from the on-device toggles
 * because it is the only one that leaves the browser, and it needs PetLyfe Plus.
 */
export function ReminderEmailCard({ onOpenPlus }: { onOpenPlus?: () => void }) {
  const { state, session } = usePet()
  const { notify } = useToast()
  const plan = usePlan()
  const [ready, setReady] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)

  const fallback = state.acct.email || session || ''
  const locked = plan.ready && !plan.active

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
          locked
            ? 'Part of PetLyfe Plus'
            : fallback
              ? '7 days before a due date, to ' + (email || fallback)
              : 'Add an email to your details first'
        }
        on={locked ? false : enabled}
        disabled={saving}
        onToggle={() => {
          if (locked) {
            onOpenPlus?.()
            return
          }
          if (!saving) void change(!enabled)
        }}
      />
      {locked ? (
        <>
          <Note>Email reminders are part of PetLyfe Plus. Your phone reminders still work.</Note>
          {onOpenPlus && (
            <div style={{ marginTop: 8 }}>
              <Button type="button" variant="ghost" onClick={onOpenPlus}>
                See PetLyfe Plus
              </Button>
            </div>
          )}
        </>
      ) : (
        <Note>
          The email lists every date that is due in the next week. It goes out once a day, and only
          when something is due. Turn it off here at any time.
        </Note>
      )}
    </Card>
  )
}
