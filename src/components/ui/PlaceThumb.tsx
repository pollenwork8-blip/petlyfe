import { Icon } from '../../lib/icons'

type PlaceMediaProps = { className?: string }

/**
 * The place image slot. No venue photos have been shot yet, so every card and
 * panel shows the same branded placeholder rather than a stock picture of a dog
 * that is not at that place. Drop a real photo in here when there is one.
 */
export function PlaceMedia({ className }: PlaceMediaProps) {
  return (
    <span className={className ? 'place-media ' + className : 'place-media'}>
      <span className="place-blank" aria-hidden="true">
        <Icon name="paw" size={22} />
        <span className="place-blank-note">Photo coming soon</span>
      </span>
    </span>
  )
}
