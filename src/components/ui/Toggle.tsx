type ToggleProps = {
  label: string
  description: string
  on: boolean
  onToggle: () => void
}

export function Toggle({ label, description, on, onToggle }: ToggleProps) {
  return (
    <div className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
      <div>
        <b style={{ fontSize: 15 }}>{label}</b>
        <br />
        <small style={{ color: 'var(--mute)' }}>{description}</small>
      </div>
      <button
        type="button"
        className={on ? 'sw on' : 'sw'}
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
      />
    </div>
  )
}
