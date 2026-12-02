import { Icon } from '../../lib/icons'

type StarsProps = {
  value: number
  size?: number
  /** When given, the stars become a 1–5 rating picker. */
  onChange?: (value: number) => void
}

const STARS = [1, 2, 3, 4, 5]

export function Stars({ value, size = 12, onChange }: StarsProps) {
  if (onChange) {
    return (
      <span className="stars stars-pick" role="group" aria-label="Your rating">
        {STARS.map((star) => (
          <button
            key={star}
            type="button"
            className={star <= value ? 'on' : undefined}
            aria-label={star + (star === 1 ? ' star' : ' stars')}
            aria-pressed={star === value}
            onClick={() => onChange(star)}
          >
            <Icon name="star" size={size} />
          </button>
        ))}
      </span>
    )
  }

  return (
    <span
      className="stars"
      role="img"
      aria-label={value ? value.toFixed(1) + ' out of 5 stars' : 'No rating yet'}
    >
      {STARS.map((star) => (
        <span key={star} className={star <= Math.round(value) ? 'on' : undefined}>
          <Icon name="star" size={size} />
        </span>
      ))}
    </span>
  )
}
