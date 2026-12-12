import { useEffect, useRef, useState } from 'react'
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
import { PhotoSlider } from '../components/ui/PhotoSlider'
import { PLACE_PHOTOS } from '../lib/photos'
import { PlaceReviews, PlaceVotes } from '../components/ui/PlaceReviews'
import { Stars } from '../components/ui/Stars'
import { loadPlaceBoard, ratingSummary, usePlaceBoard } from '../lib/placeReviews'
import { hasPetProfile, petName } from '../lib/pet'
import { isTrackerActive } from '../lib/tracker'
import { usePet } from '../store/PetStore'
import { HouseholdLog } from './activity/HouseholdLog'

const WAYPOINTS = [
  { x: 120, y: 150, n: 'Home' },
  { x: 235, y: 85, n: 'Maple Park' },
  { x: 285, y: 205, n: 'Café Corner' },
  { x: 170, y: 245, n: 'Elm Street' },
]

type PlaceKind = 'park' | 'restaurant'

type DogPlace = {
  id: string
  name: string
  /** Parks are for walking; restaurants serve food and drinks. */
  kind: PlaceKind
  town: string
  province: string
  lat: number
  lon: number
  /** Google Maps link for the venue, resolved once from its Google place id. */
  href: string
  /** One line on what the place is, under the name in the panel. */
  summary: string
  /** Why PetLyfe recommends it, from our own visits. Left out for a place we have not visited. */
  pick?: string
  /** When it is worth going — advice, not a published timetable. */
  bestTime?: string
  /** What it costs to get in, as the venue states it. */
  fee: { label: string; note?: string }
  /** Venue photo in public/home/places, shown on the card and the panel. */
  photo?: string
  /** Credit under the panel photo, for a photo that is not ours. */
  credit?: { label: string; href: string }
}

