import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Logo } from '../components/ui/Logo'
import { browser, canPrompt, platform, promptInstall } from '../lib/install'

type Guide = 'ios' | 'android' | 'chrome' | 'safari' | 'firefox' | 'other'

const GUIDES: Record<Guide, { title: string; lede: string; steps: string[]; note?: string }> = {
  ios: {
    title: 'Install PetLyfe on your iPhone',
    lede: 'Sign up and log in happen in the app only. Add PetLyfe to your home screen first.',
    steps: [
      'Open petlyfe.co.za/app in Safari on this phone.',
      'Tap the Share button in the toolbar.',
      'Choose “Add to Home Screen”, then tap Add.',
      'Open PetLyfe from your home screen.',
    ],
    note: 'On an iPad, the Share button sits at the top of the screen.',
  },
  android: {
    title: 'Install PetLyfe on your Android phone',
    lede: 'Sign up and log in happen in the app only. Install PetLyfe from Chrome first.',
    steps: [
      'Open petlyfe.co.za/app in Chrome on this phone.',
      'Tap the ⋮ menu in the top-right corner.',
      'Choose “Install app”, or “Add to Home screen”.',
      'Open PetLyfe from your home screen.',
    ],
  },
  chrome: {
    title: 'Install PetLyfe on this computer',
    lede: 'Sign up and log in happen in the app only. Install PetLyfe on this computer first.',
    steps: [
      'Click the install icon in the address bar, or use the Install button above.',
      'Choose Install.',
      'Open PetLyfe from your desktop.',
    ],
    note: 'Edge calls the same button “Install this site as an app”.',
  },
  safari: {
    title: 'Add PetLyfe to your Dock',
    lede: 'Sign up and log in happen in the app only. Add PetLyfe to the Dock first.',
    steps: [
      'In Safari, open the File menu.',
      'Choose “Add to Dock”.',
      'Open PetLyfe from your Dock.',
    ],
  },
  firefox: {
    title: 'Open PetLyfe in Chrome, Edge or Safari',
    lede: 'Firefox cannot install PetLyfe on a computer. The app is the only place to sign up and log in.',
    steps: [
      'Copy petlyfe.co.za.',
      'Open it in Chrome, Edge or Safari on this computer.',
      'Install PetLyfe there, then open it from your desktop.',
    ],
  },
  other: {
    title: 'Install PetLyfe on this device',
    lede: 'Sign up and log in happen in the app only. Install PetLyfe first.',
    steps: [
      'Open petlyfe.co.za in Chrome, Edge or Safari.',
      'Install the app from the browser menu.',
      'Open PetLyfe from your home screen or desktop.',
    ],
  },
}

function guideFor(): Guide {
  const device = platform()
  if (device === 'ios') return 'ios'
  if (device === 'android') return 'android'
  const name = browser()
  if (name === 'firefox') return 'firefox'
  if (name === 'safari') return 'safari'
  if (name === 'chromium') return 'chrome'
  return 'other'
}

/**
 * Shown instead of the auth form whenever PetLyfe is running in a browser tab.
 * `notice` names a finished or failed email link, so the person knows why the
 * browser opened and what to do next.
 */
export function InstallScreen({ notice }: { notice?: string }) {
  const guide = GUIDES[guideFor()]
  const [promptReady, setPromptReady] = useState(() => canPrompt())
  const [installed, setInstalled] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onPrompt = () => setPromptReady(canPrompt())
    const onInstalled = () => setInstalled(true)
    addEventListener('beforeinstallprompt', onPrompt)
    addEventListener('appinstalled', onInstalled)
    return () => {
      removeEventListener('beforeinstallprompt', onPrompt)
      removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const startInstall = async () => {
    setBusy(true)
    const accepted = await promptInstall()
    setBusy(false)
    setPromptReady(canPrompt())
    if (accepted) setInstalled(true)
  }

  return (
    <div className="auth">
      <div className="auth-panel">
        <span className="auth-logo">
          <Logo height={30} />
        </span>

        <div className="auth-head">
          <h1>{guide.title}</h1>
          <p>{guide.lede}</p>
        </div>

        {notice && (
          <p className="auth-notice" role="status">
            {notice}
          </p>
        )}

        {promptReady && (
          <Button className="auth-submit" type="button" disabled={busy} onClick={() => void startInstall()}>
            {busy ? 'Opening…' : 'Install app'}
          </Button>
        )}

        <ol className="install-steps">
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>

        {guide.note && <p className="auth-fine">{guide.note}</p>}

        {installed && (
          <p className="auth-notice" role="status">
            PetLyfe is installed. Open it from your home screen or desktop to sign in.
          </p>
        )}

        <p className="install-already">Already installed? Open PetLyfe from your home screen or desktop.</p>
      </div>
    </div>
  )
}
