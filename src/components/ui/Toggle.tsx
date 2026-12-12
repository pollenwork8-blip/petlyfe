type ToggleProps = {
  label: string
  description: string
  on: boolean
  onToggle: () => void
  disabled?: boolean
}

/**
 * A switch with its label. The whole row is the button, so the thumb is a large
 * target on a phone, not just the small switch at the end.
 */
export function Toggle({ label, description, on, onToggle, disabled }: ToggleProps) {
  return (
    <button
      type="button"
      className="tog"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onToggle}
    >
      <span className="tog-text">
        <span className="tog-label">{label}</span>
        <span className="tog-desc">{description}</span>
      </span>
      <span className={on ? 'sw on' : 'sw'} aria-hidden="true" />
    </button>
  )
}