const DOG_FRIENDLY_PLACES: DogPlace[] = [
  {
    id: 'walkhaven-dog-park',
    name: 'Walkhaven Dog Park',
    kind: 'park',
    town: 'Krugersdorp',
    province: 'Gauteng',
    lat: -25.9946734,
    lon: 27.8645477,
    href: 'https://maps.google.com/?cid=6742459018690802493',
    photo: '/home/places/walkhaven-dog-park.webp',
    summary: 'Off-leash countryside runs outside town, with space to properly tire a dog out.',
    pick: 'The one we drive out for: an hour of open running and ours sleeps all afternoon.',
    bestTime: 'Weekday mornings, just after opening',
    fee: { label: 'R55 adult', note: 'R40 child or pensioner, paid at the gate' },
  },
  {
    id: 'genius-dog-park',
    name: 'geniUS Dog Park',
    kind: 'park',
    town: 'Randburg',
    province: 'Gauteng',
    lat: -26.1277207,
    lon: 28.0136236,
    href: 'https://maps.google.com/?cid=14956434541766292726',
    photo: '/home/places/genius-dog-park.webp',
    summary: 'A private, fully fenced off-leash field you book by session.',
    pick: 'The double gate and the closed field make it the easiest first off-leash outing.',
    bestTime: 'Weekday late afternoons, after the school run',
    fee: { label: 'Booked sessions', note: 'Private sessions; current rates on the venue’s booking page' },
  },
  {
    id: 'the-wilds',
    name: 'The Wilds Nature Reserve',
    kind: 'park',
    town: 'Johannesburg',
    province: 'Gauteng',
    lat: -26.1735588,
    lon: 28.0520312,
    href: 'https://maps.google.com/?cid=16387403938228579441',
    photo: '/home/places/the-wilds.webp',
    credit: {
      label: 'Photo: James Delaney, Wikimedia Commons, CC BY-SA 4.0',
      href: 'https://commons.wikimedia.org/wiki/File:The_Wilds_Giraffe_Lawn.jpg',
    },
    summary: 'A ridge of trails and city views, minutes from the middle of town.',
    pick: 'Our pick for a proper leg-stretch: up the trail, then let them sniff the whole way down.',
    bestTime: 'First thing in the morning, before the ridge heats up',
    fee: { label: 'Free entry' },
  },
  {
    id: 'james-ethel-gray-park',
    name: 'James & Ethel Gray Park',
    kind: 'park',
    town: 'Johannesburg',
    province: 'Gauteng',
    lat: -26.1375066,
    lon: 28.0597573,
    href: 'https://maps.google.com/?cid=9358161848646599944',
    photo: '/home/places/james-ethel-gray-park.webp',
    summary: 'Wide open lawns and an easy loop, free to walk.',
    pick: 'Flat, open and free — the one we take when the dog is older or the walk has to be short.',
    bestTime: 'Weekday evenings, when the lawns empty out',
    fee: { label: 'Free entry' },
  },
  {
    id: 'delta-park',
    name: 'Delta Park',
    kind: 'park',
    town: 'Randburg',
    province: 'Gauteng',
    lat: -26.1250142,
    lon: 28.0036264,
    href: 'https://maps.google.com/?cid=12409935074075654633',
    photo: '/home/places/delta-park.webp',
    credit: {
      label: 'Photo: CheatingDanger, Wikimedia Commons, CC BY-SA 3.0',
      href: 'https://commons.wikimedia.org/wiki/File:Delta_Park.jpg',
    },
    summary: 'The classic big Joburg park: paths, trees and space to roam.',
    pick: 'We come for the long loop under the trees. It is the busiest one on this list, so we go early.',
    bestTime: 'Weekday mornings; weekends before 8',
    fee: { label: 'Free entry' },
  },
  {
    id: 'vitozol-dog-park',
    name: 'Vitozol Dog Park',
    kind: 'park',
    town: 'Roodepoort',
    province: 'Gauteng',
    lat: -26.0574166,
    lon: 27.9387863,
    href: 'https://maps.google.com/?cid=4498412251577009957',
    photo: '/home/places/vitozol-dog-park.webp',
    summary: 'Private, fenced run time booked by the hour.',
    pick: 'Book an hour and the whole field is yours — good for a dog who is choosy about friends.',
    bestTime: 'Sunday Social, 8–11, or a weekday morning booking',
    fee: { label: 'R130 weekdays · R180 weekends', note: 'Per hour for 1–4 dogs; R50 for each extra dog' },
  },
  {
    id: 'whippet-waterfall',
    name: 'Whippet Waterfall',
    kind: 'restaurant',
    town: 'Midrand',
    province: 'Gauteng',
    lat: -26.0025052,
    lon: 28.0856684,
    href: 'https://maps.google.com/?cid=9119737131384706873',
    summary: 'Coffee, brunch, cocktails and dinner at Mushroom Farm, with dogs allowed inside.',
    photo: '/home/places/whippet-waterfall.webp',
    fee: { label: 'R200–500 a person', note: 'Breakfast to dinner; menu on thewhippet.co.za' },
  },
  {
    id: 'whippet-linden',
    photo: '/home/places/whippet-linden.webp',
    name: 'Whippet Linden',
    kind: 'restaurant',
    town: 'Linden',
    province: 'Gauteng',
    lat: -26.1403037,
    lon: 27.9921302,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJAcPV3T4LlR4RCgJbbj1An_o',
    summary: 'Coffee, brunch and cocktails in Linden; dogs get a free biscuit.',
    fee: { label: 'No entry fee', note: 'Menu on thewhippetcoffee.com' },
  },
  {
    id: 'goddess-cafe-linden',
    photo: '/home/places/goddess-cafe.webp',
    name: 'Goddess Café',
    kind: 'restaurant',
    town: 'Linden',
    province: 'Gauteng',
    lat: -26.1299281,
    lon: 28.0002415,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJ58TITb0LlR4RqTg9UgTc2ds',
    summary: 'Café with outdoor tables where dogs get water and a treat.',
    fee: { label: 'No entry fee', note: 'Pooch meal on the menu' },
  },
  {
    id: 'fussy-vegan-greenside',
    photo: '/home/places/fussy-vegan.webp',
    name: 'The Fussy Vegan',
    kind: 'restaurant',
    town: 'Greenside',
    province: 'Gauteng',
    lat: -26.1463868,
    lon: 28.0121133,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJLZlxeosLlR4RfBGUGr12jJ4',
    summary: 'Vegan restaurant with indoor and outdoor tables; dogs welcome on a leash.',
    fee: { label: 'No entry fee', note: 'Order at the counter' },
  },
  {
    id: 'blind-tiger-parkview',
    photo: '/home/places/blind-tiger.webp',
    name: 'Blind Tiger Café',
    kind: 'restaurant',
    town: 'Parkview',
    province: 'Gauteng',
    lat: -26.1639433,
    lon: 28.0292901,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJtYq5kn0MlR4RXoUBMfuPTYw',
    summary: 'Neighbourhood café and bar that welcomes animals, with a resident cat.',
    fee: { label: 'No entry fee', note: 'Mains about R145–R259' },
  },
  {
    id: 'kleinkaap-restaurant',
    photo: '/home/places/kleinkaap.webp',
    name: 'Kleinkaap Restaurant',
    kind: 'restaurant',
    town: 'Centurion',
    province: 'Gauteng',
    lat: -25.8402867,
    lon: 28.1773529,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJF-9NSdBllR4R8FgyFcyITqE',
    summary: 'Hotel restaurant with dog-friendly outdoor seating and a Woof Menu.',
    fee: { label: 'À la carte', note: 'Dogs on a leash, supervised' },
  },
  {
    id: 'walks-and-waggles',
    photo: '/home/places/walks-and-waggles.webp',
    name: 'Walks & Waggles',
    kind: 'park',
    town: 'Benoni',
    province: 'Gauteng',
    lat: -26.1035293,
    lon: 28.3258194,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJk-v-QUU_lR4RR6UuLSIU8Vw',
    summary: 'Fenced off-leash park with a dam and a dog wash station.',
    fee: { label: 'R40 adult · R20 a dog', note: 'Weekends and public holidays; weekday slots R100' },
  },
  {
    id: 'ark-walk-park',
    photo: '/home/places/ark-walk-park.webp',
    name: 'Ark Walk Park',
    kind: 'park',
    town: 'Chartwell',
    province: 'Gauteng',
    lat: -25.9845475,
    lon: 27.9454028,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJt19F7tt3lR4RihoYfB2ZZVE',
    summary: 'Rustic off-lead walk with private enclosures and dog swimming ponds.',
    fee: { label: 'R100 an hour', note: 'Private enclosure, booked ahead' },
  },
  {
    id: 'wilgeheuwel-xtremepark',
    name: 'Wilgeheuwel XtremePark',
    kind: 'park',
    town: 'Roodepoort',
    province: 'Gauteng',
    lat: -26.1123531,
    lon: 27.895083,
    href: 'https://www.google.com/maps/place/?q=place_id:ChIJNXd7JLqflR4Rf5RL4O-bRqM',
    summary: 'Suburban park with picnic spots; dogs welcome on a leash.',
    fee: { label: 'Free entry' },
  },
]

