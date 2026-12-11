/**
 * A short buzz under the finger when a control is tapped.
 *
 * Android Chrome and most browsers run the Vibration API. iPhone Safari does
 * not have it, so the call does nothing there and the app carries on.
 */
let enabled = true

/** The switch in Account settings. Off means taps stay silent. */
export function setHapticsEnabled(on: boolean): void {
  enabled = on
}

export function haptic(ms = 8): void {
  if (!enabled) return
  try {
    if (typeof navigator.vibrate !== 'function') return
    navigator.vibrate(ms)
  } catch {
    /* a phone that blocks vibration must not block the action */
  }
}

/**
 * One listener for the whole app: a tap on any button, link or control buzzes
 * once, so every screen feels the same without a call at each site. A label
 * and the field it wraps both send a click, so the second one is skipped.
 */
export function startHaptics(): () => void {
  let last = 0
  const onClick = (event: Event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const control = target.closest(
      'button, a[href], [role="button"], input[type="checkbox"], input[type="radio"], select',
    )
    if (!control) return
    const now = Date.now()
    if (now - last < 120) return
    last = now
    haptic()
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}
