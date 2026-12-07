import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card, Grid, Stat } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Segmented } from '../components/ui/Segmented'
import { Note, Tag } from '../components/ui/Tag'
import { PetIcon } from '../components/ui/PetIcon'
import { petTypeOf } from '../lib/petTypes'
import { Icon } from '../lib/icons'
import { PlaceMedia } from '../components/ui/PlaceThumb'
import { PlaceReviews } from '../components/ui/PlaceReviews'
import { Stars } from '../components/ui/Stars'
import { ratingSummary, useCommunity } from '../lib/community'
import { hasPetProfile, petName } from '../lib/pet'
import { DEFAULT_COLOUR, colourFilter } from '../lib/shop'
import { TRACKER_PRODUCT, activationFor, isTrackerActive, trackerOrder } from '../lib/tracker'
import { useToast } from '../components/ui/Toast'
import { usePet } from '../store/PetStore'
import { HouseholdLog } from './activity/HouseholdLog'

const WAYPOINTS = [
  { x: 120, y: 150, n: 'Home' },
  { x: 235, y: 85, n: 'Maple Park' },
  { x: 285, y: 205, n: 'Café Corner' },
  { x: 170, y: 245, n: 'Elm Street' },
]

type DogPlace = {
  id: string
  name: string
  town: string
  province: string
  lat: number
  lon: number
  /** Google Maps link for the venue, resolved once from its Google place id. */
  href: string
  /** Featured photo for the card and place panel. Without one the map preview shows instead. */
  photo?: string
}

const DOG_FRIENDLY_PLACES: DogPlace[] = [
  { id: 'walkhaven-dog-park', name: 'Walkhaven Dog Park', town: 'Krugersdorp', province: 'Gauteng', lat: -25.9946734, lon: 27.8645477, href: 'https://maps.google.com/?cid=6742459018690802493', photo: '/places/walkhaven-dog-park.jpg' },
  { id: 'genius-dog-park', name: 'geniUS Dog Park', town: 'Randburg', province: 'Gauteng', lat: -26.1277207, lon: 28.0136236, href: 'https://maps.google.com/?cid=14956434541766292726', photo: '/places/genius-dog-park.jpg' },
  { id: 'the-wilds', name: 'The Wilds Nature Reserve', town: 'Johannesburg', province: 'Gauteng', lat: -26.1735588, lon: 28.0520312, href: 'https://maps.google.com/?cid=16387403938228579441', photo: '/places/the-wilds.jpg' },
  { id: 'james-ethel-gray-park', name: 'James & Ethel Gray Park', town: 'Johannesburg', province: 'Gauteng', lat: -26.1375066, lon: 28.0597573, href: 'https://maps.google.com/?cid=9358161848646599944', photo: '/places/james-ethel-gray-park.jpg' },
  { id: 'delta-park', name: 'Delta Park', town: 'Randburg', province: 'Gauteng', lat: -26.1250142, lon: 28.0036264, href: 'https://maps.google.com/?cid=12409935074075654633', photo: '/places/delta-park.jpg' },
  // No photo yet, so this one keeps the map preview.
  { id: 'vitozol-dog-park', name: 'Vitozol Dog Park', town: 'Roodepoort', province: 'Gauteng', lat: -26.0574166, lon: 27.9387863, href: 'https://maps.google.com/?cid=4498412251577009957' },
]

/**
 * The simulated home pin — both the location shown when the pet is "At home" and the fixed
 * origin for place distances, so the nearest-first order doesn't jump as the pin moves.
 */
const HOME = { lat: -26.2041, lon: 28.0473 }
const RADIUS_OPTIONS = [
  { km: 0, label: 'All' },
  { km: 10, label: 'Under 10 km' },
  { km: 25, label: 'Under 25 km' },
]

/** Coordinates of the moving pin, anchored so the Home waypoint sits exactly on HOME. */
function pinCoords(x: number, y: number) {
  return {
    lat: HOME.lat - (y - 150) * 0.00012,
    lon: HOME.lon + (x - 120) * 0.00015,
  }
}

/** Straight-line distance in km from the home pin — enough for sorting nearby places. */
function distanceKm(lat: number, lon: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat - HOME.lat)
  const dLon = toRad(lon - HOME.lon)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(HOME.lat)) * Math.cos(toRad(lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(a))
}

