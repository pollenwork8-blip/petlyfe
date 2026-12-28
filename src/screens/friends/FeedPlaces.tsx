import { useEffect } from 'react'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Icon } from '../../lib/icons'
import { PLACES_BY_DISTANCE } from '../../lib/petPlaces'
import { loadPlaceBoard, usePlaceBoard } from '../../lib/placeReviews'
import { PlaceCard } from './PlaceCard'

const PREVIEW_COUNT = 3

/** A short row of nearby places, so a quiet feed still has something to explore. */
export function FeedPlaces({
  onOpenPlaces,
}: {
  onOpenPlaces: (placeId?: string) => void
}) {
  const board = usePlaceBoard()
  const places = PLACES_BY_DISTANCE.slice(0, PREVIEW_COUNT)

  useEffect(() => {
    void loadPlaceBoard()
  }, [])

  return (
    <>
      <div className="activity-head">
        <SectionTitle>Pet friendly places</SectionTitle>
        <button type="button" className="link-btn feed-places-all" onClick={() => onOpenPlaces()}>
          See all
          <Icon name="arrowRight" size={12} />
        </button>
      </div>
      <Card className="feed-places">
        <div className="places-slide">
          {places.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              reviews={board.reviews[place.id]}
              tally={board.votes[place.id]}
              ariaLabel={'Open ' + place.name + ' in Places'}
              onSelect={() => onOpenPlaces(place.id)}
            />
          ))}
        </div>
      </Card>
    </>
  )
}
