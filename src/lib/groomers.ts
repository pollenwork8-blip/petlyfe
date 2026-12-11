/**
 * Groomers PetLyfe lists in the Market, seeded from their public listings so the
 * tab is not empty on day one. Each entry holds only what the business publishes
 * itself: name, areas, services, phone, website and one photo from its site.
 * Their own Market application replaces a seed entry when they send one.
 */
export type SeedGroomer = {
  id: string
  business: string
  /** Suburbs or towns the business says it travels to. */
  areas: string
  services: string
  phone: string
  website: string
  /** Photo in public/market/groomers, credited in its CREDITS.md. */
  photo: string
}

export const SEED_GROOMERS: SeedGroomer[] = [
  {
    id: 'pup-in-a-tub',
    business: 'Pup in a Tub',
    areas: 'Midrand, Sandton, East Rand, Pretoria East',
    services: 'Mobile dog and cat grooming',
    phone: '061 541 7969',
    website: 'https://www.petmobile.co.za',
    photo: '/market/groomers/pup-in-a-tub.webp',
  },
  {
    id: 'little-companions',
    business: 'Little Companions',
    areas: 'Midrand, Kyalami, Sandton, Fourways, Centurion',
    services: 'Mobile grooming, doggy hotel, day care',
    phone: '061 365 8031',
    website: 'https://littlecompanions.co.za',
    photo: '/market/groomers/little-companions.webp',
  },
  {
    id: 'royal-r-us',
    business: 'Royal R Us Mobile Pet Grooming',
    areas: 'Johannesburg, Pretoria, Centurion, Midrand',
    services: 'Mobile dog and cat grooming',
    phone: '081 745 2338',
    website: 'https://royalrus.co.za',
    photo: '/market/groomers/royal-r-us.webp',
  },
  {
    id: 'hotdogs-grooming',
    business: 'HotDogs Mobile Dog Grooming Salon',
    areas: 'Johannesburg, Centurion, East Rand',
    services: 'Mobile dog and cat grooming',
    phone: '083 641 7111',
    website: 'https://www.hotdogsgrooming.co.za',
    photo: '/market/groomers/hotdogs-grooming.webp',
  },
  {
    id: 'puppify',
    business: 'Puppify',
    areas: 'Fourways, northern Johannesburg, Midrand',
    services: 'Mobile grooming, online pet store',
    phone: '078 947 8275',
    website: 'https://www.puppify.co.za',
    photo: '/market/groomers/puppify.webp',
  },
  {
    id: 'clean-paws',
    business: 'Clean Paws',
    areas: 'Sandton, Midrand, Randburg, Centurion, Roodepoort',
    services: 'Mobile pet grooming',
    phone: '079 280 0228',
    website: 'https://cleanpaws.co.za',
    photo: '/market/groomers/clean-paws.webp',
  },
  {
    id: 'fur-buddys',
    business: 'Fur Buddys',
    areas: 'Benoni, Boksburg, Edenvale, East Rand',
    services: 'Mobile dog grooming',
    phone: '083 546 0774',
    website: 'https://furbuddys.co.za',
    photo: '/market/groomers/fur-buddys.webp',
  },
  {
    id: 'bow-wow-buggy',
    business: 'Bow Wow Buggy',
    areas: 'Johannesburg, Pretoria, Centurion, Midrand',
    services: 'Mobile dog and cat grooming',
    phone: '083 554 1735',
    website: 'https://www.bowwowbuggy.co.za',
    photo: '/market/groomers/bow-wow-buggy.webp',
  },
  {
    id: 'posh-pals',
    business: 'Posh Pals Mobile Grooming',
    areas: 'East Rand, southern Johannesburg',
    services: 'Mobile dog grooming',
    phone: '066 217 0441',
    website: 'https://www.poshpals.co.za',
    photo: '/market/groomers/posh-pals.webp',
  },
  {
    id: 'wow-tails',
    business: 'Wow Tails',
    areas: 'Randburg',
    services: 'Mobile pet grooming',
    phone: '063 213 8112',
    website: 'https://wowtailssalon.co.za',
    photo: '/market/groomers/wow-tails.webp',
  },
]
