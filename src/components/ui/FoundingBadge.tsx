import { Icon } from '../../lib/icons'

type FoundingBadgeProps = {
  /** Short on feeds; "Founding member" where there is room, such as Account. */
  label?: string
  className?: string
}

/**
 * The gold Founding member badge shown after a name on posts and comments.
 * It carries text, not only colour, so it reads on every theme.
 */
export function FoundingBadge({ label = 'Founding', className }: FoundingBadgeProps) {
  return (
    <span
      className={className ? 'founding-badge ' + className : 'founding-badge'}
      title="PetLyfe Founding member"
    >
      <Icon name="star" size={9} />
      {label}
    </span>
  )
}
