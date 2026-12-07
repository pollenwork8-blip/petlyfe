import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { Logo } from '../components/ui/Logo'
import { useToast } from '../components/ui/Toast'
import { cloudSetPassword, hashPassword, newSalt } from '../lib/auth'
import { usePet } from '../store/PetStore'

/**
 * Shown once, when the page was opened from a password reset link. The link has
 * already signed the account in at Supabase, so the new password is set on the
 * account itself and then the app opens on it.
 */
export function ResetPasswordScreen({ onDone }: { onDone: () => void }) {
  const { openCloud } = usePet()
  const { notify } = useToast()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    setError(null)

    if (password.length < 8) {
      setError('Use at least 8 characters for the password.')
      return
    }
    if (confirm !== password) {
      setError('The passwords do not match.')
      return
    }

    setBusy(true)
    const cloud = await cloudSetPassword(password)
    if (!cloud.ok) {
      setBusy(false)
      setError(
        cloud.offline
          ? 'No connection. Open the link again when you are back online.'
          : cloud.message,
      )
      return
    }

    // Keep the offline copy in step with the password just chosen.
    const salt = newSalt()
    const hash = await hashPassword(password, salt)
    const opened = await openCloud({ salt, hash })
    setBusy(false)
    if (!opened) {
      notify('Password changed — sign in with your new password')
      onDone()
      return
    }
    notify('Password changed')
    onDone()
  }

  return (
    <div className="auth">
      <div className="auth-panel">
        <a className="auth-logo" href="/home.html" aria-label="PetLyfe homepage">
          <Logo height={30} />
        </a>

        <div className="auth-head">
          <h1>Set a new password</h1>
          <p>Choose the password you will use on every device.</p>
        </div>

        <form onSubmit={submit} noValidate>
          <Field label="New password">
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              autoFocus
            />
          </Field>
          <Field label="Confirm new password">
            <Input name="confirm" type="password" autoComplete="new-password" />
          </Field>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <Button className="auth-submit" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save password'}
          </Button>
        </form>
      </div>

      <p className="auth-fine">
        Records are saved to your PetLyfe account and stay readable offline on this device.
      </p>
    </div>
  )
}
