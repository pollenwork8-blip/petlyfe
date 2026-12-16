import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { PlaceMedia } from '../../components/ui/PlaceThumb'
import { PhotoSlider } from '../../components/ui/PhotoSlider'
import { PlaceReviews, PlaceVotes } from '../../components/ui/PlaceReviews'
import { Stars } from '../../components/ui/Stars'
import { PLACE_PHOTOS } from '../../lib/photos'
import {
  KIND_OPTIONS,
  PLACES_BY_DISTANCE,
  RADIUS_OPTIONS,
  formatDistance,
  type PlaceKind,
} from '../../lib/petPlaces'
import { loadPlaceBoard, ratingSummary, usePlaceBoard } from '../../lib/placeReviews'
import { Icon } from '../../lib/icons'
import { usePet } from '../../store/PetStore'

/**
 * Pet friendly places live in Friends. Search, filter and open a place for
 * its details, map link and community reviews.
 */
export function Places() {
  const { state, session } = usePet()
  const board = usePlaceBoard()
  const [reviewing, setReviewing] = useState<string | null>(null)
  const [radius, setRadius] = useState(0)
  const [kind, setKind] = useState<'all' | PlaceKind>('all')
  const [query, setQuery] = useState('')
  const panelRef = useRef<HTMLDivElement | null>(null)
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const railRef = useRef<HTMLDivElement | null>(null)
  const [railPrev, setRailPrev] = useState(false)
  const [railNext, setRailNext] = useState(false)
  const author = state.acct.owner.trim() || session?.split('@')[0] || 'You'

  // Reviews and votes live in the database, so they load once for the whole slide.
  useEffect(() => {
    void loadPlaceBoard()
  }, [])

  const needle = query.trim().toLowerCase()
  const places = PLACES_BY_DISTANCE.filter((place) => {
    if (kind !== 'all' && place.kind !== kind) return false
    if (radius && place.km > radius) return false
    if (!needle) return true
    return (place.name + ' ' + place.town + ' ' + place.summary).toLowerCase().includes(needle)
  })
  // Derived from the filtered slide, so a place hidden by the distance filter never shows a panel.
  const selected = places.find((place) => place.id === reviewing)
  const filtered = kind !== 'all' || radius !== 0 || needle !== ''
  const resetFilters = () => {
    setKind('all')
    setRadius(0)
    setQuery('')
  }

  // The places row is wider than the screen, so the arrows show where its ends are.
  const syncRail = () => {
    const el = railRef.current
    if (!el) return
    setRailPrev(el.scrollLeft > 4)
    setRailNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }

  useEffect(() => {
    syncRail()
    const el = railRef.current
    if (!el) return
    const observer = new ResizeObserver(syncRail)
    observer.observe(el)
    return () => observer.disconnect()
  }, [places.length])

  const stepRail = (direction: number) => {
    const el = railRef.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('.place-card')
    el.scrollBy({ left: direction * ((card?.offsetWidth ?? 186) + 8), behavior: 'smooth' })
  }

  // Opening a place brings its card and the detail panel into view, so a tap
  // never leaves the detail off screen.
  useEffect(() => {
    if (!reviewing) return
    cardRefs.current[reviewing]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    })
    const id = window.setTimeout(() => {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 180)
    return () => window.clearTimeout(id)
  }, [reviewing])

  return (
    <>
      <div className="activity-head">
        <SectionTitle>Pet friendly places</SectionTitle>
        <span aria-live="polite">
          <Tag>
            {places.length} {places.length === 1 ? 'place' : 'places'}
          </Tag>
        </span>
      </div>
      <Card>
        <div className="place-search">
          <Icon name="search" size={13} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a place or town"
            aria-label="Search pet friendly places by name or town"
          />
          {query !== '' && (
            <button
              type="button"
              className="place-search-clear"
              aria-label="Clear the search"
              onClick={() => setQuery('')}
            >
              ✕
            </button>
          )}
        </div>
        <div className="place-from">
          <Icon name="pin" size={12} />
          <span>Nearest first</span>
          <div className="places-nav">
            {filtered && (
              <button type="button" className="place-reset" onClick={resetFilters}>
                Clear filters
              </button>
            )}
            {places.length > 1 && (
              <>
                <button
                  type="button"
                  className="places-arrow"
                  aria-label="Show previous places"
                  disabled={!railPrev}
                  onClick={() => stepRail(-1)}
                >
                  <Icon name="arrowLeft" size={12} />
                </button>
                <button
                  type="button"
                  className="places-arrow"
                  aria-label="Show more places"
                  disabled={!railNext}
                  onClick={() => stepRail(1)}
                >
                  <Icon name="arrowRight" size={12} />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="place-filters" role="group" aria-label="Filter places by type">
          <span className="place-filter-label">Type</span>
          {KIND_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={kind === option.value ? 'place-chip on' : 'place-chip'}
              aria-pressed={kind === option.value}
              onClick={() => setKind(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="place-filters" role="group" aria-label="Filter places by distance from home">
          <span className="place-filter-label">Distance</span>
          {RADIUS_OPTIONS.map((option) => (
            <button
              key={option.km}
              type="button"
              className={radius === option.km ? 'place-chip on' : 'place-chip'}
              aria-pressed={radius === option.km}
              onClick={() => setRadius(option.km)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="places-slide" ref={railRef} onScroll={syncRail}>
          {places.map((place) => {
            const { avg, count } = ratingSummary(board.reviews[place.id] ?? [])
            const tally = board.votes[place.id]
            const open = reviewing === place.id
            return (
              <button
                key={place.id}
                type="button"
                ref={(node) => {
                  cardRefs.current[place.id] = node
                }}
                className={open ? 'place-card on' : 'place-card'}
                aria-expanded={open}
                onClick={() => setReviewing(open ? null : place.id)}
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
                    {formatDistance(place.km)}
                  </span>
                </span>
                <span className="place-name">{place.name}</span>
                <span className="place-sub">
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
          })}
        </div>
        {places.length === 0 && (
          <div className="place-empty">
            <Note>
              {needle
                ? 'No place matches “' + query.trim() + '”.'
                : 'Nothing matches that filter yet.'}
            </Note>
            <Button variant="ghost" type="button" onClick={resetFilters}>
              Show all places
            </Button>
          </div>
        )}
        {selected && (
          <div className="place-panel" ref={panelRef}>
            <PhotoSlider
              photos={[
                ...(selected.photo ? [{ src: selected.photo, alt: selected.name }] : []),
                ...(PLACE_PHOTOS[selected.id] ?? []).map((src, index) => ({
                  src,
                  alt: selected.name + ' photo ' + (index + 2),
                })),
              ]}
            />
            {selected.credit && (
              <a
                className="place-credit"
                href={selected.credit.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                Main photo: {selected.credit.label.replace(/^Photo:\s*/, '')}
              </a>
            )}
            <div className="place-panel-head">
              <div className="place-meta">
                <span className="place-name">{selected.name}</span>
                <span className="place-sub">
                  {selected.town}, {selected.province} ·{' '}
                  {selected.kind === 'park' ? 'Park' : 'Restaurant'} ·{' '}
                  {formatDistance(selected.km)} from home
                </span>
              </div>
              <div className="place-tools">
                <a
                  className="place-map-link"
                  href={selected.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={'Open ' + selected.name + ' in Maps'}
                >
                  <Icon name="pin" size={12} />
                  Maps
                </a>
                <button
                  type="button"
                  className="place-close"
                  aria-label={'Close ' + selected.name}
                  onClick={() => setReviewing(null)}
                >
                  ✕
                </button>
              </div>
            </div>
            <p className="place-sum">{selected.summary}</p>
            <div className="place-facts">
              <span className="place-fact">
                <Icon name="wallet" size={12} />
                <span>
                  {selected.fee.label}
                  {selected.fee.note && <small>{selected.fee.note}</small>}
                </span>
              </span>
              {selected.bestTime && (
                <span className="place-fact">
                  <Icon name="clock" size={12} />
                  <span>
                    Best time
                    <small>{selected.bestTime}</small>
                  </span>
                </span>
              )}
            </div>
            {selected.pick && (
              <div className="place-pick">
                <span className="place-pick-badge">
                  <Icon name="check" size={10} />
                  PetLyfe pick — we’ve been here
                </span>
                <p>{selected.pick}</p>
              </div>
            )}
            <PlaceVotes placeId={selected.id} placeName={selected.name} />
            <PlaceReviews
              placeId={selected.id}
              placeName={selected.name}
              author={author}
            />
          </div>
        )}
      </Card>
    </>
  )
}
