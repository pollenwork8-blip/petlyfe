import { Icon } from '../../lib/icons'

type PlaceMediaProps = { className?: string; src?: string; alt?: string }

/**
 * The place image slot. With a photo it shows that venue; without one it shows
 * the branded placeholder, never a stock picture of a dog that is not there.
 */
export function PlaceMedia({ className, src, alt }: PlaceMediaProps) {
  return (
    <span className={className ? 'place-media ' + className : 'place-media'}>
      {src ? (
        <img src={src} alt={alt ?? ''} loading="lazy" decoding="async" />
      ) : (
        <span className="place-blank" aria-hidden="true">
          <Icon name="paw" size={22} />
          <span className="place-blank-note">Photo coming soon</span>
        </span>
      )}
    </span>
  )
}