/**
 * The simulated home pin — both the location shown when the pet is "At home" and the fixed
 * origin for place distances, so the nearest-first order doesn't jump as the pin moves.
 */
const HOME = { lat: -26.2041, lon: 28.0473 }
const RADIUS_OPTIONS = [
  { km: 0, label: 'Any distance' },
  { km: 10, label: 'Under 10 km' },
  { km: 25, label: 'Under 25 km' },
]
const KIND_OPTIONS: { value: 'all' | PlaceKind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'park', label: 'Parks' },
  { value: 'restaurant', label: 'Restaurants' },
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

type MapScreenProps = {
  onOpenProfile: () => void
  onOpenShop: () => void
  onOpenCalendar: () => void
}

export function MapScreen({ onOpenProfile, onOpenCalendar }: MapScreenProps) {
  const { state, session } = usePet()
  const ready = hasPetProfile(state.pet)
  // Tracking is the tracker's part of the app: activating the device switches
  // the readings on.
  const activated = isTrackerActive(state.tracker)
  const board = usePlaceBoard()
  const [at, setAt] = useState(0)
  const [updated, setUpdated] = useState(() => new Date())
  const [reviewing, setReviewing] = useState<string | null>(null)
  const [radius, setRadius] = useState(0)
  const [kind, setKind] = useState<'all' | PlaceKind>('all')
  const [query, setQuery] = useState('')
  const panelRef = useRef<HTMLDivElement | null>(null)
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const railRef = useRef<HTMLDivElement | null>(null)
  const [railPrev, setRailPrev] = useState(false)
  const [railNext, setRailNext] = useState(false)
  const [metric, setMetric] = useState<Metric>('location')
  // An empty log means Activity hasn't been used yet, so the log leads above the
  // tracker. Captured on open, so logging the first entry doesn't move the card
  // out from under the tap. A pet with no profile keeps its log below instead.
  const [emptyOnOpen] = useState(() => state.log.length === 0)
  const logAbove = ready && (!activated || emptyOnOpen)
  const [bpm, setBpm] = useState(88)
  const author = state.acct.owner.trim() || session?.split('@')[0] || 'You'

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

  // Reviews and votes live in the database, so they load once for the whole slide.
  useEffect(() => {
    void loadPlaceBoard()
  }, [])

  const waypoint = WAYPOINTS[at]
  const location = waypoint.n === 'Home' ? 'At home' : 'Near ' + waypoint.n
  const pin = pinCoords(waypoint.x, waypoint.y)
  const coords = pin.lat.toFixed(4) + ', ' + pin.lon.toFixed(4)
  const battery = 82
  const updatedAt = updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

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
      {logAbove && <HouseholdLog onOpenCalendar={onOpenCalendar} />}

      {!ready ? (
        <Card className="big">
          <Empty
            icon="paw"
            title="No pet profile yet"
            hint="Add your pet to unlock records, reminders and lost-pet tools."
            action={
              <Button type="button" onClick={onOpenProfile}>
                Add your pet
              </Button>
            }
          />
        </Card>
      ) : !activated ? null : (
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

      {!logAbove && <HouseholdLog onOpenCalendar={onOpenCalendar} />}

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