// Sorted once, from the fixed home pin, so the order stays stable while the pin moves.
const PLACES_BY_DISTANCE = DOG_FRIENDLY_PLACES.map((place) => ({
  ...place,
  km: distanceKm(place.lat, place.lon),
})).sort((a, b) => a.km - b.km)

function formatDistance(km: number) {
  return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'
}

type Metric = 'location' | 'heart' | 'steps' | 'sleep'

const METRICS: { value: Metric; label: string }[] = [
  { value: 'location', label: 'Location' },
  { value: 'heart', label: 'Heart' },
  { value: 'steps', label: 'Steps' },
  { value: 'sleep', label: 'Sleep' },
]

// Sample collar readings for the day; the real stream arrives with a paired tracker.
const HEART_SERIES = [66, 64, 62, 61, 60, 61, 66, 72, 83, 96, 118, 104, 88, 79, 84, 91, 106, 112, 97, 85, 77, 71, 68, 65]
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const STEPS_WEEK = [5200, 7100, 6100, 8400, 6900, 9300, 6420]
const SLEEP_WEEK = [7.4, 6.8, 7.9, 8.2, 7.1, 8.6, 7.7]

const average = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)

/** Points for the sparkline, flattened into a 320×58 view box. */
function chartPoints(values: number[], height = 58): string {
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 320
      const y = height - 4 - ((value - min) / span) * (height - 8)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

const barHeight = (values: number[], value: number): string =>
  Math.max(6, Math.round((value / Math.max(...values)) * 100)) + '%'

function HeartPanel({ bpm }: { bpm: number }) {
  return (
    <div className="metric-panel">
      <Card>
        <div className="metric-top">
          <div className="k with-ic">
            <span className="metric-beat">
              <Icon name="heart" size={12} />
            </span>
            <span>Heart rate</span>
          </div>
          <Tag>Live</Tag>
        </div>
        <div className="metric-figure">
          <b>{bpm}</b>
          <span>bpm</span>
        </div>
        <svg
          className="metric-chart"
          viewBox="0 0 320 58"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            points={chartPoints(HEART_SERIES)}
            fill="none"
            stroke="var(--acc)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <Note>
          Last 24 hours · resting {Math.min(...HEART_SERIES)} bpm · peak{' '}
          {Math.max(...HEART_SERIES)} bpm
        </Note>
      </Card>
      <Grid>
        <Stat icon="heart" label="Resting" value={Math.min(...HEART_SERIES) + ' bpm'} />
        <Stat icon="heart" label="Average" value={average(HEART_SERIES) + ' bpm'} />
        <Stat icon="clock" label="Active" value="74 min" />
        <Stat icon="shield" label="Peak today" value={Math.max(...HEART_SERIES) + ' bpm'} />
      </Grid>
    </div>
  )
}

function StepsPanel() {
  const steps = 6420
  const goal = 8000
  return (
    <div className="metric-panel">
      <Card>
        <div className="metric-top">
          <div className="k with-ic">
            <Icon name="paw" size={12} />
            <span>Steps today</span>
          </div>
          <Tag>{Math.round((steps / goal) * 100)}% of goal</Tag>
        </div>
        <div className="metric-figure">
          <b>{steps.toLocaleString()}</b>
          <span>steps</span>
        </div>
        <div className="metric-goal">
          <i style={{ width: (steps / goal) * 100 + '%' }} />
        </div>
        <Note>
          4.8 km covered · 74 active minutes · goal {goal.toLocaleString()} steps
        </Note>
      </Card>
      <Card>
        <div className="k">Steps this week</div>
        <div className="metric-bars">
          {STEPS_WEEK.map((value, index) => (
            <div
              className={index === STEPS_WEEK.length - 1 ? 'metric-bar on' : 'metric-bar'}
              key={index}
            >
              <i
                style={{
                  height: barHeight(STEPS_WEEK, value),
                  animationDelay: index * 45 + 'ms',
                }}
              />
              <small>{WEEK[index]}</small>
            </div>
          ))}
        </div>
        <Note>
          Today highlighted · {average(STEPS_WEEK).toLocaleString()} steps a day on average
        </Note>
      </Card>
      <Grid>
        <Stat icon="map" label="Distance" value="4.8 km" />
        <Stat icon="clock" label="Active" value="74 min" />
        <Stat icon="paw" label="Walks" value="3" />
        <Stat icon="pin" label="Longest walk" value="1.4 km" />
      </Grid>
    </div>
  )
}

function SleepPanel() {
  return (
    <div className="metric-panel">
      <Card>
        <div className="metric-top">
          <div className="k with-ic">
            <Icon name="moon" size={12} />
            <span>Sleep &amp; rest</span>
          </div>
          <Tag>Last night</Tag>
        </div>
        <div className="metric-figure">
          <b>7 h 40</b>
          <span>asleep</span>
        </div>
        <div className="metric-bars">
          {SLEEP_WEEK.map((value, index) => (
            <div
              className={index === SLEEP_WEEK.length - 1 ? 'metric-bar on' : 'metric-bar'}
              key={index}
            >
              <i
                style={{
                  height: barHeight(SLEEP_WEEK, value),
                  animationDelay: index * 45 + 'ms',
                }}
              />
              <small>{WEEK[index]}</small>
            </div>
          ))}
        </div>
        <Note>
          Plus 2 h 10 resting awake · 9 h 50 of rest in total · 8 h target
        </Note>
      </Card>
      <Grid>
        <Stat icon="moon" label="Asleep" value="7 h 40" />
        <Stat icon="moon" label="Resting awake" value="2 h 10" />
        <Stat icon="clock" label="7-day average" value="7 h 41" />
        <Stat icon="sparkle" label="Nights at target" value="4 of 7" />
      </Grid>
    </div>
  )
}

type MapScreenProps = { onOpenProfile: () => void; onOpenShop: () => void }

export function MapScreen({ onOpenProfile, onOpenShop }: MapScreenProps) {
  const { state, session, update } = usePet()
  const { notify } = useToast()
  const ready = hasPetProfile(state.pet)
  // Tracking is the tracker's part of the app: a reserved order supplies the device
  // and activating it is what switches the readings on.
  const order = trackerOrder(state.orders)
  const activated = isTrackerActive(state.tracker)
  const reservedColour =
    order?.lines.find((line) => line.product === TRACKER_PRODUCT)?.colour ?? DEFAULT_COLOUR
  const community = useCommunity()
  const [at, setAt] = useState(0)
  const [updated, setUpdated] = useState(() => new Date())
  const [reviewing, setReviewing] = useState<string | null>(null)
  const [radius, setRadius] = useState(0)
  const [metric, setMetric] = useState<Metric>('location')
  // An empty log means Activity hasn't been used yet, so the log leads above the
  // tracker. Captured on open, so logging the first entry doesn't move the card
  // out from under the tap. A pet with no profile keeps its log below instead.
  const [emptyOnOpen] = useState(() => state.log.length === 0)
  const logAbove = ready && (!activated || emptyOnOpen)
  const [bpm, setBpm] = useState(88)
  const author = state.acct.owner.trim() || session?.split('@')[0] || 'You'
  const email = session ?? ''

  useEffect(() => {
    const id = window.setInterval(() => {
      setAt((prev) => {
        let next = prev
        while (next === prev) next = Math.floor(Math.random() * WAYPOINTS.length)
        return next
      })
      setUpdated(new Date())
    }, 6000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setBpm(78 + Math.round(Math.random() * 24)), 4000)
    return () => window.clearInterval(id)
  }, [])

  const activate = () => {
    const activation = order ? activationFor(order) : null
    if (!activation) {
      onOpenShop()
      return
    }
    update((draft) => {
      draft.tracker = activation
    })
    notify('Tracker activated — live tracking is on')
  }

  const waypoint = WAYPOINTS[at]
  const location = waypoint.n === 'Home' ? 'At home' : 'Near ' + waypoint.n
  const pin = pinCoords(waypoint.x, waypoint.y)
  const coords = pin.lat.toFixed(4) + ', ' + pin.lon.toFixed(4)
  const battery = 82
  const updatedAt = updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  const places = radius ? PLACES_BY_DISTANCE.filter((place) => place.km <= radius) : PLACES_BY_DISTANCE
  // Derived from the filtered slide, so a place hidden by the distance filter never shows a panel.
  const selected = places.find((place) => place.id === reviewing)

  return (
    <>
      <div className="activity-head page-head">
        <SectionTitle>Activity</SectionTitle>
        {ready && (
          <Tag>
            <span className={activated ? 'live-dot' : 'idle-dot'} aria-hidden="true" />
            {activated ? 'Live tracking' : 'Tracker off'}
          </Tag>
        )}
      </div>
      {/* One log, above or below the tracker: without a tracker (or before any
          entry) it leads, because care logging is what works on day one. */}
      {logAbove && <HouseholdLog />}

      {!ready ? (
        <Card className="big">
          <Empty
            icon="paw"
            title="No pet profile yet"
            hint="Add your pet’s name, type and birthday to unlock records, reminders, the identity card and lost-pet tools."
            action={
              <Button type="button" onClick={onOpenProfile}>
                Add your pet
              </Button>
            }
          />
        </Card>
      ) : !activated ? (
        <Card className="upsell">
          <div className="upsell-top">
            <div className={order ? 'upsell-art is-device' : 'upsell-art'}>
              {/* Before a colour is reserved the shot shows it worn; once one is,
                  the cut-out is filtered to that colour so the picture matches. */}
              <img
                src={order ? '/home/tracker.webp' : '/home/device-dog.webp'}
                alt={
                  order
                    ? `PetLyfe 4G tracker in ${reservedColour}`
                    : 'A dog wearing the PetLyfe tracker collar'
                }
                loading="lazy"
                decoding="async"
                style={order ? { filter: colourFilter(reservedColour) } : undefined}
              />
            </div>
            <div className="upsell-copy">
              <div className="k">PetLyfe 4G tracker</div>
              <div className="upsell-title">
                {order ? 'Activate your tracker' : 'Tracking comes with the tracker'}
              </div>
            </div>
          </div>
          <p className="upsell-lede">
            {order
              ? `Your ${reservedColour} tracker is reserved on ${order.no}. Activate it once it is fitted to switch on live tracking for ${petName(state.pet)}.`
              : 'A tracker clips onto the collar and switches live tracking on. Until one is fitted and activated, these stay off:'}
          </p>
          <ul className="tracker-points">
            <li>
              <Icon name="pin" size={13} />
              <span>
                <b>Live location</b>
                <span>See where they are, at home or out on a walk.</span>
              </span>
            </li>
            <li>
              <Icon name="heart" size={13} />
              <span>
                <b>Heart rate</b>
                <span>Resting and peak readings through the day.</span>
              </span>
            </li>
            <li>
              <Icon name="paw" size={13} />
              <span>
                <b>Steps &amp; sleep</b>
                <span>Daily movement, rest and a seven-day view.</span>
              </span>
            </li>
          </ul>
          <div className="upsell-foot">
            <Button type="button" onClick={activate}>
              {order ? 'Activate tracker' : 'Join the waitlist'}
            </Button>
            <Note>
              {order
                ? 'Activating switches tracking on for this device only — nothing is charged in this preview.'
                : 'Pricing is confirmed before launch — nothing is charged in this preview.'}
            </Note>
          </div>
        </Card>
      ) : (
        <>
          <SectionTitle>Tracking</SectionTitle>
          <Segmented options={METRICS} value={metric} onChange={setMetric} />
          {metric === 'location' && (
            <>
          <Card className="map">
        <svg viewBox="0 0 360 300" role="img" aria-label="Map of pet location">
          <rect x="200" y="40" width="110" height="90" rx="14" fill="var(--park)" />
          <path d="M0 270 Q120 210 230 250 T360 215 L360 300 L0 300Z" fill="var(--water)" />
          <g stroke="var(--road)" strokeWidth="12" fill="none" strokeLinecap="round">
            <path d="M0 150H360" />
            <path d="M120 0V230" />
            <path d="M285 0V215" />
            <path d="M60 40L330 270" strokeWidth="7" />
          </g>
          <circle
            cx="120"
            cy="150"
            r="52"
            fill="var(--acc)"
            fillOpacity=".12"
            stroke="var(--acc)"
            strokeDasharray="5 4"
          />
          <g
            transform="translate(108,138)"
            fill="none"
            stroke="var(--mute)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 11l8-7 8 7" />
            <path d="M6.5 10v10h11V10" />
          </g>
          <text x="255" y="70" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)" fillOpacity=".78">
            Maple Park
          </text>
          <text x="285" y="232" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)" fillOpacity=".78">
            Café Corner
          </text>
          <text x="170" y="268" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)" fillOpacity=".78">
            Elm Street
          </text>
          <g
            style={{
              transition: 'transform 2.5s ease',
              transform: `translate(${waypoint.x}px,${waypoint.y}px)`,
            }}
          >
            <circle r="20" fill="var(--acc)" fillOpacity=".22" />
            {state.pet.photo ? (
              <>
                <defs>
                  <clipPath id="pet-pin">
                    <circle r="15" />
                  </clipPath>
                </defs>
                <image
                  href={state.pet.photo.data}
                  x="-15"
                  y="-15"
                  width="30"
                  height="30"
                  clipPath="url(#pet-pin)"
                  preserveAspectRatio="xMidYMid slice"
                />
              </>
            ) : (
              <>
                <circle r="15" fill="var(--acc)" />
                <g transform="translate(-10,-10)" color="var(--acc-ink)">
                  <PetIcon type={petTypeOf(state.pet.emoji)} size={20} />
                </g>
              </>
            )}
          </g>
        </svg>
      </Card>

      <Card className="now">
        {state.pet.photo?.data ? (
          <img
            className="now-avatar"
            src={state.pet.photo.data}
            alt={petName(state.pet)}
          />
        ) : (
          <span className="now-avatar fallback" aria-hidden="true">
            <PetIcon type={petTypeOf(state.pet.emoji)} size={18} />
          </span>
        )}
        <div className="now-body">
          <div className="now-head">
            <div className="now-id">
              <b>{petName(state.pet)}</b>
              <span className="now-where">
                <Icon name="pin" size={11} />
                {location}
              </span>
            </div>
            <span className="now-battery-label" title={'Collar battery ' + battery + '%'}>
              <Icon name="battery" size={13} />
              {battery}%
            </span>
          </div>
          <span className="now-battery" aria-hidden="true">
            <i style={{ width: battery + '%' }} />
          </span>
          <div className="now-meta">
            <span>
              <Icon name="clock" size={11} />
              Updated {updatedAt}
            </span>
            <span>
              <Icon name="map" size={11} />
              {coords}
            </span>
          </div>
        </div>
      </Card>
            </>
          )}
          {metric === 'heart' && <HeartPanel bpm={bpm} />}
          {metric === 'steps' && <StepsPanel />}
          {metric === 'sleep' && <SleepPanel />}
        </>
      )}

      {!logAbove && <HouseholdLog />}

      <div className="activity-head">
        <SectionTitle>Pet friendly places</SectionTitle>
        <Tag>
          {places.length} {places.length === 1 ? 'place' : 'places'}
        </Tag>
      </div>
      <Card>
        <div className="place-from">
          <Icon name="pin" size={12} />
          Distances from your home pin · nearest first
        </div>
        <div className="place-filters" role="group" aria-label="Search places by distance from home">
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
        <div className="places-slide">
          {places.map((place) => {
            const { avg, count } = ratingSummary(community.reviews[place.id] ?? [])
            const open = reviewing === place.id
            return (
              <button
                key={place.id}
                type="button"
                className={open ? 'place-card on' : 'place-card'}
                aria-expanded={open}
                onClick={() => setReviewing(open ? null : place.id)}
              >
                <span className="place-card-top">
                  <PlaceMedia lat={place.lat} lon={place.lon} photo={place.photo} />
                  <span className="place-dist" title={'From home: ' + formatDistance(place.km)}>
                    {formatDistance(place.km)}
                  </span>
                </span>
                <span className="place-name">{place.name}</span>
                <span className="place-sub">{place.town}</span>
                <span className="place-rating">
                  <Stars value={avg} size={10} />
                  <b>{count ? avg.toFixed(1) : 'New'}</b>
                  {count > 0 && (
                    <span>
                      ({count} {count === 1 ? 'review' : 'reviews'})
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
        {places.length === 0 && (
          <Note>Nothing within that distance yet — widen the search to see more places.</Note>
        )}
        {selected && (
          <div className="place-panel">
            <PlaceMedia
              lat={selected.lat}
              lon={selected.lon}
              photo={selected.photo}
              className="place-hero"
            />
            <div className="row">
              <div className="k">{selected.name}</div>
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
            <PlaceReviews
              placeId={selected.id}
              placeName={selected.name}
              email={email}
              author={author}
            />
          </div>
        )}
        <div className="place-credit">
          Map previews © OpenStreetMap contributors · Reviews are from the PetLyfe community, not
          Google.
        </div>
      </Card>
      <p className="demo">
        Demo data: simulated location, sample map, collar readings and distances from home.
      </p>
    </>
  )
}
