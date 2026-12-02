import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { Logo } from '../components/ui/Logo'
import { useToast } from '../components/ui/Toast'
import { hashPassword, isEmail, newSalt, normaliseEmail } from '../lib/auth'
import { formText } from '../lib/file'
import { today } from '../lib/format'
import { usePet } from '../store/PetStore'

type Mode = 'login' | 'signup' | 'reset'

// The homepage buttons link to /?mode=signup and /?mode=login, so the form opens
// on the step the visitor asked for instead of guessing from saved accounts.
function initialMode(hasAccounts: boolean): Mode {
  const requested = new URLSearchParams(window.location.search).get('mode')
  if (requested === 'signup' || requested === 'login') return requested
  return hasAccounts ? 'login' : 'signup'
}

export function AuthScreen() {
  const { state, createUser, signIn, setPassword } = usePet()
  const { notify } = useToast()
  const [mode, setMode] = useState<Mode>(() => initialMode(state.users.length > 0))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = normaliseEmail(formText(data, 'email'))
    const password = String(data.get('password') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    setError(null)

    if (!isEmail(email)) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError(
        mode === 'reset'
          ? 'Use at least 8 characters for the new password.'
          : 'Use at least 8 characters for the password.',
      )
      return
    }

    if (mode === 'signup') {
      const name = formText(data, 'name')
      if (name.length < 2) {
        setError('Enter your name.')
        return
      }
      if (confirm !== password) {
        setError('The passwords do not match.')
        return
      }
      if (state.users.some((user) => user.email === email)) {
        setError('That email already has an account here. Sign in instead.')
        return
      }

      setBusy(true)
      const salt = newSalt()
      const hash = await hashPassword(password, salt)
      createUser({ name, email, salt, hash, created: today() })
      setBusy(false)
      notify('Welcome to PetLyfe')
      return
    }

    const user = state.users.find((item) => item.email === email)
    if (!user) {
      setError('No account for that email on this device.')
      return
    }

    if (mode === 'reset') {
      if (confirm !== password) {
        setError('The new passwords do not match.')
        return
      }
      setBusy(true)
      const salt = newSalt()
      const hash = await hashPassword(password, salt)
      setPassword(email, salt, hash)
      setBusy(false)
      signIn(email)
      notify('Password updated — pet data kept')
      return
    }

    setBusy(true)
    const hash = await hashPassword(password, user.salt)
    setBusy(false)
    if (hash !== user.hash) {
      setError('That password does not match.')
      return
    }
    signIn(email)
    notify('Signed in')
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
  }

  const heading =
    mode === 'reset'
      ? 'Reset password'
      : mode === 'signup'
        ? 'Create your account'
        : 'Welcome back'
  const subheading =
    mode === 'reset'
      ? 'Choose a new password for this device.'
      : mode === 'signup'
        ? 'One account, one pet record — kept on this device.'
        : 'Sign in to your pet’s records.'
  const switchLabel =
    mode === 'signup' ? 'Sign in' : mode === 'reset' ? 'Back to sign in' : 'Create an account'

  return (
    <div className="auth">
      <div className="auth-panel">
        <a className="auth-logo" href="/home.html" aria-label="PetLyfe homepage">
          <Logo height={30} />
        </a>

        <div className="auth-head">
          <h1>{heading}</h1>
          <p>{subheading}</p>
        </div>

        {mode === 'reset' ? (
          <form onSubmit={submit} noValidate>
            <Field label="Email">
              <Input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                autoFocus
              />
            </Field>
            <Field label="New password">
              <Input
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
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
              {busy ? 'Saving…' : 'Set new password'}
            </Button>
          </form>
        ) : (
          <form onSubmit={submit} key={mode} noValidate>
            {mode === 'signup' && (
              <Field label="Your name">
                <Input name="name" autoComplete="name" placeholder="Sam Mokoena" />
              </Field>
            )}
            <Field label="Email">
              <Input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password">
              <Input
                name="password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder="At least 8 characters"
              />
            </Field>
            {mode === 'signup' && (
              <Field label="Confirm password">
                <Input name="confirm" type="password" autoComplete="new-password" />
              </Field>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <Button className="auth-submit" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
            </Button>
          </form>
        )}

        <div className="auth-links">
          {mode === 'login' && (
            <button className="auth-link" type="button" onClick={() => switchMode('reset')}>
              Forgot your password?
            </button>
          )}
          <span>
            {mode === 'signup' && 'Already have an account? '}
            {mode === 'login' && 'New to PetLyfe? '}
            <button
              className="auth-link"
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
            >
              {switchLabel}
            </button>
          </span>
        </div>
      </div>

      <p className="auth-fine">
        Local demo — accounts and pet records stay in this browser.
      </p>
    </div>
  )
}
