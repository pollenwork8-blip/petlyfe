import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { Logo } from '../components/ui/Logo'
import { useToast } from '../components/ui/Toast'
import {
  cloudResetPassword,
  cloudSignIn,
  cloudSignUp,
  hashPassword,
  isEmail,
  newSalt,
  linkError,
  normaliseEmail,
} from '../lib/auth'
import { formText } from '../lib/file'
import { today } from '../lib/format'
import { usePet } from '../store/PetStore'

type Mode = 'login' | 'signup' | 'reset'

// A link can still name the step, so an old install link opens on the form the
// person asked for instead of guessing from the saved accounts.
function initialMode(hasAccounts: boolean): Mode {
  const requested = new URLSearchParams(window.location.search).get('mode')
  if (requested === 'signup' || requested === 'login') return requested
  return hasAccounts ? 'login' : 'signup'
}

// A local account keeps the password check working without a signal; the cloud
// account is what makes the same records open on another device.
async function localCredential(password: string) {
  const salt = newSalt()
  return { salt, hash: await hashPassword(password, salt) }
}

export function AuthScreen() {
  const { state, createUser, signIn } = usePet()
  const { notify } = useToast()
  const [mode, setMode] = useState<Mode>(() => initialMode(state.users.length > 0))
  // An expired confirmation or reset link says so in the address bar.
  const [error, setError] = useState<string | null>(() => linkError())
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = normaliseEmail(formText(data, 'email'))
    const password = String(data.get('password') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    setError(null)
    setNotice(null)

    if (!isEmail(email)) {
      setError('Enter a valid email address.')
      return
    }

    const user = state.users.find((item) => item.email === email)

    if (mode === 'reset') {
      setBusy(true)
      const cloud = await cloudResetPassword(email)
      setBusy(false)
      if (cloud.ok) {
        setNotice(`If ${email} has an account, a reset link is on its way.`)
        return
      }
      if (cloud.offline) {
        setError('No connection. Sign in with your password, then reset it when you are back online.')
        return
      }
      setError(cloud.message)
      return
    }

    if (password.length < 8) {
      setError('Use at least 8 characters for the password.')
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

      setBusy(true)
      const cloud = await cloudSignUp(email, password, name)
      if (cloud.ok && cloud.needsConfirmation) {
        setBusy(false)
        setMode('login')
        setNotice(
          `Almost there — open the link we sent to ${email}. It opens PetLyfe on your account.`,
        )
        return
      }
      if (!cloud.ok && !cloud.offline) {
        setBusy(false)
        setError(cloud.message)
        return
      }

      const credential = await localCredential(password)
      setBusy(false)
      createUser({ name, email, ...credential, created: today() })
      notify(cloud.ok ? 'Welcome to PetLyfe' : 'Account kept on this device until you are back online')
      return
    }

    setBusy(true)
    const cloud = await cloudSignIn(email, password)

    if (cloud.ok) {
      // The password just worked at the account, so this device's offline copy
      // is made or refreshed with it — including a password changed elsewhere.
      const credential = await localCredential(password)
      setBusy(false)
      if (user) {
        signIn(email, credential)
        notify('Signed in')
        return
      }
      // First visit to this device for an account that already lives in the
      // cloud: make the local entry, then load the saved record.
      createUser({ name: email.split('@')[0], email, ...credential, created: today() })
      notify('Signed in — loading your records')
      return
    }

    // Offline, or no project configured: fall back to this device's copy.
    if (cloud.offline) {
      if (!user) {
        setBusy(false)
        setError('No account for that email on this device. Sign in once while online to add it.')
        return
      }
      // An account first opened from a confirmation or reset link has no
      // offline password yet, which is not the same as a wrong one.
      if (!user.salt || !user.hash) {
        setBusy(false)
        setError(
          'This device has no saved password for that account yet. Sign in once while online, and offline sign-in starts working.',
        )
        return
      }
      const hash = await hashPassword(password, user.salt)
      setBusy(false)
      if (hash !== user.hash) {
        setError('That password does not match.')
        return
      }
      signIn(email)
      notify('Signed in — offline copy')
      return
    }

    setBusy(false)
    setError(cloud.message)
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  const heading =
    mode === 'reset'
      ? 'Reset password'
      : mode === 'signup'
        ? 'Create your account'
        : 'Welcome back'
  const subheading =
    mode === 'reset'
      ? 'We will email you a link to set a new password.'
      : mode === 'signup'
        ? 'Your pet’s records on every device.'
        : 'Sign in to your pet’s records.'
  const switchLabel =
    mode === 'signup' ? 'Sign in' : mode === 'reset' ? 'Back to sign in' : 'Create an account'

  return (
    <div className="auth">
      <div className="auth-panel">
        <span className="auth-logo">
          <Logo height={30} />
        </span>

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

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            {notice && (
              <p className="auth-notice" role="status">
                {notice}
              </p>
            )}

            <Button className="auth-submit" type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send reset link'}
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
                <Input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Type your password again"
                />
              </Field>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            {notice && (
              <p className="auth-notice" role="status">
                {notice}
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
        <p className="auth-legal">
          By creating an account or signing in, you agree to the{' '}
          <a href="/terms" target="_blank" rel="noopener">
            Terms of use
          </a>{' '}
          and the{' '}
          <a href="/privacy" target="_blank" rel="noopener">
            Privacy policy
          </a>
          .
        </p>
      </div>

    </div>
  )
}
