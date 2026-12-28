import { PlaceMedia } from '../../components/ui/PlaceThumb'
import { Stars } from '../../components/ui/Stars'
import { Icon } from '../../lib/icons'
import { formatDistance, type DogPlace } from '../../lib/petPlaces'
import { ratingSummary, type VoteTally } from '../../lib/placeReviews'
import type { PlaceReview } from '../../types'

type PlaceCardProps = {
  place: DogPlace & { km: number }
  reviews?: PlaceReview[]
  tally?: VoteTally
  open?: boolean
  ariaLabel?: string
  ariaExpanded?: boolean
  onSelect: () => void
  cardRef?: (node: HTMLButtonElement | null) => void
}

/** One place tile, shared by the Places list and the short-feed preview. */
export function PlaceCard({
  place,
  reviews = [],
  tally,
  open = false,
  ariaLabel,
  ariaExpanded,
  onSelect,
  cardRef,
}: PlaceCardProps) {
  const { avg, count } = ratingSummary(reviews)

  return (
    <button
      type="button"
      ref={cardRef}
      className={open ? 'place-card on' : 'place-card'}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      onClick={onSelect}
    >
      <span className="place-card-top">
        <PlaceMedia src={place.photo} alt={place.name} />
        {place.pick && (
          <span className="place-pick-chip">
            <Icon name="check" size={9} />
            PetLyfe pick
          </span>
        )}
        <span className="place-dist" title={'From home: ' + formatDistance(place.km)}>
          <Icon name="pin" size={9} />
          {formatDistance(place.km)}
        </span>
      </span>
      <span className="place-name">{place.name}</span>
      <span className="place-sub">
        <Icon name={place.kind === 'park' ? 'paw' : 'utensils'} size={10} />
        {place.town} · {place.fee.label}
      </span>
      <span className="place-rating">
        <Stars value={avg} size={10} />
        <b>{count ? avg.toFixed(1) : 'New'}</b>
        {count > 0 && (
          <span>
            ({count} {count === 1 ? 'review' : 'reviews'})
          </span>
        )}
        {tally && tally.up + tally.down > 0 && (
          <span className="place-rating-votes">
            <Icon name="thumbUp" size={9} />
            {tally.up}
            <Icon name="thumbDown" size={9} />
            {tally.down}
          </span>
        )}
      </span>
    </button>
  )
}
