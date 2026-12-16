/**
 * Pet friendly places, their pick notes and the fixed home pin used to sort
 * them by distance. Shared by Activity's tracker pin and the Friends Places tab.
 */
export type PlaceKind = 'park' | 'restaurant'

export type DogPlace = {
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
 * The fixed home pin: the origin for place distances.
 * It never moves, so nearest-first order stays stable.
 */
export const HOME = { lat: -26.2041, lon: 28.0473 }
export const RADIUS_OPTIONS = [
  { km: 0, label: 'Any distance' },
  { km: 10, label: 'Under 10 km' },
  { km: 25, label: 'Under 25 km' },
]
export const KIND_OPTIONS: { value: 'all' | PlaceKind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'park', label: 'Parks' },
  { value: 'restaurant', label: 'Restaurants' },
]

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
export const PLACES_BY_DISTANCE = DOG_FRIENDLY_PLACES.map((place) => ({
  ...place,
  km: distanceKm(place.lat, place.lon),
})).sort((a, b) => a.km - b.km)

export function formatDistance(km: number) {
  return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'
}
