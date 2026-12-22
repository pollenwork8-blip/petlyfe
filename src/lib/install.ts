import { DOWNLOADED_KEY } from './storage'

/**
 * The install side of the app.
 *
 * Sign up and log in happen in the installed app only, so every screen asks
 * this file one question first: is PetLyfe running as the installed app? A
 * browser tab gets the install steps instead of the forms.
 */

export type Platform = 'ios' | 'android' | 'desktop'
export type Browser = 'firefox' | 'safari' | 'chromium' | 'other'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Chromium fires this once per page, and only after a listener exists. The
// event is kept here so the install button on the gate can use it later.
let promptEvent: InstallPromptEvent | null = null

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as InstallPromptEvent
  })
}

export function platform(): Platform {
  const ua = navigator.userAgent
  const ios =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

export function browser(): Browser {
  const ua = navigator.userAgent
  if (/Firefox|FxiOS/i.test(ua)) return 'firefox'
  if (/Chrome|Chromium|Edg|OPR|CriOS/i.test(ua)) return 'chromium'
  if (/Safari/i.test(ua)) return 'safari'
  return 'other'
}

/** True when this page is the app opened from the home screen or desktop. */
export function isInstalled(): boolean {
  const modes = ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']
  if (modes.some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches)) return true
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** True once the browser has offered its install prompt on this page. */
export function canPrompt(): boolean {
  return promptEvent !== null
}

/** Opens the browser's install prompt. False means it was dismissed or absent. */
export async function promptInstall(): Promise<boolean> {
  const event = promptEvent
  if (!event) return false
  promptEvent = null
  await event.prompt()
  const choice = await event.userChoice
  return choice?.outcome === 'accepted'
}

/**
 * Counts one finished install on this device. The admin console reads the
 * count, so a report goes out once: the done flag is saved only after the
 * server confirms the row. A failed report (offline or a server fault) is sent
 * again on the next launch. The homepage script uses the same flag and value.
 */
const DOWNLOADED_SENT = 'sent'
let sending = false

export function reportDownload(): void {
  try {
    if (localStorage.getItem(DOWNLOADED_KEY) === DOWNLOADED_SENT) return
  } catch {
    /* storage blocked: report each visit rather than lose the install */
  }
  if (sending) return
  sending = true
  try {
    void fetch('/api/downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: platform() }),
      keepalive: true,
    })
      .then((response) => {
        if (!response.ok) return
        try {
          localStorage.setItem(DOWNLOADED_KEY, DOWNLOADED_SENT)
        } catch {
          /* storage blocked: the next launch reports again */
        }
      })
      .catch(() => undefined)
      .finally(() => {
        sending = false
      })
  } catch {
    sending = false
    /* the app still works without a count */
  }
}

// A launch of the installed app is also proof of a finished install, which
// covers a browser that never fired the install event.
export function reportInstalledDownload(): void {
  if (isInstalled()) reportDownload()
}

if (typeof window !== 'undefined') window.addEventListener('appinstalled', reportDownload)
