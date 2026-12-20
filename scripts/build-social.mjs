#!/usr/bin/env node
/**
 * Builds every PetLyfe social post: four tracks of 1080×1350 designs for the
 * Instagram and Facebook feed, their captions, a ten-month content calendar,
 * and a preview page to read them from.
 *
 *   intro   — three cards that open the feed and end on the waitlist.
 *   tellus  — questions that get people writing in the comments.
 *   dyk     — "did you know" facts, saved and shared.
 *   photo   — real pictures, one short story each.
 *
 * Edit the copy below, then run: node scripts/build-social.mjs
 * The HTML in social/ is generated: change it there and it will be overwritten.
 *
 * The posts share one type system with the app and the email templates:
 * Bricolage Grotesque headings, Manrope body, cream + forest + lime, and the
 * three-segment brand stripe. Each post adds exactly one accent — a single
 * underlined word — so a feed of twenty-five reads as a set, not a poster wall.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const SITE = 'petlyfe.co.za'

// Light scheme only (src/index.css): a feed screenshot cannot be inverted, and
// the brand's dark scheme would fight the cream canvas on the grid.
const CREAM = '#F7F7F2'
const FOREST = '#145C42'
const INK = '#292D29'
const MUTE = '#4E554B'
const LIME = '#C8F39A'
const ORANGE = '#F28A3C'
const ROSE = '#E8A9B0'
const SOFT_ON_FOREST = '#D8E4D0'

const HEAD_FONT =
  "'Bricolage Grotesque','Manrope',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"
const BODY_FONT = "'Manrope',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"

const FONTS =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap'

/**
 * The real logo lockup, from the site's own mark + wordmark file. Its forest
 * fill is stripped so the one coloured word in each post is the only accent:
 * the lockup takes the page's ink instead.
 */
const wordmarkSvg = await readFile(join(ROOT, 'public/brand/petlyfe-light.svg'), 'utf8')
// The lockup is paths plus one polygon for the L, so keep the inner markup
// whole rather than picking shapes out by tag name.
const WORDMARK_PATHS = wordmarkSvg
  .replace(/<defs>[\s\S]*?<\/defs>/, '')
  .replace(/<\?xml[^>]*\?>/, '')
  .replace(/<svg[^>]*>([\s\S]*)<\/svg>/, '$1')
  .replace(/\sclass="cls-1"/g, '')
  // Its own groups carry fill="#145C42", which would win over the wrapper's.
  .replace(/\sfill="#[0-9A-Fa-f]{3,8}"/g, '')

const logo = (height, color) => {
  const width = Math.round((height * 1000) / 182.5)
  return `<svg class="logo" width="${width}" height="${height}" viewBox="0 0 1000 182.5" role="img" aria-label="PetLyfe"><g fill="${color}">${WORDMARK_PATHS}</g></svg>`
}

/** The one word each post leans on, underlined in the accent colour. */
const hl = (text) => `<span class="hl">${text}</span>`

/**
 * What each track adds to the frame: the footer's call to action. Every card
 * ends on an action, the A of AIDA, so the site line tells the reader what to
 * do instead of only where to go.
 */
const TRACKS = {
  intro: {
    title: 'Intro',
    note: 'Three cards that open the feed, one a day: what PetLyfe is, what is inside it, and the ask. Every card sends the reader to the waitlist.',
    cta: () => 'Join the waitlist at ' + SITE,
  },
  tellus: {
    title: 'Tell us',
    note: 'Questions, not features. The caption asks, the comments answer — every reply is a story worth reposting.',
    cta: () => 'Answer in the comments',
  },
  dyk: {
    title: 'Did you know',
    note: 'One true fact per card, checked against the sources at the bottom of the calendar. Made to be saved.',
    cta: () => 'Start at ' + SITE,
  },
  photo: {
    title: 'Photo',
    note: 'Real pictures, one story each. The photo leads and the type sits below it, so a face never ends up under a headline.',
    cta: () => 'Start at ' + SITE,
  },
}

/**
 * Series stamps: each series gets its own short text and colour, so a row of
 * cards or a carousel reads as part of a set at a glance. The palette stays
 * inside the brand: forest, lime, orange, rose, butter and the app's water tint.
 */
const SERIES = {
  start: { title: 'Start here', bg: '#E5EDDF', ink: FOREST },
  tellus: { title: 'Tell us', bg: ROSE, ink: INK },
  walk: { title: 'Walk', bg: LIME, ink: FOREST },
  nose: { title: 'Nose', bg: ORANGE, ink: INK },
  home: { title: 'Home', bg: '#F2C84B', ink: INK },
  care: { title: 'Care', bg: FOREST, ink: CREAM },
  portrait: { title: 'Portrait', bg: '#BEE2F2', ink: INK },
  claims: { title: 'Claims', bg: INK, ink: LIME },
  friends: { title: 'Friends', bg: '#BEE2F2', ink: INK },
}

/* The tracks give the default series; photo posts are split by what they are about. */
const TRACK_SERIES = { intro: 'start', tellus: 'tellus', dyk: 'nose', photo: 'home' }
const PHOTO_SERIES = {
  'p-01-walk': 'walk',
  'p-02-street': 'walk',
  'p-03-name': 'walk',
  'p-13-park': 'walk',
  'p-16-strut': 'walk',
  'p-18-walkforyou': 'walk',
  'p-20-cold': 'walk',
  'p-15-intro': 'nose',
  'p-04-photo': 'portrait',
  'p-05-face': 'portrait',
  'p-25-studio': 'portrait',
  'p-26-corgi': 'portrait',
  'p-31-teal': 'portrait',
  'p-19-brush': 'care',
  'p-21-nails': 'care',
  'p-22-teeth': 'care',
  'p-23-hands': 'care',
  'p-28-apricot': 'care',
  'p-29-bowl': 'care',
  'p-30-peek': 'care',
  'p-34-crate': 'care',
  'p-35-highfive': 'care',
}
const seriesOfPost = (post) => SERIES[PHOTO_SERIES[post.id] || TRACK_SERIES[post.track] || 'start']

const CAR_SERIES = {
  'car-what': 'start',
  'car-setup': 'start',
  'car-track': 'start',
  'car-street': 'walk',
  'car-friends': 'friends',
  'car-calling': 'friends',
  'car-multi': 'home',
  'car-day': 'care',
  'car-vet': 'care',
  'car-poster': 'care',
  'car-claims': 'claims',
}
const seriesOfCar = (car) => SERIES[CAR_SERIES[car.id] || 'start']

const posts = [
  {
    id: 'n-01-meet',
    track: 'intro',
    kind: 'Meet PetLyfe',
    layout: 'high',
    tone: 'cream',
    size: 128,
    lines: ['One record.', `Every ${hl('pet.')}`],
    body: ['The jabs, the chip, the files and the photo, in one place.', 'Ready before the vet, the gate or the shelter asks.'],
    caption: `One record. Every pet.

The vaccination card is in a drawer. The microchip number is in a photo. The one picture you would need is somewhere in the camera roll.

PetLyfe puts all of it on one record: the jabs, the chip, the files and the photo. From that record come the ID card and the lost-pet poster, ready before the vet, the gate or the shelter asks.

Join the waitlist at ${SITE}. We will tell you the moment PetLyfe opens.`,
    tags: ['PetLyfe', 'PetCare', 'SouthAfricanPets', 'DogsofSouthAfrica', 'CatsOfInstagram'],
  },
  {
    id: 'n-02-file',
    track: 'intro',
    kind: 'What’s inside',
    layout: 'high',
    tone: 'lime',
    size: 132,
    lines: ['Their whole', 'file, in your', 'hand.'],
    body: ['One form, filled in once.', 'Everything else fills itself in.'],
    things: ['ID card', 'Vaccination records', 'Lost-pet poster', 'Street group'],
    caption: `You fill in the profile once: photo, breed, microchip, your number.

Everything else is made from it: an ID card for the vet’s desk, vaccination records with the next date due, a lost-pet poster you can print, and a group for your street.

Four things from one form, ready before you need them.

Join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetID', 'PetCare', 'SouthAfricanPets', 'DogsofSouthAfrica'],
  },
  {
    id: 'n-03-care',
    track: 'intro',
    kind: 'The ask',
    layout: 'split',
    tone: 'orange',
    size: 120,
    lines: ['Get on', `the ${hl('list.')}`],
    body: ['First 25 on the list: PetLyfe Plus for life for R49, once.', 'Your email and phone. No payment now.'],
    caption: `Get on the list.

The first 25 people on the list get PetLyfe Plus for life for R49, once. Everyone else on the list hears from us first when PetLyfe opens.

We ask for your email and your phone number, and nothing else. No payment now, and we use them only to tell you when PetLyfe opens.

Join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetCare', 'SouthAfricanPets', 'DogsofSouthAfrica', 'CatsOfInstagram'],
  },

  /* ---------------------------------------------------------------- Tell us */
  {
    id: 't-01-meet',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'cream',
    size: 132,
    lines: ['How did you', `two ${hl('meet')}?`],
    body: ['The form you filled in twice. A friend’s litter. The shelter dog.', 'The story is worth keeping, next to the photo.'],
    caption: `How did you two meet?

The adoption form you filled in twice because you got one question wrong. The friend whose dog had puppies. A car park at 9pm and a decision that took about four seconds. The shelter dog who walked past everyone else and sat down in front of you.

We want the whole story, including the version you tell at braais.

Tell us in the comments. And if there is a pet asleep on your feet right now, join the waitlist at ${SITE} so their record is ready when PetLyfe opens.`,
    tags: ['PetLyfe', 'HowWeMet', 'RescueDog', 'PetStories', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 't-02-choose',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'rose',
    size: 120,
    lines: ['What made you', `choose ${hl('them')}?`],
    body: ['The eyes, the name, or nobody else wanting the anxious one.', 'The reason is worth keeping, beside the photo.'],
    caption: `Be honest: what actually made you choose them?

For some of us it was the eyes. For some, a name on a shelter page. For a few, it was that nobody else wanted the anxious one, and that felt like reason enough.

And sometimes there was no reason at all. A friend needed someone to take the dog, and suddenly you had a dog.

The reason is worth keeping, next to the photo and the day they came home.

Tell us in the comments, and join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'AdoptDontShop', 'RescueDog', 'PetStories', 'DogsofSouthAfrica'],
  },
  {
    id: 't-03-changed',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'cream',
    size: 124,
    lines: ['How has your', `life ${hl('changed')}`, 'since?'],
    body: ['Earlier mornings, longer walks, a camera roll that is one face.', 'The small things are the ones you forget first.'],
    caption: `How has your life changed since they arrived?

Not the big answer. The small one.

You wake up earlier and you do not mind. The walk after supper became the best part of the day. Your camera roll is almost all one face. You plan around a creature who has no idea what a plan is.

The small things are the ones you forget first. A record keeps the dates, the photos and the firsts.

Tell us the small thing in the comments. And join the waitlist at ${SITE} so their record is ready from day one.`,
    tags: ['PetLyfe', 'PetParent', 'PetStories', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 't-04-breed',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'cream',
    size: 122,
    lines: ['So what’s', `their ${hl('breed')}?`],
    body: ['Papers, a rescue special, or “other” in the vet’s handwriting.', 'Whatever it says, the record holds the truth.'],
    caption: `So what’s their breed? And what do they think they are?

Purebred with papers. A rescue special. A mix the vet wrote down as “other” and moved on. Or a small dog who is absolutely certain they are a wolf.

Tell us the breed, and the one thing that gives it away: the nose that never leaves the ground, the herding of children, the bark that arrives before the doorbell.

Whatever the paperwork says, the record holds the truth. The breed, the birthday, the chip, the photo.

Tell us in the comments, and join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'DogBreeds', 'RescueDog', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 't-05-name',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'lime',
    size: 116,
    lines: ['Their name.', `And the ${hl('story')}`, 'behind it.'],
    body: ['A grandparent, a song, a food, the street where you found them.', 'The name and the story belong with the photo.'],
    caption: `Their name. And the story behind it.

Some are named after a grandparent who would have loved them. Some after a song, a food, a character, or the street where they were found. One of us knows a dog called Kitchen, and honestly, it suits him.

The second question matters too: do they actually come when you call it, or only when they feel like it?

The name and the story belong next to the photo and the dates.

Tell us in the comments, and join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'DogNames', 'PetStories', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 't-06-quirk',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'cream',
    size: 110,
    lines: ['What’s the one', 'thing only', `they ${hl('do')}?`],
    body: ['Three spins before dinner. A paw on your arm. The one spot.', 'The things you would want the sitter to know.'],
    caption: `What’s the one thing only they do?

The three spins before dinner. The paw on your arm the second you pick up the phone. The one spot on the couch that has been theirs since day one. The greeting at the gate that could wake the street.

Those are also the things you would want the sitter to know, and the ones you never think to write down.

Tell us the thing you would recognise from a hundred dogs. We want the ones that make no sense to anyone else. And join the waitlist at ${SITE} so their record is ready when it matters.`,
    tags: ['PetLyfe', 'PetQuirks', 'PetStories', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 't-07-taught',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'orange',
    size: 116,
    lines: ['What did they', `teach ${hl('you')}?`],
    body: ['Patience, mostly. That a walk fixes more than it should.', 'And the corner with the best smells, every time.'],
    caption: `What did they teach you?

Patience, for a start. That a walk fixes more than it has any right to. That being needed and being wanted are two different things, and you will take either.

Ours taught us to slow down at the corner, every single time, because that is where the interesting smells are.

Tell us what yours taught you in the comments. We are taking notes. And join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetParent', 'PetStories', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 't-08-goodest',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'cream',
    size: 120,
    lines: ['Show us the', `${hl('goodest')}`, 'one you know.'],
    body: ['The one who waits by the gate from 4pm.', 'That photo belongs on their record, not only your phone.'],
    caption: `Show us the goodest one.

The dog who waits by the gate from 4pm. The cat who runs the house and lets you live in it. The one on your lock screen, your wallpaper and your mother’s fridge.

That photo is already the best one you have. It belongs on their record, not only on your phone.

Tag them, post them, or bring them into the comments. And join the waitlist at ${SITE} so the photo has a home when PetLyfe opens.`,
    tags: ['PetLyfe', 'GoodDog', 'PetStories', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },

  /* ----------------------------------------------------------- Did you know */
  {
    id: 'd-01-nose',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'cream',
    size: 128,
    lines: ['No two dog', 'noses are', `the ${hl('same')}.`],
    body: ['Nose ridges are as individual as fingerprints — even littermates don’t match.', 'One of a kind, like the photo you keep of them.'],
    caption: `Did you know? No two dog noses are the same.

The pattern of ridges and creases on a dog’s nose is as individual as a human fingerprint, right down to the detail that a nose print can be used to identify a dog. Researchers have photographed the same dogs months apart and found the pattern unchanged.

So the next time that nose pushes into your face at 6am, remember: it is a one-off. Nobody else has one.

Save this for the group chat, then go and look at that nose up close.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetLyfe', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 'd-02-eyelids',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'cream',
    size: 114,
    lines: ['Dogs have', `three ${hl('eyelids')}.`],
    body: ['Two you can see, and a third — the haw — that sweeps the eye clear. Watch a sleepy dog.', 'A blink clears it without a hand.'],
    caption: `Did you know? Dogs have three eyelids.

Two you can see, and a third tucked into the inner corner of each eye: the haw, or nictitating membrane. It sweeps across the eye to clear dust and keep it moist.

Watch a sleepy dog and you will catch it. It is also what your vet is gently checking when they look at the inner corner.

Save this for the group chat, and watch your dog drift off tonight.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetHealth', 'PetLyfe', 'SouthAfricanPets'],
  },
  {
    id: 'd-03-paws',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'rose',
    size: 126,
    lines: ['They sweat', 'through', `their ${hl('paws')}.`],
    body: ['They sweat through their paw pads and cool by panting. If the tar burns your hand, it burns their feet.', 'On a hot day, walk in the cool of the morning.'],
    caption: `Did you know? Dogs sweat through their paws.

Almost all of a dog’s cooling happens through panting. The sweat glands they do have sit in their paw pads, which is why you sometimes see small damp paw prints on a hot day.

A simple test for the walk: if the tar is too hot for the back of your hand, it is too hot for their feet. Walk early, walk late, carry water.

Save this one, and test the tar before the next walk.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetSafety', 'PetLyfe', 'SouthAfricanPets'],
  },
  {
    id: 'd-04-born',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'cream',
    size: 124,
    lines: ['Puppies are', `born ${hl('deaf')}`, 'and blind.'],
    body: ['Eyes open around two weeks; hearing follows. Until then the world is smell and touch.', 'Write the date down; it is the start of the file.'],
    caption: `Did you know? Puppies are born deaf and blind.

Their eyes usually open at around two weeks old, and hearing arrives shortly after. Until then, the whole world is smell, warmth and touch.

That is why the first weeks are about a calm space and gentle handling. A puppy who seems unbothered by noise at eight weeks may still startle at twelve.

Save this for the group chat, and keep those first weeks quiet.`,
    tags: ['DidYouKnow', 'Puppies', 'DogFacts', 'PetLyfe', 'SouthAfricanPets'],
  },
  {
    id: 'd-05-taste',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'cream',
    size: 104,
    lines: [`${hl('1,700')} taste buds.`, 'We have 9,000.'],
    body: ['1,700 taste buds against our 9,000 — which is why a smelly dinner always wins.', 'So trust their nose at dinner time.'],
    caption: `Did you know? Dogs have about 1,700 taste buds. We have around 9,000.

They are not under-equipped. They are built differently: far fewer taste buds, and a nose with hundreds of millions of scent receptors against our few million.

That explains a lot. The roll in something unmentionable. The obsession with the smelliest thing in the fridge. The complete indifference to the expensive food you researched for a week.

Save this for the group chat. It explains the smelly roll.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetLyfe', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 'd-06-faces',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'lime',
    size: 132,
    lines: ['They can', 'read your', `${hl('face')}.`],
    body: ['Given a happy face and an angry one, they look at the happy one. Thousands of years of us.', 'They are reading you, so say it with your face.'],
    caption: `Did you know? Dogs can read your face.

Give a dog a choice between a happy human face and an angry one, and they will look at the happy one.

Researchers think it is not just training. Thousands of years of living beside us seem to have tuned dogs to human expressions in a way they are not tuned to other dogs.

So the face you make when you come home? They noticed. They have always noticed.

Save this for the group chat. Then look at your dog. They are reading you right now.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetLyfe', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 'd-07-dream',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'cream',
    size: 128,
    lines: ['They', `${hl('dream')}, too.`],
    body: ['They go into REM sleep like we do: twitching paws, muffled barks, a moving tail.', 'A twitching sleeper is dreaming. Now you know.'],
    caption: `Did you know? Dogs dream, too.

They go through the same stages of sleep we do, including REM. That is when the paws twitch, the muffled barks happen and the tail moves while they are flat out.

Puppies and senior dogs tend to dream more often than adult dogs. The usual advice: let them finish. Waking a dreaming dog can leave them disoriented.

Save this for the group chat, then let the dreamer finish.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetLyfe', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 'd-08-whiskers',
    track: 'dyk',
    kind: 'Did you know',
    tone: 'cream',
    size: 118,
    lines: ['Whiskers are', `${hl('touch')}`, 'sensors.'],
    body: ['Whiskers feel tiny movements of air in the dark and sit deeper than hair. Leave them alone.', 'Ask the groomer to leave them be as well.'],
    caption: `Did you know? A dog’s whiskers are touch sensors.

They pick up tiny movements of air, which helps a dog judge gaps, corners and what is in front of them in the dark. They sit deeper in the skin than ordinary hairs and are wired to nerves.

Which is the short version of: never trim them. They are equipment, not decoration.

Save this for the group chat. And tell your groomer: leave the whiskers.`,
    tags: ['DidYouKnow', 'DogFacts', 'PetCare', 'PetLyfe', 'SouthAfricanPets'],
  },

  /* ---------------------------------------------------------------- Photo */
  {
    id: 'p-01-walk',
    track: 'photo',
    kind: 'The evening walk',
    tone: 'cream',
    size: 112,
    photo: 'photos/walk.jpg',
    focus: '50% 52%',
    photoAlt: 'A person walking a small grey dog on a lead along a tree-lined path',
    lines: ['Same route.', 'Same friend.'],
    body: ['Six o’clock, the lead off the hook, and someone who has waited all day for exactly this.', 'Every one of those walks goes on their record.'],
    caption: `Same route. Same friend.

The corner where they have to stop. The tree that is somehow new every morning. The gate with the cat behind it. You could do this walk with your eyes closed, and some days you do.

The walk is not the chore in this house. It is the part of the day that belongs to both of you. Worth keeping: the route, the dates, the photos.

Where is yours? Show us the route in the comments.`,
    tags: ['PetLyfe', 'EveningWalk', 'DogsofSouthAfrica', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-02-street',
    track: 'photo',
    kind: 'Neighbourhood',
    tone: 'cream',
    size: 118,
    photo: 'photos/street.jpg',
    focus: '50% 50%',
    photoAlt: 'A group of dogs on leads with their owners on a leafy suburban street',
    lines: ['The street', 'turns up.'],
    body: ['One estate, one group: a hello at the gate, and neighbours who know your dog’s name.', 'When a gate is left open, the block knows first.'],
    caption: `The street turns up.

A lead from every second house, a dog who knows exactly which gate has the friendly one, and the same neighbours you see every evening without ever planning it.

That is the whole idea behind a neighbourhood group: not a feed, just the people a few doors away, already outside.

Join the waitlist at ${SITE} and bring your street with you.`,
    tags: ['PetLyfe', 'EstateLife', 'DogWalk', 'Neighbours', 'SouthAfricanPets'],
  },
  {
    id: 'p-03-name',
    track: 'photo',
    kind: 'The word',
    tone: 'cream',
    size: 118,
    photo: 'photos/tall.jpg',
    focus: '64% 34%',
    photoAlt: 'A ginger curly-haired dog looking up against a black background',
    lines: ['Say “walk”', 'and watch.'],
    body: ['The word that empties a room and gets them to the door before you’ve finished saying it.', 'One word, and the whole house moves.'],
    caption: `Say “walk” and watch.

The head tilt. The ears. The sudden recall of every command they have ever ignored, and you have not even picked up the lead yet.

Every dog has that one word. For most, it is “walk”. For some, “car”. For one we know, “cheese”. One word does all that, so it is worth knowing exactly which one.

Tell us yours in the comments. We are collecting them.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetStories', 'DogWalk', 'SouthAfricanPets'],
  },
  {
    id: 'p-04-photo',
    track: 'photo',
    kind: 'The photo that matters',
    tone: 'cream',
    size: 92,
    photo: 'photos/studio.jpg',
    focus: '50% 45%',
    photoAlt: 'A small black-and-tan dog sitting against a plain studio background',
    lines: ['The most important', 'photo on', 'your phone.'],
    body: ['The face that goes on the ID card. Filled in once, there when someone asks.', 'Take it once; every form uses it.'],
    caption: `The most important photo on your phone is the one you took by accident.

Not the one with the good light. The one where they are mid-yawn, or staring at you like you owe them money.

That is the face that goes on the ID card, the one someone shows at the gate, the vet or the shelter if the worst happens. It should not be buried in the camera roll.

Join the waitlist at ${SITE}, so the photo is ready before you need it.`,
    tags: ['PetLyfe', 'PetID', 'PetSafety', 'DogsofSouthAfrica', 'SouthAfricanPets'],
  },
  {
    id: 'p-05-face',
    track: 'photo',
    kind: 'The face',
    tone: 'cream',
    size: 92,
    photo: 'photos/puggle.jpg',
    focus: '50% 28%',
    photoAlt: 'A studio portrait of a small brown dog with a serious expression',
    lines: ['A whole', 'personality', 'with ears.'],
    body: ['The serious one. The one betrayed by a bath. The one who knows exactly what they’re doing.', 'One face, a hundred looks. Keep the best of them.'],
    caption: `A whole personality, with ears.

The serious face that has never done anything wrong in its life. The one who looks personally betrayed by a bath. The one who knows exactly what they are doing and is choosing chaos anyway.

That is the face you would want on a poster, and the one the vet asks to see. One good photo covers both.

Tell us about the face you come home to. One photo, one line. We are not asking for much.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetStories', 'SouthAfricanPets', 'GoodDog'],
  },
  {
    id: 'p-06-corgi',
    track: 'photo',
    kind: 'The couch',
    tone: 'cream',
    size: 118,
    photo: 'photos/corgi.webp',
    focus: '62% 45%',
    photoAlt: 'A corgi lying on a green couch, head tipped back with its tongue out',
    lines: ['Nobody sits here', 'but her.'],
    body: ['There is a dog-shaped dent in the couch. It has been there for years, and it is not going anywhere.', 'The dent stays, and the record says who made it.'],
    caption: `Nobody sits here but her.

The dent in the cushion. The warm patch you find when you get up. The seat that is somehow always taken, usually by someone upside down with her tongue out.

Every house like this has the same rule: the best seat belongs to the one with four legs.

Tell us who owns the best seat in your house.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'Corgi', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-07-hello',
    track: 'photo',
    kind: 'Coming home',
    tone: 'cream',
    size: 118,
    photo: 'photos/hello.webp',
    focus: '52% 42%',
    photoAlt: 'A white fluffy dog leaning into a hand scratching its cheek in low sunlight',
    lines: ['The ten-minute', 'hello.'],
    body: ['You are late, you are tired, and none of it matters to the one waiting at the door.', 'Ten minutes of that is worth the walk home.'],
    caption: `The ten-minute hello.

You are late. The day was long. There is nothing in the fridge. Then the door opens and none of it counts, because someone has been rehearsing this greeting since lunchtime.

The chin scratch. The lean into your leg. The full-body wag that knocks the keys out of your hand. It is the same every day, which is exactly why it works.

Tell us how long your hello is.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetParent', 'GoodDog', 'SouthAfricanPets'],
  },
  {
    id: 'p-08-belly',
    track: 'photo',
    kind: 'The ask',
    tone: 'cream',
    size: 112,
    photo: 'photos/belly.webp',
    focus: '50% 42%',
    photoAlt: 'A white puppy lying on its back in the grass, mouth open and paws up',
    lines: ['Belly up means', 'the walk can wait.'],
    body: ['She has made her decision. You are now furniture.', 'The walk can wait. Dinner cannot.'],
    caption: `Belly up means the walk can wait.

The flop. The paws curling over. The grin that says the negotiation is over and you lost it in the first three seconds.

Some days the plan is a route and a lead. Some days it is the grass, the sun, and being a cushion with legs. Dinner is the only appointment that cannot move.

Tell us: is your pet the one who asks, or the one who decides?`,
    tags: ['PetLyfe', 'PuppyLove', 'DogsofSouthAfrica', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-09-trio',
    track: 'photo',
    kind: 'Every pet',
    tone: 'cream',
    size: 104,
    photo: 'photos/triopets.webp',
    focus: '50% 48%',
    photoAlt: 'A collage of a cat, two dogs and a kitten photographed on white',
    lines: ['Dogs. Cats.', 'The ones in between.'],
    body: ['PetLyfe is for every pet in the house, not only the one with the lead.', 'The cat gets a file too.'],
    caption: `Dogs. Cats. The ones in between.

A house rarely has just the one. There is the dog who runs the place, the cat who disagrees, and a small furry someone in the corner that everybody has agreed not to mention.

Each one needs their own record: name, photo, microchip, the vet’s number, the next date due. PetLyfe keeps one for every pet in the house.

Introduce your lot in the comments, and join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'CatsOfInstagram', 'DogsofSouthAfrica', 'PetFamily', 'SouthAfricanPets'],
  },
  {
    id: 'p-10-christmas',
    track: 'photo',
    kind: 'December',
    tone: 'cream',
    size: 112,
    photo: 'photos/christmas.webp',
    focus: '50% 36%',
    photoAlt: 'A golden retriever in reindeer antlers, a cocker spaniel in a Santa hat and a white cat beside a Christmas tree',
    lines: ['Dressed up.', 'Deeply unimpressed.'],
    body: ['Three pets, one tree, and not a single one of them asked for this.', 'Nobody asked for the hat. The photo stays.'],
    caption: `Dressed up. Deeply unimpressed.

Antlers on the retriever. A hat on the spaniel. A bow on the cat, who has already worked out that this is temporary and is simply waiting you out.

Every December brings the same negotiation, the same photographs, the same face that says “I am doing this for you”. It is the photo you will still have in ten years.

Show us this year’s photo. Antlers, hats, tinsel. We will not judge.`,
    tags: ['PetLyfe', 'ChristmasWithPets', 'DogsofSouthAfrica', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-11-family',
    track: 'photo',
    kind: 'The family photo',
    tone: 'cream',
    size: 104,
    photo: 'photos/family.webp',
    focus: '50% 30%',
    photoAlt: 'A couple holding a baby with a ginger doodle tucked under one arm',
    lines: ['The family photo,', 'plus one.'],
    body: ['Before the baby, there was the dog. Now they are both in the frame.', 'One record, and room for whoever comes next.'],
    caption: `The family photo, plus one.

The dog who was the whole family, and then had to make room. The one who now sits just to the side of the pram, taking the job of watching very seriously.

Nothing about the household got smaller. It just grew: one more person to look after, and one more pair of eyes on the pram.

Tell us how your pet took to a new baby: the good, the jealous, the funny.`,
    tags: ['PetLyfe', 'PetFamily', 'DogsofSouthAfrica', 'NewParents', 'SouthAfricanPets'],
  },
  {
    id: 'p-12-small',
    track: 'photo',
    kind: 'The small one',
    tone: 'cream',
    size: 100,
    photo: 'photos/small.webp',
    focus: '52% 62%',
    photoAlt: 'A small cream poodle on a lead trotting ahead of its owner\u2019s cuffed jeans and heels on a sunlit path',
    lines: ['Small dog.', 'Full-sized opinion.'],
    body: ['She has a route, a routine and a firm view on both.', 'Small dog, long memory, and a record to match.'],
    caption: `Small dog. Full-sized opinion.

She knows the route. She knows which garden has the best smells. She knows exactly where the walk is supposed to end, and she has a view about going any further.

Small pets are not smaller members of the household. They are the whole household, in a smaller coat.

Tell us about the smallest one in your house, and what they run.`,
    tags: ['PetLyfe', 'SmallDog', 'DogsofSouthAfrica', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-13-park',
    track: 'photo',
    kind: 'The park',
    tone: 'cream',
    size: 118,
    photo: 'photos/parkday.webp',
    focus: '50% 56%',
    photoAlt: 'Owners sitting on the grass in a park at golden hour, each with a dog, one large brown dog in the foreground',
    lines: ['You came for', 'the dog.'],
    body: ['The friendships were a side effect nobody warned you about.', 'You came for the dog. You stayed for the people.'],
    caption: `You came for the dog.

Then, somewhere between the first lead-tangle and the fourth Sunday in a row, the others became your people. The ones who know your pet’s name before yours. The ones who hold the lead while you get a coffee.

Nobody tells you a dog comes with a social life. It is the best part of the deal.

Who did your pet introduce you to? Tag them.`,
    tags: ['PetLyfe', 'DogPark', 'DogsofSouthAfrica', 'PetCommunity', 'SouthAfricanPets'],
  },
  {
    id: 'p-14-space',
    track: 'photo',
    kind: 'Personal space',
    tone: 'cream',
    size: 104,
    photo: 'photos/space.webp',
    focus: '50% 46%',
    photoAlt: 'A close-up of a ginger curly-haired dog with its tongue out, chin resting against a person\u2019s shoulder',
    lines: ['No such thing', 'as personal space.'],
    body: ['The nose in your ear, the chin on your shoulder, the stare from four centimetres away.', 'The nose in your ear is the whole relationship.'],
    caption: `No such thing as personal space.

The nose in your ear while you are on a call. The chin on your shoulder the second you sit down. The stare from four centimetres away, aimed at your plate, with total confidence.

They are not being rude. They are completely sure they belong next to you.

Tell us where they sit when you are working.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetParent', 'GoodDog', 'SouthAfricanPets'],
  },
  {
    id: 'p-15-intro',
    track: 'photo',
    kind: 'The introduction',
    tone: 'cream',
    size: 112,
    photo: 'photos/intro.webp',
    focus: '50% 52%',
    photoAlt: 'Four dogs on a grey court \u2014 a husky, an airedale terrier and two labradors greeting nose to nose',
    lines: ['Nose to nose,', 'then friends.'],
    body: ['Dogs say hello with their whole body. Give them the minute it takes to read each other.', 'The lead stays loose. Let them read.'],
    caption: `Nose to nose, then friends.

Dogs do the introduction properly: a curve in, a turn of the head, a sniff, a pause. No hand reaching over the top, no lead pulled tight, no rush.

The calm hello is the kind one, and it is also the one that lasts. Give them the minute.

Tell us how your pet met their best friend.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'DogFriends', 'PetCare', 'SouthAfricanPets'],
  },
  {
    id: 'p-16-strut',
    track: 'photo',
    kind: 'The strut',
    tone: 'cream',
    size: 128,
    photo: 'photos/strut.webp',
    focus: '50% 46%',
    photoAlt: 'A white samoyed on a lead standing on a sunny paved path beside its owner, looking straight at the camera',
    lines: ['Not a walk.', 'A strut.'],
    body: ['Fresh from the groomer, and entirely aware of it.', 'A strut like that deserves a photo that lasts.'],
    caption: `Not a walk. A strut.

Fresh from the groomer, brushed to a cloud, and completely aware of it. The lead is now a formality. This is a parade with one guest.

You booked the appointment for the knots and the nails. You got this face for the rest of the week.

Tell us the truth: do they know when they look good?`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'Grooming', 'Samoyed', 'SouthAfricanPets'],
  },
  {
    id: 'p-17-second',
    track: 'photo',
    kind: 'The second human',
    tone: 'cream',
    size: 104,
    photo: 'photos/second-human.webp',
    focus: '56% 46%',
    frame: { w: 760, h: 507 },
    photoAlt: 'Two women in a golden field, one holding a white fluffy dog up against her chest, another dog lying in the foreground',
    lines: ['Your dog has', 'a second human.'],
    body: ['The friend who takes the lead when you cannot, and who they lose their mind over at the gate.', 'Two people who would both come running.'],
    caption: `Your dog has a second human.

The friend who looks after them when you are away. The neighbour who checks the gate. The one your dog hears before you do and loses their mind over.

Care is rarely one person. It is a small circle that knows the food, the vet, the fear of thunder and the spot on the couch. Everyone in that circle should know the same facts.

Who is your pet’s second human? Tag them. They have earned it.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetCommunity', 'PetFamily', 'SouthAfricanPets'],
  },
  {
    id: 'p-18-walkforyou',
    track: 'photo',
    kind: 'The good half hour',
    tone: 'cream',
    size: 104,
    photo: 'photos/walkforyou.webp',
    focus: '50% 46%',
    frame: { w: 780, h: 520, bottom: 56 },
    photoAlt: 'A woman crouching in tall grass, laughing, as a white dog rests its paws on her arm',
    lines: ['Some days', 'the walk is', 'for you.'],
    body: ['Not the dog. The air, the field, the half hour that resets the whole day.', 'Leave the phone at home. Keep the half hour.'],
    caption: `Some days the walk is for you.

Not the route, not the training, not the step count. The air, the field, the half hour where nothing asks anything of you and someone is very happy to be beside you.

The dog gets the walk. You get the quiet. Nobody has to book it.

Tell us what your walk fixes.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'DailyWalk', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-19-brush',
    track: 'photo',
    kind: 'The brush',
    tone: 'cream',
    size: 104,
    photo: 'photos/brush.webp',
    focus: '50% 52%',
    frame: { w: 700, h: 467 },
    photoAlt: 'A woman brushing a fluffy white dog sitting beside her in a dry autumn field',
    lines: ['Ten minutes', 'with the brush.'],
    body: ['The coat that needs doing, and the one chore in the house nobody minds.', 'A brush, ten minutes, and a dog who leans in.'],
    caption: `Ten minutes with the brush.

The hair on everything. The pile that grows beside you. The bit where they lean in and forget they were ever unsure about it.

Coat care is not only about the coat. It is ten minutes of being looked at closely and enjoying every second.

Tell us your routine: the brush, the nails, the bath-time negotiation.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetGrooming', 'PetCare', 'SouthAfricanPets'],
  },
  {
    id: 'p-20-cold',
    track: 'photo',
    kind: 'The cold walk',
    tone: 'cream',
    size: 128,
    photo: 'photos/cold.webp',
    focus: '50% 50%',
    frame: { w: 820, h: 547, top: 52 },
    photoAlt: 'A woman in a beanie walking a white dog across a dry winter field with dark trees behind',
    lines: ['Cold hands.', 'Warm dog.'],
    body: ['The walk nobody wants to start, and the one you are both glad you did.', 'The first minute is the worst. Then it is not.'],
    caption: `Cold hands. Warm dog.

The coat by the door. The lead you clip on with gloves. The first fifty metres where you question every choice, and then the dog finds something worth sniffing and you both forget the temperature.

Winter walks are shorter. They still count, and they still go on the record.

Tell us the coldest walk you have done for them.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'WinterWalks', 'PetCare', 'SouthAfricanPets'],
  },
  {
    id: 'p-21-nails',
    track: 'photo',
    kind: 'The nail trim',
    tone: 'cream',
    size: 120,
    photo: 'photos/nails.webp',
    focus: '50% 50%',
    photoAlt: "Two hands holding a brown and white dog's paw with clippers, the dog's nose in sharp focus above",
    lines: ['Small job.', 'Big trust.'],
    body: ['Two hands, one paw and a dog who has decided to hold still. Most of care looks exactly like this.', 'A treat, a break, and the job is done.'],
    caption: `Small job. Big trust.

Nails are not the glamorous part. They are the part where someone has to hold still, and where a dog has to decide you are safe to hold their paw.

Slow, calm, a break if they need one. Two nails today is still two nails, and the next person should know that.

That is the kind of detail worth writing down. Join the waitlist at ${SITE}, and tell us how you and your dog handle the clippers.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetCare', 'DogNails', 'SouthAfricanPets'],
  },
  {
    id: 'p-22-teeth',
    track: 'photo',
    kind: 'That face',
    tone: 'cream',
    size: 124,
    photo: 'photos/teeth.webp',
    focus: '50% 45%',
    photoAlt: "A brown and white dog's face leaning on denim, teeth showing in a wide grin",
    lines: ['You know', 'this face.'],
    body: ['Somewhere between a smile and a warning. Send us yours \u2014 we are collecting them.', 'We want to see that face.'],
    caption: `You know this face.

Half smile, half reminder that they have teeth and opinions, usually delivered from your knee.

It is also the face that would go on the poster, which is why one good photo on the record matters.

Drop yours in the comments. Extra credit for the ones where the eyes disagree with each other.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'DogFaces', 'PetCommunity', 'SouthAfricanPets'],
  },
  {
    id: 'p-23-hands',
    track: 'photo',
    kind: 'The gentle part',
    tone: 'cream',
    size: 112,
    photo: 'photos/hands.webp',
    focus: '46% 48%',
    photoAlt: "A dog's head held gently under the chin while a paw is trimmed with clippers",
    lines: ['The bit they', 'don\u2019t love.'],
    body: ['Done slowly, with a hand under the chin and a break halfway. Care is mostly patience with a deadline.', 'Slow hands, and a treat at the end.'],
    caption: `The bit they do not love, done gently.

A hand under the chin, one paw at a time, and no hurry. Some dogs need a break halfway. Some need the clippers to be the least interesting thing in the room.

Vet visits and the next date due go on one record, so the next person knows what your dog will and will not sit for.

Tell us: what is the job your dog would vote to skip?`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PetGrooming', 'GentleHandling', 'SouthAfricanPets'],
  },
  {
    id: 'p-24-puppy',
    track: 'photo',
    kind: 'Nowhere to be',
    tone: 'cream',
    size: 128,
    photo: 'photos/puppy.webp',
    focus: '58% 52%',
    photoAlt: 'A pale golden labrador puppy lying in sunlit dry grass, looking off to one side',
    lines: ['Nowhere', 'to be.'],
    body: ['No lead, no lesson, no plan. A patch of winter sun and a dog who is fine right where they are.', 'Nothing to do. That is the whole point.'],
    caption: `Nowhere to be.

No walk to finish, no cue to learn, nothing to prove. A puppy, a patch of low winter sun, and two minutes where the day stops asking for anything.

Rest is part of care too. It just does not show up on a list.

Tell us what your dog does when nobody needs them.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PuppyDays', 'RestDay', 'SouthAfricanPets'],
  },
  {
    id: 'p-25-studio',
    track: 'photo',
    kind: 'The portrait',
    tone: 'cream',
    size: 128,
    photo: 'photos/studio-golden.webp',
    focus: '50% 32%',
    photoAlt: 'Studio portrait of a golden retriever on a blue painted backdrop, tongue out',
    lines: ['Worth', 'framing.'],
    body: ['Not vanity. It is the face you will want on the file, on the poster nobody wants to make and on the wall.', 'One photo does all three jobs.'],
    caption: `Worth framing.

A good photo is not vanity. It is the face that goes on the record, on the card, on the poster nobody wants to make, and on the wall ten years from now.

A plain wall, soft light, a treat in your hand and twenty minutes of patience.

Do you have a proper portrait of yours, or only camera-roll chaos? Join the waitlist at ${SITE} so the best one has a home.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'DogPortrait', 'GoldenRetriever', 'SouthAfricanPets'],
  },
  {
    id: 'p-26-corgi',
    track: 'photo',
    kind: 'Up on two',
    tone: 'cream',
    size: 132,
    photo: 'photos/corgiup.webp',
    focus: '50% 42%',
    photoAlt: 'A corgi standing upright on its hind legs on a brick path, tongue out',
    lines: ['Up on', 'two.'],
    body: ['They worked out what gets a reaction, and they have been doing it ever since.', 'Two paws up is a request, and it works.'],
    caption: `Up on two.

Nobody taught them that. They tried it once, the room laughed, and it became a personality.

Every dog invents one thing the household cannot explain, and every one of them is worth a photo.

Tell us what your dog’s is.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'Corgi', 'DogQuirks', 'SouthAfricanPets'],
  },
  {
    id: 'p-27-collie',
    track: 'photo',
    kind: 'The welcome',
    tone: 'cream',
    size: 132,
    photo: 'photos/collie-hug.webp',
    focus: '50% 45%',
    photoAlt: 'A border collie standing up against a laughing girl, nose to her cheek, on an orange bench',
    lines: ['Face to', 'face.'],
    body: ['Every time you walk in. Every single time, like it is the first one.', 'The best welcome you will get all day.'],
    caption: `Face to face.

The greeting starts before you are through the door: the whole body, the lean, the nose against your cheek.

You have been gone ten minutes or ten hours. As far as they are concerned, it is the same amount of time.

Tell us who greets you like this.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'BorderCollie', 'TheGreeting', 'SouthAfricanPets'],
  },
  {
    id: 'p-28-apricot',
    track: 'photo',
    kind: 'The recall',
    tone: 'cream',
    size: 120,
    photo: 'photos/apricot.webp',
    focus: '50% 45%',
    photoAlt: 'An apricot puppy on a lead walking toward the camera on a sunlit road',
    lines: ['Coming', 'toward you.'],
    body: ['That is not luck. It is a hundred small rewards and a name said kindly.', 'Training is encouragement, said again.'],
    caption: `Coming toward you.

A puppy who decides you are the most interesting thing on the street is not luck. It is a hundred small rewards, a name said kindly, and never a scolding for coming back.

Inside first, then the garden, then the road with a lead on. Slow steps are still progress.

Tell us how you taught yours to come.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PuppyTraining', 'Recall', 'SouthAfricanPets'],
  },
  {
    id: 'p-29-bowl',
    track: 'photo',
    kind: 'They grow',
    tone: 'cream',
    size: 112,
    photo: 'photos/bowl.webp',
    focus: '50% 42%',
    photoAlt: 'A golden retriever puppy sitting inside a metal food bowl on green grass',
    lines: ['Started out', 'in a bowl.'],
    body: ['Same dog, same bowl, a couple of years apart. Take the photo; you will want the size of them.', 'The bowl stays the same. The dog does not.'],
    caption: `Started out in a bowl.

Same dog, same bowl, a couple of years apart. The bowl stayed the same size. They did not.

Take the photo now: the paws, the ears, the way they fit in your arms. Put the birthday on the record, so the next vet visit does not have to guess their age.

Send us the before and after.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PuppyDays', 'ThenAndNow', 'SouthAfricanPets'],
  },
  {
    id: 'p-30-peek',
    track: 'photo',
    kind: 'The first step',
    tone: 'cream',
    size: 128,
    photo: 'photos/peek.webp',
    focus: '58% 48%',
    photoAlt: 'A brown puppy peeking out from behind a wooden fence, one eye and nose showing',
    lines: ['Half in,', 'half out.'],
    body: ['A new place, a new person, a new noise. Let them take the last step themselves.', 'Trust them to come through in their own time.'],
    caption: `Half in, half out.

A new place, a new person, a new noise. The kindest thing you can do is not pull.

Crouch, wait, and let them come the last step on their own. Confidence is built at the pace of the dog, and a shy one may need more than one visit.

Tell us what your shy one needs.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'ShyDogs', 'PetCare', 'SouthAfricanPets'],
  },
  {
    id: 'p-31-teal',
    track: 'photo',
    kind: 'Dressed for it',
    tone: 'cream',
    size: 136,
    photo: 'photos/teal.webp',
    focus: '30% 55%',
    photoAlt: 'A small fluffy dog in a teal coat standing on a brick path beside a green hedge',
    lines: ['Dressed', 'for it.'],
    body: ['A coat is not a costume when the dog is small and the morning has teeth.', 'Small dog, cold morning: the coat earns its place.'],
    caption: `Dressed for it.

A coat is not a costume when the dog is small and the morning has teeth. Short legs, a thin coat, a low body: three reasons a jersey earns its place by the door.

Fit matters more than the colour. It should cover the back, leave the tail and the toilet clear, and never rub under the arms.

Does yours wear one? Show us the fit.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'WinterWalks', 'SmallDogs', 'SouthAfricanPets'],
  },
  {
    id: 'p-32-bench',
    track: 'photo',
    kind: 'The phone call',
    tone: 'cream',
    size: 126,
    photo: 'photos/bench.webp',
    focus: '50% 40%',
    frame: { w: 700, h: 700 },
    photoAlt: 'A woman on a green park bench on her phone, a small white dog sniffing her shoe',
    lines: ['They wait', 'for you.'],
    body: ['Ten minutes on a bench, a lead looped round your wrist, and a dog who has decided this is still the best part of the day.', 'Slow down. They are already happy.'],
    caption: `They wait for you.

Ten minutes on a bench. A call that could have been a message. A lead looped round your wrist and a dog who has decided that this, right here, is still the best part of the day.

They are not keeping score. That is the whole point, and it is why the ten minutes are worth more than the call.

Tell us what they do while you are on the phone.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'ParkBench', 'PetParent', 'SouthAfricanPets'],
  },
  {
    id: 'p-33-vizsla',
    track: 'photo',
    kind: 'The ask',
    tone: 'cream',
    size: 132,
    photo: 'photos/vizsla.webp',
    focus: '50% 50%',
    photoAlt: 'A vizsla looking up at the camera, head tilted, against a dark studio backdrop',
    lines: ['The look', 'up.'],
    body: ['Nobody teaches a dog to ask. They only have to be listened to.', 'The ask is quiet. Answer it.'],
    caption: `The look up.

Head tilted, eyes on your face, one question on repeat: is this for me?

Nobody teaches a dog to ask. They ask from the first week. All they need is someone who notices, and who answers the same way every time.

Tell us what yours asks for most.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'Vizsla', 'DogPortrait', 'SouthAfricanPets'],
  },
  {
    id: 'p-34-crate',
    track: 'photo',
    kind: 'The box',
    tone: 'cream',
    size: 136,
    photo: 'photos/crate.webp',
    focus: '50% 45%',
    photoAlt: 'A tan puppy resting its front paws over the edge of a wooden crate, looking at the camera',
    lines: ['Outgrew', 'the box.'],
    body: ['It was a bed for a fortnight. Now it is a place to stand and complain from.', 'They grow out of the bed, not the habit.'],
    caption: `Outgrew the box.

It was a bed for a fortnight. Now it is a place to stand with your paws over the edge and complain about the service.

They grow that fast. Take the photo while the paws still fit.

Tell us what yours outgrew first: the bed or the basket?`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PuppyDays', 'TheyGrowUp', 'SouthAfricanPets'],
  },
  {
    id: 'p-35-highfive',
    track: 'photo',
    kind: 'The good job',
    tone: 'cream',
    size: 130,
    photo: 'photos/highfive.webp',
    focus: '45% 50%',
    photoAlt: 'A woman crouching on a cobbled street giving a labrador a high five on a sunny day',
    lines: ['Good', 'job.'],
    body: ['A hand up, a treat, a voice that means it. Training is mostly encouragement, repeated.', 'Say it like you mean it. They know.'],
    caption: `Good job.

A hand up, a treat, a voice that means it. That is the whole method: something worth doing, and someone glad you did it.

Praise is not a reward you run out of. It is the cheapest thing in the house, and the one that works.

Tell us the trick your dog is proudest of.`,
    tags: ['PetLyfe', 'DogsofSouthAfrica', 'PuppyTraining', 'Labrador', 'SouthAfricanPets'],
  },
  {
    id: 't-09-heard',
    track: 'tellus',
    kind: 'Tell us',
    tone: 'orange',
    size: 122,
    lines: ['Where did you', `hear about ${hl('us')}?`],
    body: ['A friend. The vet’s waiting room. The poster at the park gate.', 'The boring answers are the useful ones.'],
    caption: `Where did you hear about us?

We are asking properly, because it is the one thing we cannot see from here.

A friend who sent the link. The vet’s waiting room, with someone showing the ID card on their phone. A groomer who will not stop talking about it. The poster at the park gate. A comment under a photo of a dog who looked exactly like yours.

None of those answers are wrong, and the boring ones are the most useful. “A friend” and “a post” tell us two very different things about where to put the next bit of work.

So tell us where you found us. And if you have been here since the first week, say so. We would like to know who you are. If you are new, join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetCommunity', 'SouthAfricanPets', 'DogsofSouthAfrica', 'PetCare'],
  },
]

const byTrack = (track) => posts.filter((post) => post.track === track)
const trackTotal = (track) => String(byTrack(track).length).padStart(2, '0')

const postNumber = (post) => {
  const index = byTrack(post.track).indexOf(post)
  return String(index + 1).padStart(2, '0')
}

const TONE_LABEL = { cream: 'cream', lime: 'lime green', orange: 'orange', rose: 'rose pink' }
const plainText = (value) => String(value).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
const stop = (text) => (/[.!?:]$/.test(text) ? '' : '.')
const postHeadline = (post) => plainText(post.lines.join(' '))
const postCopy = (post) => (Array.isArray(post.body) ? post.body : [post.body]).map(plainText).join(' ')

/** Alt text for an exported card: design, photo, headline and body, so a screen reader gets the whole post. */
function postAlt(post) {
  const tone = TONE_LABEL[post.tone || 'cream'] || 'cream'
  const head = postHeadline(post)
  const body = postCopy(post)
  if (post.photo) {
    const alt = [
      `PetLyfe photo post. ${plainText(post.photoAlt).replace(/\.$/, '')}.`,
      `The panel below reads “${head}”${stop(head)}`,
    ]
    if (body) alt.push(`Body copy: “${body}”${stop(body)}`)
    return alt.join(' ')
  }
  const kind =
    post.track === 'dyk' ? '“Did you know”' : post.track === 'tellus' ? '“Tell us”' : post.track === 'intro' ? 'intro' : TRACKS[post.track].title
  let alt = `PetLyfe ${kind} post on ${tone}. Headline: “${head}”${stop(head)}`
  if (body) alt += ` Body copy: “${body}”${stop(body)}`
  if (post.things) alt += ` List: ${post.things.join(', ')}.`
  return alt
}

/** Alt text for a carousel slide. Photo slides get the full copy; the bespoke copy on screen slides stays. */
const slideTone = (slide) => (slide.tone === 'forest' || slide.kind === 'cta' ? ', on forest green' : '')
function slideAlt(car, slide, index) {
  if (!slide.photo) {
    if (!slide.body) return slide.alt
    const body = plainText(slide.body)
    return `${slide.alt} Body copy: “${body}”${stop(body)}`
  }
  const head = plainText((slide.lines || []).filter(Boolean).join(' '))
  const alt = [
    `PetLyfe carousel, slide ${index + 1} of ${car.slides.length}${slideTone(slide)}.`,
    `${plainText(slide.photoAlt).replace(/\.$/, '')}.`,
    `Headline: “${head}”${stop(head)}`,
  ]
  if (slide.body) alt.push(`Body copy: “${plainText(slide.body)}”${stop(plainText(slide.body))}`)
  if (slide.ticks) alt.push(`Checklist: ${slide.ticks.map(plainText).join('; ')}.`)
  return alt.join(' ')
}

function postHtml(post) {
  /* Four tones and nothing else. A cream card puts forest on the accent word; a
     colour card takes the dark tone that stays legible on it, and underlines the
     accent word in the other one. */
  /* Each tone is a gradient, not a flat fill: a tint of a second brand colour
     bleeding in from one corner over a deeper end of the first, which is what
     makes the colour read crisp rather than washed. */
  const TONES = {
    cream: {
      bg: 'radial-gradient(90% 55% at 100% 0%, rgba(232,169,176,.34), transparent 62%), radial-gradient(80% 65% at 0% 100%, rgba(200,243,154,.5), transparent 62%), linear-gradient(162deg, #FCFCF8 0%, #F7F7F2 48%, #F0F6E8 100%)',
      ink: INK, body: MUTE, accent: FOREST, quiet: 'rgba(78,85,75,.7)',
    },
    lime: {
      bg: 'radial-gradient(85% 60% at 100% 0%, rgba(247,247,242,.6), transparent 62%), linear-gradient(160deg, #E6FCC9 0%, #C8F39A 52%, #A8E073 100%)',
      ink: FOREST, body: FOREST, accent: INK, quiet: 'rgba(20,92,66,.7)',
    },
    orange: {
      bg: 'radial-gradient(85% 60% at 0% 100%, rgba(200,243,154,.34), transparent 62%), linear-gradient(160deg, #F9A863 0%, #F28A3C 52%, #E67527 100%)',
      ink: INK, body: INK, accent: FOREST, quiet: 'rgba(41,45,41,.72)',
    },
    rose: {
      bg: 'radial-gradient(85% 60% at 100% 0%, rgba(242,138,60,.3), transparent 62%), linear-gradient(160deg, #F2BEC4 0%, #E8A9B0 52%, #D98C97 100%)',
      ink: FOREST, body: FOREST, accent: INK, quiet: 'rgba(20,92,66,.7)',
    },
  }
  /* The app's softness, carried onto the card: 28px corners and the same
     layered shadow its cards sit on, plus a pill for the counter. */
  const SOFT =
    '0 1px 2px rgba(20,30,20,.05), 0 18px 34px -26px rgba(20,30,20,.45), 0 4px 10px -8px rgba(20,30,20,.12)'
  const tone = TONES[post.tone] || TONES.cream
  /* A teaser keeps the cream card and gives the colour to its panel; every
     other card that names a tone gives the colour to the whole card. */
  const surface = post.teaser ? TONES.cream : tone
  const { bg, ink, body, accent, rule } = surface
  const onCream = post.teaser || !post.tone || post.tone === 'cream'
  const field = tone
  const track = TRACKS[post.track]
  const layout = layoutOf(post)
  const photo = Boolean(post.photo)

  // The lockup leads the card rather than sitting in its corner: full size on
  // text cards, a step down on photo cards so it never fights the picture.
  const logoHeight = layout === 'photo-top' || layout === 'photo-bottom' ? 46 : layout === 'photo-inset' ? 52 : 58
  /* Soft, blurred colour circles behind the type: brand colours at low strength
     so every card feels warm and round without touching the ink. */
  const BLOBS = {
    cream: ['rgba(200,243,154,.85)', 'rgba(232,169,176,.72)', 'rgba(242,138,60,.3)'],
    lime: ['rgba(247,247,242,.88)', 'rgba(20,92,66,.16)', 'rgba(242,138,60,.34)'],
    orange: ['rgba(200,243,154,.62)', 'rgba(247,247,242,.62)', 'rgba(232,169,176,.38)'],
    rose: ['rgba(247,247,242,.64)', 'rgba(242,138,60,.36)', 'rgba(200,243,154,.52)'],
  }
  const blobSet = onCream ? BLOBS.cream : BLOBS[post.tone] || BLOBS.cream
  const blobBlock = `<div class="blobs" aria-hidden="true"><span class="blob a" style="background:${blobSet[0]}"></span><span class="blob b" style="background:${blobSet[1]}"></span><span class="blob c" style="background:${blobSet[2]}"></span></div>`
  /* The series stamp sits top right, opposite the lockup: a round, slightly
     tilted sticker in the series colour, so each set is easy to spot. */
  const topBlock = `<div class="top">${logo(logoHeight, onCream ? FOREST : ink)}</div>`
  const series = seriesOfPost(post)
  const catBlock = `<span class="cat" style="background:${series.bg};color:${series.ink}"><span>${series.title}</span></span>`
  const headline = `<h1>${post.lines.map((line) => `<span class="ln">${line}</span>`).join('')}</h1>`
  const mainBlock = `<div class="main">
      ${headline}
    </div>`
  /* AIDA on the card: the headline is the attention, then one line of interest
     and one of desire. A card that has only one line passes its own body as
     the interest, so the shape of the copy is the same on every card. */
  const bodyLines = Array.isArray(post.body) ? post.body : [post.body]
  const bodyBlock = `<p class="body">${bodyLines
    .map((line) => `<span class="ln">${line}</span>`)
    .join('')}</p>`
  /* A short list of what comes out of the form. It fills the lower half on a
     card with no picture, and each row is one thing the reader gets. */
  const thingsBlock = post.things
    ? `<ul class="things">${post.things
        .map(
          (thing, index) =>
            `<li><span class="n">${String(index + 1).padStart(2, '0')}</span><span>${thing}</span></li>`,
        )
        .join('')}</ul>`
    : ''
  /* The teaser set marks itself: lime, orange and rose squares, the one you
     are looking at solid, so three cards read as a series in the feed. */
  const dots = `<span class="dots ${post.tone || ''}" aria-hidden="true"><span></span><span></span><span></span></span>`
  const footBlock =
    layout === 'teaser'
      ? `<div class="foot">
      <span class="site">${track.cta()}</span>
      ${dots}
    </div>`
      : `<div class="foot">
      <span class="site">${track.cta()}</span>
    </div>`
  /* A small source photo is framed narrower inside the card instead of being
     blown up to the full 1080, so it stays sharp: 1.72x becomes about 1.2x. */
  const frame = post.frame
  const frameStyle = frame
    ? ` style="width:${frame.w}px;height:${frame.h}px;align-self:center;margin-top:${frame.top == null ? 'auto' : `${frame.top}px`};margin-bottom:${frame.bottom == null ? 'auto' : `${frame.bottom}px`};border-radius:${frame.radius || 36}px;"`
    : ''
  const mediaBlock = `<div class="media${frame ? ' framed' : ''}"${frameStyle}><img src="../${post.photo}" alt="${escapeAttr(post.photoAlt || '')}" style="object-position:${post.focus || '50% 50%'}"></div>`
  const panelBlock = `<div class="panel">
      ${topBlock}
      ${mainBlock}
      ${bodyBlock}
      ${footBlock}
    </div>`
  const cardInner =
    layout === 'photo-top'
      ? `${mediaBlock}
    ${panelBlock}`
      : layout === 'photo-bottom'
        ? `${panelBlock}
    ${mediaBlock}`
        : layout === 'photo-inset'
          ? `${topBlock}
    ${mediaBlock}
    ${mainBlock}
    ${bodyBlock}
    ${footBlock}`
          : layout === 'device'
            ? `${topBlock}
    <div class="spread">
      <div class="col">
        ${headline}
        ${bodyBlock}
      </div>
      <div class="phone"><img src="../screens/${post.screen}.png" alt="${escapeAttr(post.screenAlt || '')}"></div>
    </div>
    ${footBlock}`
          : layout === 'high'
            ? `${topBlock}
    ${mainBlock}
    ${bodyBlock}
    ${thingsBlock}
    ${footBlock}`
                          : layout === 'split'
                ? `${topBlock}
    ${mainBlock}
    ${bodyBlock}
    ${footBlock}`
                : layout === 'teaser'
                  ? `${topBlock}
    <div class="field">
      ${headline}
    </div>
    ${bodyBlock}
    ${footBlock}`
                  : `${topBlock}
    ${mainBlock}
    ${bodyBlock}
    ${footBlock}`
  const card = `${catBlock}
    ${cardInner}`

  /* The stripe is a hairline on cream. On a full colour card it would lose the
     segment it matches, so the colour runs clean to the top edge instead. */
  const stripe = onCream || post.teaser
    ? '<div class="stripe" aria-hidden="true"><span></span><span></span><span></span></div>'
    : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>PetLyfe — ${post.kind} — ${post.id}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${FONTS}" rel="stylesheet">
<style>
  html, body { margin: 0; padding: 0; background: ${bg}; }
  * { box-sizing: border-box; }
  /* One post is exactly one feed image: 1080 × 1350, the 4:5 the Instagram grid
     crops to. Nothing here is fluid, so a screenshot is the finished file. */
  .post {
    position: relative;
    width: 1080px;
    height: 1350px;
    overflow: hidden;
    background: ${bg};
    color: ${ink};
    font-family: ${BODY_FONT};
    display: flex;
    flex-direction: column;
    padding: 88px 96px 72px;
    -webkit-font-smoothing: antialiased;
  }
  /* The stripe from the masthead of every PetLyfe email, edge to edge. */
  .stripe { position: absolute; top: 0; left: 0; right: 0; height: 10px; display: flex; }
  .stripe span { display: block; height: 100%; }
  .stripe { z-index: 4; }
  .stripe span:nth-child(1) { width: 62%; background: ${LIME}; }
  .stripe span:nth-child(2) { width: 20%; background: ${ORANGE}; }
  .stripe span:nth-child(3) { width: 18%; background: ${ROSE}; }
  .post > *:not(.blobs):not(.stripe):not(.cat) { position: relative; z-index: 1; }
  /* Soft blurred circles behind the type, so the card reads warm before it is read. */
  .blobs { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
  .blob { position: absolute; border-radius: 50%; filter: blur(72px); }
  .blob.a { width: 540px; height: 540px; left: -180px; bottom: -170px; }
  .blob.b { width: 470px; height: 470px; right: -160px; top: -140px; }
  .blob.c { width: 330px; height: 330px; right: -120px; bottom: 90px; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 24px; }
  /* Tilted round series stamp: a sticker in the top-right corner, on the
     picture where there is one, beside the lockup everywhere else. Text and
     colour come from the series; the cream fallback never shows. */
  .cat {
    position: absolute; top: 62px; right: 62px; z-index: 4;
    width: 152px; height: 152px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; text-align: center;
    padding: 22px; transform: rotate(-8deg);
    font-size: 15px; font-weight: 800; line-height: 1.2; letter-spacing: .12em; text-transform: uppercase;
    background: ${onCream ? '#E6F1D6' : 'rgba(247,247,242,.86)'};
    color: ${FOREST};
    box-shadow: 0 12px 26px -18px rgba(20,30,20,.45);
  }
  .cat::after { content: ''; position: absolute; inset: 9px; border-radius: 50%; border: 1.5px dashed currentColor; opacity: .42; }
  .cat span { display: block; max-width: 100px; text-wrap: balance; }
  .layout-photo-top .cat { top: 42px; right: 44px; }
  .layout-photo-bottom .cat { top: 42px; right: 62px; }
  .layout-photo-top .cat, .layout-photo-bottom .cat, .layout-photo-inset .cat {
    box-shadow: 0 12px 26px -16px rgba(20,30,20,.5);
  }
  .logo { display: block; }
  .main { margin-top: auto; }
  h1 {
    margin: 0;
    font-family: ${HEAD_FONT};
    font-size: ${post.size}px;
    font-weight: 800;
    letter-spacing: -.045em;
    line-height: .93;
    color: ${ink};
  }
  h1 .ln { display: block; white-space: nowrap; }
  /* An underline sits on the baseline where a lime block swallowed the line
     below; on cream the accent is forest so the stroke is actually visible. */
  .hl { text-decoration: underline; text-decoration-color: ${accent}; text-decoration-thickness: .085em; text-underline-offset: .1em; text-decoration-skip-ink: none; }
  .body {
    margin: 44px 0 0;
    max-width: 768px;
    font-size: 28px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: -.005em;
    color: ${body};
  }
  /* Each line of the body is its own step in the copy: the interest, then the
     desire. A card with one line passes that line as the interest. */
  .body .ln { display: block; }
  .things { list-style: none; margin: 34px 0 0; padding: 0; max-width: 820px; border-top: 1px solid ${rule}; }
  .things li { display: flex; align-items: baseline; gap: 18px; padding: 9px 0; border-bottom: 1px solid ${rule}; font-size: 25px; font-weight: 700; letter-spacing: -.01em; color: ${ink}; }
  .things .n { font-size: 13px; font-weight: 800; letter-spacing: .14em; color: ${onCream ? MUTE : ink}; opacity: .65; }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    margin-top: 48px;
  }
  .site { font-size: 19px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: ${onCream ? MUTE : ink}; }
  /* Layout variants, handed out in posting order: no two cards next to each
     other in the feed share a composition. */
  /* high holds the type as the centre of the card: lockup at the top, footer
     on the bottom edge, and the eyebrow, headline and copy as one block in
     between, with the leftover space shared equally above and below it. The
     air frames the block instead of pooling under the copy, and the headline
     is set a step larger so the block has the weight to carry the centre. */
  .layout-high .main { margin-top: auto; }
  .layout-high h1 { font-size: ${Math.round(post.size * 1.12)}px; }
  .layout-high .body { margin-top: 40px; max-width: 820px; font-size: 30px; line-height: 1.46; }
  .layout-high .foot { margin-top: auto; }
  .layout-split .main { margin-top: 104px; }
  .layout-split .body { margin-top: auto; }
  /* Photo cards: photo-top puts the picture over the type, photo-bottom under
     it, photo-inset frames the picture inside the cream card. */
  .layout-photo-top, .layout-photo-bottom { padding: 0 40px; }
  .layout-photo-top .stripe, .layout-photo-bottom .stripe { z-index: 2; }
  /* Round photo window: a soft arch, like the PetLyfe mark, over the picture. */
  .media { flex: none; height: 620px; overflow: hidden; background: ${INK}; border-radius: 440px 440px 36px 36px; box-shadow: ${SOFT}; }
  .layout-photo-top .media { margin-top: 40px; }
  .layout-photo-bottom .media { margin-top: 32px; margin-bottom: 40px; }
  .media.framed { flex: none; }
  .media img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .panel { flex: 1; display: flex; flex-direction: column; padding: 38px 56px 40px; }
  .layout-photo-top .main, .layout-photo-bottom .main { margin-top: auto; }
  .layout-photo-top .body, .layout-photo-bottom .body { margin-top: 24px; max-width: 760px; font-size: 24px; line-height: 1.45; }
  .layout-photo-top .foot, .layout-photo-bottom .foot { margin-top: 30px; }
  .layout-photo-inset .media { height: 600px; margin-top: 28px; border-radius: 440px 440px 36px 36px; box-shadow: ${SOFT}; }
  .layout-photo-inset .media.framed { border-radius: 36px; }
  .layout-photo-inset .main { margin-top: auto; }
  .layout-photo-inset h1 { font-size: min(${post.size}px, 92px); }
  .layout-photo-inset .body { margin-top: 22px; max-width: 760px; font-size: 24px; line-height: 1.45; }
  .layout-photo-inset .foot { margin-top: 30px; }
  /* Device cards: the screen is the picture. The type sits on the left and the
     phone on the right, both standing on the footer rule, so the card reads as
     a product shot with its caption — not as a slide with a phone dropped in. */
  /* The phone is given its own width and centred in the space left between the
     lockup and the footer, so the screen is never cropped by the card edge and
     the type is not squeezed into a strip beside it. */
  .layout-device .spread { flex: 1; display: flex; align-items: center; gap: 44px; margin-top: 40px; min-height: 0; }
  .layout-device .col { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
  .layout-device h1 { font-size: min(${post.size}px, 74px); }
  .layout-device .body { margin-top: 30px; max-width: none; font-size: 23px; line-height: 1.46; }
  /* The phone takes the height of the type column — both run from under the
     lockup to the footer rule — so the screen is as large as the card allows
     and is never cropped, and the type sits centred against it. */
  .layout-device .phone {
    flex: none; width: 408px; aspect-ratio: 390 / 844; border-radius: 40px;
    overflow: hidden; background: #fff;
    box-shadow: 0 40px 80px -40px rgba(12,28,18,.5), 0 0 0 1px rgba(41,45,41,.1);
  }
  .layout-device .phone img { display: block; width: 100%; height: 100%; }
  /* Teaser cards: the colour is the design. A full-bleed panel carries the
     eyebrow and the headline — it runs past the card's 96px margin so the
     colour reaches both edges — and the wordmark, copy and footer sit on cream
     around it. The panel is 600px of one brand colour: lime, orange, rose. */
  .layout-teaser .field {
    flex: none;
    min-height: 600px;
    margin: 44px 0 0;
    padding: 56px 72px 64px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    background: ${tone.bg};
    color: ${tone.ink};
    border-radius: 32px;
    box-shadow: ${SOFT};
  }
  .layout-teaser h1 { color: ${tone.ink}; }
  .layout-teaser .body { margin-top: 48px; max-width: 800px; }
  .layout-teaser .foot { margin-top: auto; }
  .dots { display: flex; align-items: center; gap: 8px; }
  .dots span { display: block; width: 12px; height: 12px; border-radius: 50%; opacity: .3; }
  .dots span:nth-child(1) { background: ${LIME}; }
  .dots span:nth-child(2) { background: ${ORANGE}; }
  .dots span:nth-child(3) { background: ${ROSE}; }
  .dots.lime span:nth-child(1), .dots.orange span:nth-child(2), .dots.rose span:nth-child(3) { opacity: 1; box-shadow: 0 0 0 1px rgba(41,45,41,.5); }
</style>
</head>
<body>
  <article class="post layout-${layout}">
    ${stripe}
    ${blobBlock}
    ${card}
  </article>
  <script>
    /* Headlines are set at the size that fills the column, not the size that
       happens to fit one machine's webfont metrics: shrink until the longest
       line clears the 888px text column. Runs again once the fonts land. */
    (() => {
      const fits = () => {
        document.querySelectorAll('.post').forEach((post) => {
          const h1 = post.querySelector('h1')
          const lines = Array.from(h1.querySelectorAll('.ln'))
          let size = parseFloat(getComputedStyle(h1).fontSize)
          const available = h1.clientWidth
          let guard = 0
          while (guard++ < 60 && lines.some((line) => line.scrollWidth > available + 1)) {
            size -= 2
            h1.style.fontSize = size + 'px'
          }
        })
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fits)
      window.addEventListener('load', fits)
    })()
  </script>
</body>
</html>
`
}

/* ---------------------------------------------------------------- carousels */
/**
 * Carousels that ask someone to start: a cover, three screenshots taken from
 * the app itself, and a closing call to action. A carousel is the one format
 * where the product can be shown rather than described, so the middle slides
 * are the app at 390 × 844, dropped into a phone frame on the brand canvas.
 *
 * The screens live in social/screens/ and are captured from the app build: see
 * the note in README.md. Change the copy here, rerun the build, and re-export
 * the slides the same way the single posts are exported.
 */
const carousels = [
  {
    id: 'car-what',
    title: 'What PetLyfe is',
    note: 'The story in six slides: what it is, why it exists, who it is for, what it does, the goal, and the waitlist. Real photos, no screens.',
    cta: 'Join the waitlist at ' + SITE,
    caption: `What PetLyfe is.

One account for a pet’s whole care: the jabs, the microchip, the files and the photo, turned into an ID card and a lost-pet poster.

It exists because paperwork fails at the worst hour. The card is in a drawer, the chip number is in a photo, and the one picture you need is somewhere in the camera roll.

It is for dogs, cats and every pet in the house, not only the one with the lead. The goal is simple: every pet has a record that is ready, and every owner knows where it is.

PetLyfe opens soon. The first 25 people on the list get PetLyfe Plus for life for R49, once. Join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetCare', 'SouthAfricanPets', 'DogsofSouthAfrica', 'CatsOfInstagram', 'PetSafety'],
    slides: [
      {
        kind: 'photo',
        eyebrow: 'PetLyfe · what it is',
        photo: 'photos/walk.jpg',
        focus: '50% 52%',
        photoAlt: 'A person in jeans and heels walking a small cream poodle on a lead along a sunny path',
        lines: ['One record.', 'Every pet.'],
        body: 'The file, the ID card, the lost-pet poster and your street, in one place.',
        alt: 'PetLyfe carousel, slide 1 of 6. A person in jeans and heels walking a small cream poodle on a lead along a sunny path. Headline: “One record. Every pet.”',
      },
      {
        kind: 'photo',
        eyebrow: 'Why it exists',
        photo: 'photos/studio-golden.webp',
        focus: '50% 32%',
        photoAlt: 'Studio portrait of a golden retriever on a blue painted backdrop, tongue out',
        lines: ['The file is', 'never the', 'problem.'],
        body: 'Paperwork fails at the worst hour. PetLyfe keeps it ready before anyone asks.',
        alt: 'PetLyfe carousel, slide 2 of 6. A studio portrait of a golden retriever on a blue backdrop. Headline: “The file is never the problem.”',
      },
      {
        kind: 'photo',
        eyebrow: 'Who it is for',
        photo: 'photos/triopets.webp',
        narrow: true,
        focus: '50% 50%',
        photoAlt: 'A collage of a cat, two dogs, a kitten and a guinea pig on white',
        lines: ['Dogs. Cats.', 'The ones', 'in between.'],
        body: 'Every pet in the house gets the same record. The cat gets a file too.',
        alt: 'PetLyfe carousel, slide 3 of 6. A collage of a cat, two dogs, a kitten and a guinea pig on white. Headline: “Dogs. Cats. The ones in between.”',
      },
      {
        kind: 'photo',
        eyebrow: 'What it does',
        photo: 'photos/collie-hug.webp',
        focus: '50% 40%',
        photoAlt: 'A girl hugging a black and white collie on an orange bench, both smiling',
        lines: ['Ready before', 'they ask.'],
        body: 'One profile makes the card, the dates and the poster. No drawer, no scrolling.',
        alt: 'PetLyfe carousel, slide 4 of 6. A girl hugging a black and white collie on an orange bench. Headline: “Ready before they ask.”',
      },
      {
        kind: 'photo',
        tone: 'forest',
        eyebrow: 'The goal',
        photo: 'photos/family.webp',
        focus: '50% 58%',
        photoAlt: 'A couple holding a baby with an apricot doodle tucked under one arm',
        lines: ['Every pet,', 'ready.'],
        body: 'One account for a pet’s whole care, built in South Africa, one street at a time.',
        alt: 'PetLyfe carousel, slide 5 of 6, on forest green. A couple holding a baby, with an apricot doodle tucked under one arm. Headline: “Every pet, ready.”',
      },
      {
        kind: 'cta',
        lines: ['Get on', 'the list.'],
        body: 'First 25 on the list get PetLyfe Plus for life for R49, once. No payment now.',
        alt: 'PetLyfe carousel, slide 6 of 6, on forest green: the logo, “Get on the list.”, the first-25 offer, and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-setup',
    title: 'Start with your pet',
    note: 'The five-slide setup: one profile, and the rest of the app fills itself in.',
    caption: `Start with your pet.

One profile — name, breed, birthday, the microchip — and the rest of the app fills itself in: the ID card, the vaccine dates, the paperwork the vet asks for.

The profile, the vaccine dates, the files. Three screens, and the setup is done. After that it is there when someone asks.

Join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetCare', 'PetApp', 'SouthAfricanPets', 'DogsofSouthAfrica', 'PetRecords'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · start here',
        lines: ['Start with', 'your pet.'],
        body: 'One profile, and every other screen fills itself in.',
        alt: 'PetLyfe carousel, slide 1 of 5. Cream background, the PetLyfe logo and the headline “Start with your pet.”',
      },
      {
        kind: 'side',
        eyebrow: 'The profile',
        screen: 'profile',
        lines: ['Everything', 'about them,', 'in one place.'],
        body: 'Name, breed, birthday, microchip — and the number to call.',
        alt: 'PetLyfe carousel, slide 2 of 5. The pet profile screen: photo, name, breed, age, home address and microchip, with the PetLyfe ID card below. Headline: “Everything about them, in one place.”',
      },
      {
        kind: 'screen',
        eyebrow: 'Vaccines',
        screen: 'vax',
        lines: ['The dates,', 'kept.'],
        body: 'What is done, what is due next, and a reminder before it comes around.',
        alt: 'PetLyfe carousel, slide 3 of 5. The vaccines screen listing rabies, the DHPP booster and kennel cough with given and due dates. Headline: “The dates, kept.”',
      },
      {
        kind: 'screen',
        tone: 'forest',
        eyebrow: 'Files',
        screen: 'files',
        lines: ['The paperwork,', 'findable.'],
        body: 'Scans and PDFs stay on the pet, not buried in a camera roll.',
        alt: 'PetLyfe carousel, slide 4 of 5, on forest green. The pet files screen with a vaccination card and adoption papers. Headline: “The paperwork, findable.”',
      },
      {
        kind: 'cta',
        lines: ['Start with', 'your pet.'],
        body: 'Everything you add stays yours.',
        alt: 'PetLyfe carousel, slide 5 of 5, on forest green: the logo, “Start with your pet.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-day',
    title: 'For the day it matters',
    note: 'Safety first: the records, the lost-pet poster and the tracking screen, shown where they live in the app.',
    caption: `For the day it matters.

Nobody opens an app on a good day. They open it at the vet’s desk, at the gate, or in the hour a dog gets out.

So it is already saved: the whole history, the microchip, the printable poster that works with no signal, and the walk on the map.

That is the point of doing it now, while the day is quiet.

Join the waitlist at ${SITE}.`,
    tags: ['PetLyfe', 'PetSafety', 'LostPet', 'PetID', 'SouthAfricanPets', 'DogsofSouthAfrica'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · for the bad day',
        lines: ['For the day', 'it matters.'],
        body: 'The vet asks for the file. The gate wants the microchip. It is already there.',
        alt: 'PetLyfe carousel, slide 1 of 5. Cream background, the PetLyfe logo and the headline “For the day it matters.”',
      },
      {
        kind: 'side',
        flip: true,
        eyebrow: 'Records',
        screen: 'wallet',
        lines: ['The whole', 'history.', ''],
        body: 'Vaccinations, treatments and weight, in order, with the date on each.',
        alt: 'PetLyfe carousel, slide 2 of 5. The health timeline screen with a deworming entry and an annual check-up. Headline: “The whole history.”',
      },
      {
        kind: 'screen',
        tone: 'forest',
        eyebrow: 'Lost-pet alert',
        screen: 'safety',
        lines: ['A poster,', 'not a panic.'],
        body: 'Made on the phone, with no signal, and printed at the corner shop.',
        alt: 'PetLyfe carousel, slide 3 of 5, on forest green. The lost-pet alert screen with a poster preview, Share on WhatsApp and Print poster. Headline: “A poster, not a panic.”',
      },
      {
        kind: 'screen',
        eyebrow: 'Tracking',
        screen: 'activity',
        lines: ['Where they', 'are.'],
        body: 'The walk so far, and the way home.',
        alt: 'PetLyfe carousel, slide 4 of 5. The tracking screen with a map of the walk, the pet card and the household log. Headline: “Where they are.”',
      },
      {
        kind: 'cta',
        lines: ['Ready before', 'you need it.'],
        body: 'Set it up on a good day.',
        alt: 'PetLyfe carousel, slide 5 of 5, on forest green: the logo, “Ready before you need it.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-street',
    title: 'Your street, not a feed',
    note: 'The neighbourhood carousel: groups, neighbour-picked services and what the month actually costs.',
    caption: `Your street, not a feed.

One group per estate, for the people a few doors away: a vet tip, the groomer who is good with anxious dogs, and neighbours who will walk the block when it matters.

No algorithm. Just the people already outside.

Join the waitlist at ${SITE} and bring your street with you.`,
    tags: ['PetLyfe', 'Neighbourhood', 'PetCommunity', 'PetCare', 'SouthAfricanPets', 'DogsofSouthAfrica'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · your street',
        lines: ['Your street,', 'not a feed.'],
        body: 'One group per estate, for the people a few doors away.',
        alt: 'PetLyfe carousel, slide 1 of 5. Cream background, the PetLyfe logo and the headline “Your street, not a feed.”',
      },
      {
        kind: 'side',
        eyebrow: 'Groups',
        screen: 'neighbourhood',
        lines: ['Ask the', 'street.'],
        body: 'A vet tip, a groomer, twenty people who will walk the block.',
        alt: 'PetLyfe carousel, slide 2 of 5. The neighbourhood screen with a group for the estate and a list of nearby groups. Headline: “Ask the street.”',
      },
      {
        kind: 'screen',
        flip: false,
        eyebrow: 'The Market',
        screen: 'market',
        lines: ['Vouched for', 'by neighbours.'],
        body: 'Groomers and walkers, reviewed by the people who actually use them.',
        alt: 'PetLyfe carousel, slide 3 of 5. The Market screen: mobile grooming from independent groomers, with a call to suggest a groomer. Headline: “Vouched for by neighbours.”',
      },
      {
        kind: 'screen',
        tone: 'forest',
        eyebrow: 'Budget',
        screen: 'budget',
        lines: ['What it costs,', 'written down.'],
        body: 'Food, vet, grooming — one running total for the month.',
        alt: 'PetLyfe carousel, slide 4 of 5, on forest green. The budget screen with expenses for December and a food plan. Headline: “What it costs, written down.”',
      },
      {
        kind: 'cta',
        lines: ['Meet the', 'street.'],
        body: 'Start with your pet at petlyfe.co.za.',
        alt: 'PetLyfe carousel, slide 5 of 5, on forest green: the logo, “Meet the street.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-friends',
    title: 'The app and Friends',
    note: 'One slide on the app, then the three Friends tabs: the timeline, the estate groups and the pet friendly places. Six slides on real screens.',
    cta: 'Start at ' + SITE,
    caption: `Come for the app. Stay for the pack.\n\nPetLyfe keeps your pet’s whole care in one place. The jabs, the microchip, the files and the photo are saved once, then the ID card, the vaccine dates and the lost-pet poster are ready when someone asks. The Today card shows the care streak, the appointments coming up and the birthday reminder.\n\nFriends is the second half: the people who understand why you planned the day around a walk.\n\nThe timeline is open to everyone with an account. Choose a Pet Friends username, then post a photo, a feeling or a place. Like with a paw, leave a comment, and see the pet events coming up.\n\nEstate groups are where the street talks. Find your group or start it, ask for a vet or a groomer, and see what is new since your last visit.\n\nPlaces finds pet friendly parks and restaurants nearby, nearest first. Read reviews and votes from other owners, then tap through to Maps.\n\nOne account for both. Free to start at ${SITE}.`,
    tags: ['PetLyfe', 'PetCommunity', 'PetParents', 'SouthAfricanPets', 'DogsofSouthAfrica', 'CatsOfInstagram'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · the app and Friends',
        lines: ['One app.', 'Their care.', 'Your people.'],
        body: 'Their whole care in one place, and the pet parents a few doors away.',
        alt: 'PetLyfe carousel, slide 1 of 6. Cream background, the PetLyfe logo and the headline “One app. Their care. Your people.”',
      },
      {
        kind: 'side',
        eyebrow: 'The app',
        screen: 'profile',
        lines: ['One profile.', 'Everything', 'follows.'],
        body: 'The jabs, the microchip, the files and the photo, saved once. The ID card, the lost-pet poster and the dates come from it.',
        alt: 'PetLyfe carousel, slide 2 of 6. The pet profile screen: Biscuit the golden retriever, breed, age, birthday, home address and microchip number, with a profile card marked 100% ready. Headline: “One profile. Everything follows.”',
      },
      {
        kind: 'screen',
        eyebrow: 'Friends · Timeline',
        screen: 'friends-timeline',
        lines: ['The whole pack,', 'one feed.'],
        body: 'Post a photo, a feeling or a place. Like with a paw and leave a comment.',
        alt: 'PetLyfe carousel, slide 3 of 6. The Friends timeline: a post box asking “What’s new, sam?”, then a post by beansdad with a “Bean Radebe is 10 mo today” card, a paw like and a comment field. Headline: “The whole pack, one feed.”',
      },
      {
        kind: 'screen',
        tone: 'forest',
        eyebrow: 'Friends · Groups',
        screen: 'friends-groups',
        lines: ['One group', 'per estate.'],
        body: 'Find your estate or start it. Neighbours share tips, questions and photos.',
        alt: 'PetLyfe carousel, slide 4 of 6, on forest green. The Groups screen: a cover photo with “Find your neighbourhood group”, an estate field, and one group, Riverbend Estate, with 3 members and a Join button. Headline: “One group per estate.”',
      },
      {
        kind: 'side',
        flip: true,
        eyebrow: 'Friends · Places',
        screen: 'friends-places',
        lines: ['Good spots,', 'near home.'],
        body: 'Pet friendly parks and restaurants, nearest first. Fees, best times and PetLyfe picks, then tap Maps.',
        alt: 'PetLyfe carousel, slide 5 of 6. The Places screen: The Wilds Nature Reserve opened at 3.4 km from home, with photos, a Maps button, free entry, a best time, a PetLyfe pick and “Would you go back?” votes. Headline: “Good spots, near home.”',
      },
      {
        kind: 'cta',
        lines: ['Come for', 'the app.', 'Stay for', 'the pack.'],
        body: 'Set up your pet’s record, then say hello in Friends. Free to start.',
        alt: 'PetLyfe carousel, slide 6 of 6, on forest green: the logo, “Come for the app. Stay for the pack.”, a line inviting owners to start free, and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-calling',
    title: 'Calling All Pet Owners',
    note: 'A sincere invitation to Friends: why to join, the timeline and the estate groups, the goal, and a closing call to action. Two real photos and two Friends screens.',
    cta: 'Join Friends at ' + SITE,
    caption: `Calling all pet owners.\n\nIf you have a pet, you already know the feeling. You want to do right by them. Some days you are not sure what that looks like.\n\nFriends is the pet community on PetLyfe. It is a place to ask the question you feel silly asking. To share the photo that made you laugh. To hear from owners a few doors away who have been there too.\n\nWhy join? Because you should not have to work it out alone. On the timeline you can post a photo, a feeling or a place, and give a paw like or leave a kind word. In your estate group you can ask for a vet or a groomer, and share what helped your pet.\n\nOur goal is simple: no owner on their own. We want a local, kind community where every pet owner can get help, and give it back. One street and one kind word at a time.\n\nIt is free to start. Set up your pet’s profile, then say hello in Friends at ${SITE}.`,
    tags: ['PetLyfe', 'PetCommunity', 'PetParents', 'SouthAfricanPets', 'DogsofSouthAfrica', 'CatsOfInstagram'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · Friends',
        lines: ['Calling all', 'pet owners.'],
        body: 'Join Friends, the pet community on PetLyfe. We saved you a place.',
        alt: 'PetLyfe carousel, slide 1 of 6. Cream background, the PetLyfe logo and the headline “Calling all pet owners.”',
      },
      {
        kind: 'photo',
        eyebrow: 'Why join',
        photo: 'photos/parkday.webp',
        focus: '50% 56%',
        photoAlt: 'A group of people sitting on the grass in a sunny park with their dogs',
        lines: ['You are not', 'the only one.'],
        body: 'Every pet owner has questions and hard days. Friends is where you say them out loud, and someone answers.',
        alt: 'PetLyfe carousel, slide 2 of 6. A group of people sitting on the grass in a sunny park with their dogs. Headline: “You are not the only one.”',
      },
      {
        kind: 'screen',
        eyebrow: 'Friends · Timeline',
        screen: 'friends-timeline',
        lines: ['Share the', 'good stuff.'],
        body: 'Post a photo, a feeling or a place. Like with a paw and leave a kind word.',
        alt: 'PetLyfe carousel, slide 3 of 6. The Friends timeline: a post box asking “What’s new, sam?”, then a post by beansdad with a “Bean Radebe is 10 mo today” card, a paw like and a comment field. Headline: “Share the good stuff.”',
      },
      {
        kind: 'screen',
        tone: 'forest',
        eyebrow: 'Friends · Groups',
        screen: 'friends-groups',
        lines: ['Neighbours', 'who get it.'],
        body: 'Join your estate group. Ask for a vet or a groomer. Share what helped your pet.',
        alt: 'PetLyfe carousel, slide 4 of 6, on forest green. The Groups screen: a cover photo with “Find your neighbourhood group”, an estate field, and one group, Riverbend Estate, with 3 members and a Join button. Headline: “Neighbours who get it.”',
      },
      {
        kind: 'photo',
        tone: 'forest',
        eyebrow: 'The goal',
        photo: 'photos/hello.webp',
        focus: '50% 50%',
        photoAlt: 'A person’s hand reaching out to a happy white dog on a couch',
        lines: ['No owner', 'on their own.'],
        body: 'That is what Friends is for. A local, kind place to ask anything about your pet, and to help the next owner too.',
        alt: 'PetLyfe carousel, slide 5 of 6, on forest green. A person’s hand reaching out to a happy white dog on a couch. Headline: “No owner on their own.”',
      },
      {
        kind: 'cta',
        lines: ['Come join', 'the pack.'],
        body: 'Set up your pet’s profile, then say hello in Friends. Free to start.',
        alt: 'PetLyfe carousel, slide 6 of 6, on forest green: the logo, “Come join the pack.”, a line inviting owners to start free in Friends, and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-vet',
    title: 'Hand over the phone',
    kind: 'Walkthrough',
    note: 'A walkthrough for the vet’s desk: the history, the scans and the date they will ask about next — three steps, numbered, on the screens that hold them.',
    caption: `The vet asks for the file.

Not “do you have the card?” The whole file: every vaccination with the date on it, the treatments, the weight they wrote down last time, the scan of the adoption papers.

It is already on the pet. Three screens, and you hand over the phone.

Join the waitlist at ${SITE}, so the next visit is easier.`,
    tags: ['PetLyfe', 'VetVisit', 'PetRecords', 'SouthAfricanPets', 'DogsofSouthAfrica'],
    steps: ['The history', 'The scans', 'Due next'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · walkthrough',
        lines: ['The vet asks', 'for the file.'],
        body: 'Three taps at the desk, instead of a phone full of screenshots.',
        alt: 'PetLyfe walkthrough, slide 1 of 5. Cream background, the PetLyfe logo and the headline “The vet asks for the file.”',
      },
      {
        kind: 'step',
        step: 1,
        eyebrow: 'Step 1 · The history',
        screen: 'wallet',
        lines: ['Everything', 'in order.'],
        body: 'Vaccinations, treatments and weight, each one with the date beside it.',
        alt: 'PetLyfe walkthrough, slide 2 of 5. The records screen with a deworming entry and an annual check-up, and a three-part step rail with step 1 marked. Headline: “Everything in order.”',
      },
      {
        kind: 'step',
        step: 2,
        eyebrow: 'Step 2 · The scans',
        screen: 'files',
        lines: ['The paper,', 'not the camera roll.'],
        body: 'The vaccination card and the adoption papers, filed on the pet and found in a second.',
        alt: 'PetLyfe walkthrough, slide 3 of 5. The pet files screen with a vaccination card and the adoption papers, and the step rail marking step 2. Headline: “The paper, not the camera roll.”',
      },
      {
        kind: 'step',
        step: 3,
        tone: 'forest',
        eyebrow: 'Step 3 · Due next',
        screen: 'vax',
        lines: ['And what is', 'due next.'],
        body: 'The date the vet will ask about, sitting under the visit you just had.',
        alt: 'PetLyfe walkthrough, slide 4 of 5, on forest green. The vaccines screen listing rabies, the DHPP booster and kennel cough with given and due dates, and the step rail marking step 3. Headline: “And what is due next.”',
      },
      {
        kind: 'cta',
        lines: ['Hand over', 'the phone.'],
        body: 'Everything they ask for, already there.',
        alt: 'PetLyfe walkthrough, slide 5 of 5, on forest green: the logo, “Hand over the phone.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-multi',
    title: 'Two pets, one account',
    kind: 'Walkthrough',
    note: 'The second pet, in three steps: the switcher, their own records, and the alert that has to know which one is missing.',
    caption: `Two pets, one account.

Adding the second one is quick: name, photo, birthday. Then nothing gets mixed up.

Two vaccine histories. Two sets of files. Two posters, each with the right face on it. The vet asks about one dog, and you are not scrolling past the other one’s records to find the answer.

Join the waitlist at ${SITE} and add the second one when PetLyfe opens.`,
    tags: ['PetLyfe', 'MultiPet', 'PetRecords', 'SouthAfricanPets', 'DogsofSouthAfrica'],
    steps: ['The switcher', 'Their dates', 'The alert'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · walkthrough',
        lines: ['Two pets.', 'One account.'],
        body: 'The second one takes a minute, and nothing gets mixed up.',
        alt: 'PetLyfe walkthrough, slide 1 of 5. Cream background, the PetLyfe logo and the headline “Two pets. One account.”',
      },
      {
        kind: 'step',
        step: 1,
        eyebrow: 'Step 1 · The switcher',
        screen: 'profile',
        lines: ['Another one,', 'same place.'],
        body: 'Name, photo, birthday — and the switcher at the top moves between them.',
        alt: 'PetLyfe walkthrough, slide 2 of 5. The pet profile screen with a photo, name, breed, age, home address and microchip, the pet switcher above it, and the step rail marking step 1. Headline: “Another one, same place.”',
      },
      {
        kind: 'step',
        step: 2,
        eyebrow: 'Step 2 · Their dates',
        screen: 'vax',
        lines: ['Two cards,', 'two sets.'],
        body: 'Two vaccine histories, so one pet’s injection never lands on the other’s record.',
        alt: 'PetLyfe walkthrough, slide 3 of 5. The vaccines screen listing rabies, the DHPP booster and kennel cough with given and due dates, and the step rail marking step 2. Headline: “Two cards, two sets.”',
      },
      {
        kind: 'step',
        step: 3,
        tone: 'forest',
        eyebrow: 'Step 3 · The alert',
        screen: 'safety',
        lines: ['The right', 'face on it.'],
        body: 'The lost-pet poster, the alert and the ID card all take the pet you have selected: name, photo, microchip.',
        alt: 'PetLyfe walkthrough, slide 4 of 5, on forest green. The lost-pet alert screen with a poster preview, Share on WhatsApp and Print poster, and the step rail marking step 3. Headline: “The right face on it.”',
      },
      {
        kind: 'cta',
        lines: ['Two pets.', 'One account.'],
        body: 'Start with the first one.',
        alt: 'PetLyfe walkthrough, slide 5 of 5, on forest green: the logo, “Two pets. One account.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-poster',
    title: 'The poster, before you need it',
    kind: 'Walkthrough',
    note: 'The lost-pet poster made on a good day: the profile it is built from, the alert itself, and the last place they were seen.',
    caption: `The poster, made before you need it.

Nobody builds a lost-pet poster calmly. It gets done at nine at night, on a phone, with a photo of the wrong shape and a number typed from memory.

Make it on a good day instead. The profile has the photo and the microchip, the alert fills in the rest, and the poster prints with no signal at all. Then it sits there, finished, until the day you hope never comes.

Join the waitlist at ${SITE}, on a good day.`,
    tags: ['PetLyfe', 'LostPet', 'PetSafety', 'PetID', 'DogsofSouthAfrica'],
    steps: ['The profile', 'The poster', 'Where they were'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · walkthrough',
        lines: ['The poster,', 'before you', 'need it.'],
        body: 'Photo, microchip and a number to call — filled in from the profile.',
        alt: 'PetLyfe walkthrough, slide 1 of 5. Cream background, the PetLyfe logo and the headline “The poster, before you need it.”',
      },
      {
        kind: 'step',
        step: 1,
        eyebrow: 'Step 1 · The profile',
        screen: 'profile',
        lines: ['The photo', 'and the chip.'],
        body: 'The poster is built from the profile: name, photo, microchip, the number to call.',
        alt: 'PetLyfe walkthrough, slide 2 of 5. The pet profile screen with a photo, name, breed, age, home address and microchip, and the step rail marking step 1. Headline: “The photo and the chip.”',
      },
      {
        kind: 'step',
        step: 2,
        eyebrow: 'Step 2 · The poster',
        screen: 'safety',
        lines: ['The poster,', 'filled in.'],
        body: 'One screen: preview it, send it on WhatsApp, or print it as a PDF.',
        alt: 'PetLyfe walkthrough, slide 3 of 5. The lost-pet alert screen with a poster preview, Share on WhatsApp and Print poster, and the step rail marking step 2. Headline: “The poster, filled in.”',
      },
      {
        kind: 'step',
        step: 3,
        tone: 'forest',
        eyebrow: 'Step 3 · Where they were',
        screen: 'activity',
        lines: ['And where', 'they last were.'],
        body: 'The walk on the map, and the log the household keeps, in one place.',
        alt: 'PetLyfe walkthrough, slide 4 of 5, on forest green. The tracking screen with a map of the walk, the pet card and the household log, and the step rail marking step 3. Headline: “And where they last were.”',
      },
      {
        kind: 'cta',
        lines: ['Printed before', 'you need it.'],
        body: 'Set it up while everything is fine.',
        alt: 'PetLyfe walkthrough, slide 5 of 5, on forest green: the logo, “Printed before you need it.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-track',
    title: 'The waitlist, in three steps',
    kind: 'Walkthrough',
    note: 'The tracker has no price yet, so the shop is a waitlist: the device, the colour and the email, and the confirmation — nothing charged at any point.',
    caption: `The tracker, before it goes on sale.

There is no price yet, so there is nothing to buy. The waitlist asks for two things: the collar colour you want, and an email to tell you when it launches in March.

No payment and no card details. Delivery details come when the price is set, and live tracking switches on only when you activate the tracker in the app. Your colour and email simply go on the waitlist.

Join the waitlist at ${SITE}/tracker.`,
    tags: ['PetLyfe', 'PetTracker', 'GPSCollar', 'PetSafety', 'DogsofSouthAfrica'],
    steps: ['The device', 'Colour + email', 'On the list'],
    slides: [
      {
        kind: 'cover',
        eyebrow: 'PetLyfe · walkthrough',
        lines: ['Join the', 'waitlist.'],
        body: 'A colour and an email. Nothing charged, and no card details asked for.',
        alt: 'PetLyfe walkthrough, slide 1 of 5. Cream background, the PetLyfe logo and the headline “Join the waitlist.”',
      },
      {
        kind: 'step',
        step: 1,
        eyebrow: 'Step 1 · The device',
        screen: 'shop',
        lines: ['The tracker,', 'up close.'],
        body: 'A 4G GPS tracker that clips to the collar and pairs with the app for location and routes.',
        alt: 'PetLyfe walkthrough, slide 2 of 5. The shop screen showing the lime 4G tracker with its charging cable and an “In development” tag, and the step rail marking step 1. Headline: “The tracker, up close.”',
      },
      {
        kind: 'step',
        step: 2,
        eyebrow: 'Step 2 · Colour and email',
        screen: 'shop-waitlist',
        lines: ['Pick the', 'collar colour.'],
        body: 'Still no price: the waitlist takes a colour and an email, and nothing else.',
        alt: 'PetLyfe walkthrough, slide 3 of 5. The shop screen with the price set before launch, six collar colours with lime picked, the email field and Join the waitlist, and the step rail marking step 2. Headline: “Pick the collar colour.”',
      },
      {
        kind: 'step',
        step: 3,
        tone: 'forest',
        eyebrow: 'Step 3 · On the list',
        screen: 'shop-joined',
        lines: ['And that', 'is it.'],
        body: 'Your colour is saved on this device, nothing is charged, and the launch email comes in March.',
        alt: 'PetLyfe walkthrough, slide 4 of 5, on forest green. The shop screen confirming the lime tracker waitlist entry and the email the launch note will go to, with the step rail marking step 3. Headline: “And that is it.”',
      },
      {
        kind: 'cta',
        lines: ['Launching', 'in March.'],
        body: 'Join it while it is still a waitlist.',
        alt: 'PetLyfe walkthrough, slide 5 of 5, on forest green: the logo, “Launching in March.” and petlyfe.co.za.',
      },
    ],
  },
  {
    id: 'car-claims',
    title: 'Why claims get rejected',
    note: 'The save-this set: one reason a claim fails, the four things insurers ask for, and the checklist inside PetLyfe. Seven slides on real dog photos.',
    cta: 'Join the waitlist at ' + SITE,
    caption: `Let’s talk insurance.

When your pet is sick, you tap your card, take the slip and go home. Two weeks later the claim comes back declined, and it is not always about your policy. One missing document can be enough.

Save this. Before you pay the vet, ask for:

1. An itemized invoice. Every consultation, injection, scan and tablet, line by line, with the vet’s SAVC registration number.
2. The clinical or SOAP notes, with the exact date the symptoms started. That is how the insurer checks it is not a pre-existing condition.
3. Pre-authorisation for a surgery, an X-ray or a scan, and a script or a dispensing label for take-home medicine.
4. The date your claim window closes. Each insurer sets its own deadline, so check your policy. Miss it and you lose the money.

PetLyfe keeps the checklist in one place: what to ask reception before you pay, what is still missing, how many days are left, and one packet to send.

PetLyfe opens soon. Join the waitlist at ${SITE}. The link is in our bio.`,
    tags: [
      'PetLyfe',
      'PetInsurance',
      'InsuranceClaims',
      'PetCare',
      'SouthAfricanPets',
      'DogsofSouthAfrica',
    ],
    slides: [
      {
        kind: 'photo',
        overlay: true,
        eyebrow: 'PetLyfe · insurance claims',
        photo: 'photos/claim-tablet.jpg',
        focus: '45% 38%',
        photoAlt: 'A woman on a blue sofa, smiling at a tablet beside her golden retriever',
        lines: ['Let’s talk', 'insurance.'],
        body: 'A rejected claim is not always about your policy. A missing document can be enough.',
        alt: 'PetLyfe carousel, slide 1 of 7. A woman on a blue sofa beside her golden retriever, at a tablet. Headline on the photo: “Let’s talk insurance.” Line under it: a rejected claim is not always about your policy; a missing document can be enough.',
      },
      {
        kind: 'photo',
        tone: 'forest',
        eyebrow: 'The problem',
        photo: 'photos/claim-cat.jpg',
        focus: '64% 66%',
        zoom: 1.12,
        photoAlt: 'A woman lying beside her ginger cat, which rests its head on a yellow blanket',
        lines: ['Two weeks', 'later: declined.'],
        body: 'Your pet is sick, so you are stressed. You tap your card, take the slip and go home. Then the claim is refused.',
        alt: 'PetLyfe carousel, slide 2 of 7, on forest green. A woman and her ginger cat resting on a yellow blanket at home. Headline: “Two weeks later: declined.”',
      },
      {
        kind: 'photo',
        eyebrow: 'Missing piece 1 of 4',
        photo: 'photos/claim-planner.jpg',
        focus: '50% 14%',
        photoAlt: 'A woman in a blue shirt with her French bulldog, a notebook and pen in front of her',
        lines: ['An itemized', 'vet invoice.'],
        body: 'A card machine slip will not work. The insurer needs every consultation, injection, scan and tablet, line by line, plus the vet’s SAVC number.',
        alt: 'PetLyfe carousel, slide 3 of 7. A woman in a blue shirt writing in a notebook, her French bulldog beside her. Headline: “An itemized vet invoice.” Body copy says a card slip will not work, and the insurer needs every item line by line with the vet’s SAVC number.',
      },
      {
        kind: 'photo',
        eyebrow: 'Missing piece 2 of 4',
        photo: 'photos/claim-beagle.jpg',
        focus: '42% 42%',
        photoAlt: 'A smiling man in a white t-shirt with his hand on his beagle',
        lines: ['Clinical', 'or SOAP', 'notes.'],
        body: 'The vet’s own examination notes, and the exact date the symptoms started. That is how the insurer checks it is not pre-existing.',
        alt: 'PetLyfe carousel, slide 4 of 7. A smiling man in a white t-shirt with his hand on his beagle at home. Headline: “Clinical or SOAP notes.” Body copy says the insurer wants the vet’s own notes and the date the symptoms started.',
      },
      {
        kind: 'photo',
        eyebrow: 'Missing piece 3 of 4',
        photo: 'photos/claim-tablet.jpg',
        focus: '32% 32%',
        zoom: 1.45,
        flip: true,
        photoAlt: 'A close view of the woman at her tablet, her golden retriever beside her',
        lines: ['Pre-auth', 'and a script.'],
        body: 'Surgery, X-rays and scans often need pre-authorisation. Take-home medicine needs a script or a dispensing label.',
        alt: 'PetLyfe carousel, slide 5 of 7. A woman on a blue sofa with her golden retriever and a tablet on the table. Headline: “Pre-auth and a script.” Body copy says big procedures often need pre-authorisation and take-home medicine needs a script.',
      },
      {
        kind: 'photo',
        eyebrow: 'Missing piece 4 of 4',
        photo: 'photos/claim-beagle.jpg',
        focus: '42% 46%',
        zoom: 1.25,
        flip: true,
        narrow: true,
        photoAlt: 'A close view of the beagle with its tongue out, its owner behind it',
        lines: ['Check your', 'claim deadline.'],
        body: 'Chasing a busy clinic for paper weeks later is hard. Let the window close and the money is gone.',
        alt: 'PetLyfe carousel, slide 6 of 7. A smiling man beside his beagle with its tongue out. Headline: “Check your claim deadline.” Body copy says chasing a clinic weeks later is hard, and a closed window means losing the money.',
      },
      {
        kind: 'list',
        eyebrow: 'In PetLyfe, before launch',
        photo: 'photos/claim-planner.jpg',
        focus: '50% 76%',
        zoom: 1.2,
        photoAlt: 'A hand writing a list in a notebook, a French bulldog beside it',
        lines: ['Nothing', 'missing.'],
        body: 'The Insurance-Ready Claim Checklist, a sneak peek at what opens soon:',
        ticks: [
          'Says what to ask reception before you pay',
          'Flags missing notes, scripts and pre-auths',
          'Counts down your claim deadline',
          'Bundles it into one packet to send',
        ],
        alt: 'PetLyfe carousel, slide 7 of 7. A hand writing a list in a notebook beside a French bulldog. Headline: “Nothing missing.” Four ticks: what to ask reception before you pay, missing notes and scripts flagged, the claim deadline counted down, and one packet to send.',
      },
    ],
  },
]

const PAD2 = (n) => String(n).padStart(2, '0')

function slideHtml(car, slide, index) {
  const onForest = slide.tone === 'forest' || slide.kind === 'cta'
  /* Overlay slides put the type on the picture, so the type turns cream and
     the accent goes lime. A dark fade under the words keeps them readable. */
  const onPhoto = Boolean(slide.overlay) && slide.kind === 'photo'
  const bg = onForest ? FOREST : CREAM
  const ink = onForest || onPhoto ? CREAM : INK
  const bodyInk = onForest ? SOFT_ON_FOREST : onPhoto ? 'rgba(247,247,242,.94)' : MUTE
  const accent = onForest || onPhoto ? LIME : FOREST
  const rule = onForest ? 'rgba(247,247,242,.22)' : onPhoto ? 'rgba(247,247,242,.3)' : 'rgba(41,45,41,.14)'
  const count = PAD2(index + 1)
  const total = PAD2(car.slides.length)
  const ctaLine = car.cta || 'Start at ' + SITE
  const dots = `<div class="dots" aria-hidden="true">${car.slides
    .map((_, i) => `<span${i === index ? ' class="on"' : ''}></span>`)
    .join('')}</div>`
  const series = seriesOfCar(car)
  const seriesStamp = `<span class="series" style="background:${series.bg};color:${series.ink}"><span>${series.title}</span></span>`
  const top = `<div class="top">${logo(52, onForest || onPhoto ? CREAM : FOREST)}<div class="stamps">${seriesStamp}<span class="counter"><span>${count} / ${total}</span></span></div></div>`
  /* Soft blurred colour circles behind the type. */
  const blobs = onForest
    ? ['rgba(200,243,154,.24)', 'rgba(242,138,60,.16)', 'rgba(247,247,242,.12)']
    : ['rgba(200,243,154,.85)', 'rgba(232,169,176,.72)', 'rgba(242,138,60,.3)']
  const blobBlock = `<div class="blobs" aria-hidden="true"><span class="blob a" style="background:${blobs[0]}"></span><span class="blob b" style="background:${blobs[1]}"></span><span class="blob c" style="background:${blobs[2]}"></span></div>`
  const head = `<h1>${(slide.lines || []).filter(Boolean).map((line) => `<span class="ln">${line}</span>`).join('')}</h1>`
  /* A walkthrough slide carries the three stages of the task, with the one you
     are on picked out in the accent. It replaces the footer, so the phone keeps
     the height the screen slides give it. */
  const rail =
    slide.kind === 'step'
      ? `<div class="steps">${car.steps
          .map((label, i) => {
            const n = i + 1
            const state = n === slide.step ? ' on' : n < slide.step ? ' done' : ''
            return `<span class="step${state}"><b>${PAD2(n)}</b>${label}</span>`
          })
          .join('')}</div>`
      : ''
  const eyebrow = slide.eyebrow ? `<p class="eyebrow">${slide.eyebrow}</p>` : ''
  const body = slide.body ? `<p class="body">${slide.body}</p>` : ''
  /* A list slide carries the checklist itself, one tick per line. */
  const ticks = slide.ticks
    ? `<ul class="ticks">${slide.ticks.map((item) => `<li>${item}</li>`).join('')}</ul>`
    : ''
  const phone = `<div class="phone"><img src="../screens/${slide.screen}.png" alt="${escapeAttr(slide.alt || '')}"></div>`
  const photo = `<div class="media${slide.fit === 'contain' ? ' contain' : ''}${slide.narrow ? ' narrow' : ''}${slide.flip ? ' flip' : ''}"><img src="../${slide.photo}" alt="${escapeAttr(slide.photoAlt || '')}" style="object-position:${slide.focus || '50% 50%'}${slide.zoom ? `;--zoom:${slide.zoom}` : ''}"></div>`

  const main =
    slide.kind === 'cover'
      ? `${top}<div class="stack">${eyebrow}${head}${body}</div><div class="foot">${dots}<span class="site">${ctaLine}</span></div>`
      : slide.kind === 'cta'
        ? `${seriesStamp.replace('class="series"', 'class="series cta-stamp"')}<div class="cta">${logo(76, CREAM)}${head}${body}<p class="url">${SITE}</p></div><div class="foot">${dots}<span class="site">${ctaLine}</span></div>`
        : slide.kind === 'step'
          ? `${top}<div class="stack">${eyebrow}${head}${body}${rail}</div>${phone}`
          : slide.kind === 'side'
            ? `${top}<div class="side${slide.flip ? ' flip' : ''}"><div class="col">${eyebrow}${head}${body}</div>${phone}</div><div class="foot">${dots}<span class="site">${ctaLine}</span></div>`
            : slide.kind === 'photo'
              ? `${top}${photo}<div class="stack">${eyebrow}${head}${body}</div><div class="foot">${dots}<span class="site">${ctaLine}</span></div>`
              : slide.kind === 'list'
                ? `${top}${photo}<div class="stack">${eyebrow}${head}${body}${ticks}</div><div class="foot">${dots}<span class="site">${ctaLine}</span></div>`
                : `${top}<div class="stack">${eyebrow}${head}${body}</div>${phone}<div class="foot">${dots}<span class="site">${ctaLine}</span></div>`

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>PetLyfe — ${car.title} — slide ${count}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${FONTS}" rel="stylesheet">
<style>
  html, body { margin: 0; padding: 0; background: ${bg}; }
  * { box-sizing: border-box; }
  .slide {
    position: relative; width: 1080px; height: 1350px; overflow: hidden;
    background: ${bg}; color: ${ink}; font-family: ${BODY_FONT};
    display: flex; flex-direction: column; padding: 84px 96px 58px;
    -webkit-font-smoothing: antialiased;
  }
  .stripe { position: absolute; top: 0; left: 0; right: 0; height: 10px; display: flex; }
  .stripe span:nth-child(1) { width: 62%; background: ${LIME}; }
  .stripe span:nth-child(2) { width: 20%; background: ${ORANGE}; }
  .stripe span:nth-child(3) { width: 18%; background: ${ROSE}; }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .logo { display: block; }
  .stripe { z-index: 4; }
  .slide > *:not(.blobs):not(.stripe) { position: relative; z-index: 1; }
  .blobs { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
  .blob { position: absolute; border-radius: 50%; filter: blur(72px); }
  .blob.a { width: 540px; height: 540px; left: -180px; bottom: -170px; }
  .blob.b { width: 470px; height: 470px; right: -160px; top: -140px; }
  .blob.c { width: 330px; height: 330px; right: -120px; bottom: 90px; }
  .stamps { display: flex; align-items: center; gap: 12px; }
  /* Tilted round series stamp, matching the post stamps. */
  .series {
    position: relative; flex: none; width: 112px; height: 112px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px;
    transform: rotate(6deg);
    font-size: 14px; font-weight: 800; line-height: 1.16; letter-spacing: .12em; text-transform: uppercase;
    box-shadow: 0 12px 26px -18px rgba(20,30,20,.45);
  }
  .series::after { content: ''; position: absolute; inset: 8px; border-radius: 50%; border: 1.5px dashed currentColor; opacity: .42; }
  .series span { display: block; max-width: 82px; text-wrap: balance; }
  .slide.slide-cta > .series.cta-stamp { position: absolute; top: 56px; right: 64px; }
  /* Tilted round stamp for the slide number. */
  .counter {
    position: relative; flex: none; width: 112px; height: 112px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; text-align: center;
    transform: rotate(-8deg); margin: -24px -8px -24px 0;
    font-size: 16px; font-weight: 800; letter-spacing: .14em; font-variant-numeric: tabular-nums;
    color: ${FOREST}; background: rgba(247,247,242,.9);
    box-shadow: 0 12px 26px -18px rgba(20,30,20,.45);
  }
  .counter::after { content: ''; position: absolute; inset: 8px; border-radius: 50%; border: 1.5px dashed currentColor; opacity: .42; }
  .counter span { display: block; text-wrap: balance; }
  .eyebrow {
    display: flex; align-items: center; gap: 14px; margin: 0 0 26px;
    font-size: 19px; font-weight: 800; letter-spacing: .2em; text-transform: uppercase; color: ${accent};
  }
  .eyebrow::before { content: ''; width: 26px; height: 4px; flex: none; background: ${accent}; }
  h1 { margin: 0; font-family: ${HEAD_FONT}; font-weight: 800; letter-spacing: -.045em; line-height: .94; }
  h1 .ln { display: block; white-space: nowrap; }
  .body { margin: 26px 0 0; font-size: 27px; font-weight: 500; line-height: 1.46; letter-spacing: -.005em; color: ${bodyInk}; max-width: 700px; }
  .foot { margin-top: auto; padding-top: 24px; border-top: 1px solid ${rule}; display: flex; align-items: center; justify-content: space-between; }
  .dots { display: flex; gap: 9px; }
  .dots span { width: 9px; height: 9px; border-radius: 50%; background: ${onForest ? 'rgba(247,247,242,.3)' : 'rgba(41,45,41,.18)'}; }
  .dots span.on { background: ${accent}; }
  .site { font-size: 16px; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; color: ${onForest ? SOFT_ON_FOREST : MUTE}; }
  .phone {
    flex: none; border-radius: 34px; overflow: hidden; background: #fff;
    box-shadow: 0 46px 90px -46px rgba(12,28,18,.6), 0 0 0 1px rgba(41,45,41,.12);
  }
  .phone img { display: block; width: 100%; height: auto; }
  /* cover: the type sits on the bottom edge, the paw trail in the space above it */
  .stack { margin-top: auto; }
  .slide-cover h1 { font-size: 96px; }
  /* screen: type at the top, the phone under it, cropped by nothing */
  .slide-screen .stack { margin-top: 44px; }
  .slide-screen h1 { font-size: 66px; }
  .slide-screen .body { font-size: 24px; }
  /* 386px wide is the widest phone that still clears the card's bottom edge:
     844/390 of 386 is 835px of screen, which leaves the footer rule visible. */
  .slide-screen .phone { width: 386px; align-self: center; margin: auto auto 0; }
  /* the counter in the corner already says where you are, so a screen slide
     gives its footer height to the phone instead */
  .slide-screen .foot { display: none; }
  /* step: a walkthrough slide. The type and a three-stage rail sit above the
     phone, which steps down in width so the rail never has to crowd it. */
  .slide-step .stack { margin-top: 40px; }
  .slide-step h1 { font-size: 60px; }
  .slide-step .body { margin-top: 22px; font-size: 22px; max-width: 640px; }
  .slide-step .phone { width: 344px; align-self: center; margin: auto auto 0; }
  .steps { display: flex; gap: 14px; margin-top: 30px; }
  .steps .step {
    flex: 1; padding-top: 13px; border-top: 3px solid ${rule};
    font-size: 14px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase;
    color: ${onForest ? 'rgba(216,228,208,.62)' : 'rgba(78,85,75,.66)'};
  }
  .steps .step b { margin-right: 9px; font-variant-numeric: tabular-nums; }
  .steps .step.done { border-color: ${onForest ? 'rgba(200,243,154,.4)' : 'rgba(20,92,66,.32)'}; }
  .steps .step.on { border-color: ${accent}; color: ${ink}; }
  /* photo: a real picture above the type, framed on the same soft shape as the
     photo posts. The type sits under it, so a face is never covered. */
  /* The picture takes the height the type does not need, so the card has no
     empty band under the copy. */
  .slide-photo .media { flex: 1; min-height: 460px; margin-top: 34px; border-radius: 440px 440px 36px 36px; overflow: hidden; background: ${INK}; box-shadow: 0 1px 2px rgba(20,30,20,.05), 0 18px 34px -26px rgba(20,30,20,.45), 0 4px 10px -8px rgba(20,30,20,.12); }
  .slide-photo .media img { display: block; width: 100%; height: 100%; object-fit: cover; transform: scale(var(--zoom, 1)); }
  /* A flip and a zoom let one picture come back later in the set without
     looking like the same slide again. */
  .media.flip img { transform: scaleX(-1) scale(var(--zoom, 1)); }
  .slide-photo .media.contain { background: #fff; }
  .slide-photo .media.contain img { object-fit: contain; }
  .slide-photo .media.narrow { width: 640px; align-self: center; background: #fff; }
  .slide-photo .stack { margin-top: 32px; }
  .slide-photo h1 { font-size: 68px; }
  .slide-photo .body { font-size: 24px; margin-top: 20px; max-width: 780px; }
  .slide-photo .foot { margin-top: 30px; }
  /* overlay: the picture fills the card and the type sits on it. A dark fade
     runs under the words, so the line stays clear on any photo. */
  .slide-photo.overlay .media { position: absolute; inset: 0; flex: none; min-height: 0; margin: 0; border-radius: 0; box-shadow: none; }
  .slide-photo.overlay .media::after {
    content: ''; position: absolute; inset: 0;
    background: linear-gradient(180deg, rgba(10,22,15,.74) 0%, rgba(10,22,15,.2) 24%, rgba(10,22,15,.7) 66%, rgba(10,22,15,.94) 100%);
  }
  .slide-photo.overlay .top, .slide-photo.overlay .stack, .slide-photo.overlay .foot { position: relative; z-index: 2; }
  .slide-photo.overlay .stack { margin-top: auto; }
  .slide-photo.overlay h1 { font-size: 100px; }
  .slide-photo.overlay .body { font-size: 27px; max-width: 780px; margin-top: 26px; }
  .slide-photo.overlay .eyebrow { color: ${LIME}; }
  .slide-photo.overlay .site, .slide-photo.overlay .dots span { color: rgba(247,247,242,.85); }
  .slide-photo.overlay .dots span { background: rgba(247,247,242,.35); }
  .slide-photo.overlay .dots span.on { background: ${LIME}; }
  /* list: a save-this slide. The picture is shorter, so the checklist under it
     fits without squeezing either one. */
  .slide-list .media { flex: 1; min-height: 372px; margin-top: 24px; border-radius: 440px 440px 36px 36px; overflow: hidden; background: ${INK}; box-shadow: 0 1px 2px rgba(20,30,20,.05), 0 18px 34px -26px rgba(20,30,20,.45), 0 4px 10px -8px rgba(20,30,20,.12); }
  .slide-list .media img { display: block; width: 100%; height: 100%; object-fit: cover; transform: scale(var(--zoom, 1)); }
  .slide-list .stack { margin-top: 26px; }
  .slide-list h1 { font-size: 58px; }
  .slide-list .body { margin-top: 16px; font-size: 21px; line-height: 1.4; max-width: 760px; }
  .slide-list .ticks { margin: 18px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
  .slide-list .ticks li { position: relative; padding-left: 36px; font-size: 21px; font-weight: 600; line-height: 1.3; }
  .slide-list .ticks li::before { content: '✓'; position: absolute; left: 0; top: -1px; font-size: 22px; font-weight: 800; color: ${accent}; }
  .slide-list .foot { margin-top: 22px; }
  /* side: the phone runs the height of the card beside the type */
  .slide-side .side { display: flex; align-items: flex-end; gap: 30px; margin-top: auto; }
  .slide-side .col { width: 402px; flex: none; }
  .slide-side h1 { font-size: 62px; }
  .slide-side .body { font-size: 24px; }
  .slide-side .phone { width: 420px; margin-left: auto; }
  .slide-side .side.flip { flex-direction: row-reverse; }
  .slide-side .side.flip .col { margin-right: auto; }
  .slide-side .side.flip .phone { margin-left: 0; }
  .slide-side .foot { margin-top: 30px; }
  /* cta: the mark and one instruction, centred */
  .slide-cta { justify-content: center; align-items: center; text-align: center; }
  .slide-cta .cta { display: flex; flex-direction: column; align-items: center; margin: auto 0; }
  .slide-cta h1 { font-size: 84px; margin-top: 56px; }
  .slide-cta .body { margin-top: 30px; max-width: 620px; }
  .slide-cta .url {
    margin: 34px 0 0; font-size: 22px; font-weight: 800; letter-spacing: .18em;
    text-transform: uppercase; color: ${LIME};
  }
  .slide.slide-cta > .foot { position: absolute; left: 96px; right: 96px; bottom: 58px; }
</style>
</head>
<body>
  <article class="slide slide-${slide.kind}${onPhoto ? ' overlay' : ''}">
    <div class="stripe" aria-hidden="true"><span></span><span></span><span></span></div>
    ${blobBlock}
    ${main}
  </article>
  <script>
    (() => {
      const fits = () => {
        document.querySelectorAll('.slide h1').forEach((h1) => {
          const lines = Array.from(h1.querySelectorAll('.ln'))
          let size = parseFloat(getComputedStyle(h1).fontSize)
          const available = h1.clientWidth
          let guard = 0
          while (guard++ < 60 && lines.some((line) => line.scrollWidth > available + 1)) {
            size -= 2
            h1.style.fontSize = size + 'px'
          }
        })
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fits)
      window.addEventListener('load', fits)
    })()
  </script>
</body>
</html>
`
}

/* ------------------------------------------------------------------ calendar */

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MON_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** Tuesdays and Fridays, the two feed slots of a week, first eight of a month. */
const slotsFor = (year, month) => {
  const dates = []
  for (let day = 1; day <= 31; day += 1) {
    const date = new Date(Date.UTC(year, month, day))
    if (date.getUTCMonth() !== month) break
    const weekday = date.getUTCDay()
    if (weekday === 2 || weekday === 5) dates.push(date)
  }
  return dates.slice(0, 8)
}

const prettyDate = (date) =>
  `${DOW[date.getUTCDay()]} ${date.getUTCDate()} ${MON[date.getUTCMonth()]}`

/**
 * Ten months, two posts a week. Slots that name a built post link to it; the
 * rest are the ideas still to write, so the plan holds together after the
 * designed set runs out in September.
 */
const calendarMonths = [
  {
    year: 2026,
    month: 11,
    theme: 'Launch week. Three intro cards, one a day from Tuesday, then the first photo card, the first question and the Christmas one.',
    dates: [15, 16, 17, 18, 22, 25],
    slots: ['n-01-meet', 'n-02-file', 'n-03-care', 'p-01-walk', 't-01-meet', 'p-10-christmas'],
  },
  {
    year: 2027,
    month: 0,
    theme: 'New year, same dog. Three pictures this month, each with a different composition, so the grid never looks like a template.',
    dates: [1, 12, 22, 26],
    slots: ['p-06-corgi', 'p-07-hello', 'p-08-belly', 'd-01-nose'],
  },
  {
    year: 2027,
    month: 1,
    theme: 'Three questions, two facts and three photo stories: why we chose them, how life changed, and what breed they are.',
    slots: [
      't-02-choose',
      'p-09-trio',
      'd-02-eyelids',
      't-03-changed',
      'p-02-street',
      'd-03-paws',
      't-04-breed',
      'p-03-name',
    ],
  },
  {
    year: 2027,
    month: 2,
    theme: 'Names, quirks and lessons: three questions, three facts and two photo stories, with the camera-roll photo every pet needs.',
    slots: [
      't-05-name',
      'd-04-born',
      'p-11-family',
      't-06-quirk',
      'd-05-taste',
      'p-04-photo',
      't-07-taught',
      'd-06-faces',
    ],
  },
  {
    year: 2027,
    month: 3,
    theme: 'Autumn, and the fullest month of pictures: five photo stories, from the small dog to the park crowd, between two facts and one question.',
    slots: [
      'p-05-face',
      'd-07-dream',
      't-08-goodest',
      'p-12-small',
      'd-08-whiskers',
      'p-13-park',
      'p-15-intro',
      'p-19-brush',
    ],
  },
  {
    year: 2027,
    month: 4,
    theme: 'Winter. The cold walk, the strut, the second human and the half hour that belongs to you, around the tracker waitlist and the next vaccination date.',
    slots: [
      'p-20-cold',
      { track: 'Product', title: 'The tracker waitlist is still open.' },
      'p-16-strut',
      { track: 'Did you know', title: 'Most dogs can learn around 165 words.' },
      'p-17-second',
      { track: 'Product', title: 'The next vaccination date, before it arrives.' },
      'p-14-space',
      'p-18-walkforyou',
    ],
  },
  {
    year: 2027,
    month: 5,
    theme: 'Midwinter. Small jobs, big trust, quiet afternoons and one question, with the last ideas to write before spring.',
    slots: [
      'p-21-nails',
      { track: 'Product', title: 'One place for the whole file: records, jabs, the ID card.' },
      'p-22-teeth',
      't-09-heard',
      'p-23-hands',
      { track: 'Season', title: 'Midwinter: the dry skin, the warm spot, the short walk.' },
      'p-24-puppy',
      { track: 'Product', title: 'The vet\u2019s number, saved once, there when you need it.' },
    ],
  },
  {
    year: 2027,
    month: 6,
    theme: 'Portraits. Four faces, each framed differently, between the questions still to answer.',
    slots: [
      'p-25-studio',
      { track: 'Product', title: 'The whole history in one place: weights, jabs, the vet notes.' },
      'p-26-corgi',
      { track: 'Tell us', title: 'Which one photo would you save if the phone died?' },
      'p-27-collie',
      { track: 'Season', title: 'Spring is coming: the coat, the ticks, the first long walk.' },
      'p-28-apricot',
      { track: 'Tell us', title: 'Show us the sleeping position. All of them.' },
    ],
  },
  {
    year: 2027,
    month: 7,
    theme: 'The last of the pictures: a puppy who outgrew the bowl, one half in, one dressed for the weather, and a seasonal note.',
    slots: [
      'p-29-bowl',
      { track: 'Season', title: 'The last cold mornings, and the first warm ones.' },
      'p-30-peek',
      'p-31-teal',
    ],
  },
  {
    year: 2027,
    month: 8,
    theme: 'Spring. Four faces, one question and two product notes, as the days get longer.',
    slots: [
      'p-33-vizsla',
      { track: 'Product', title: 'A lost-pet poster in two minutes, not two hours.' },
      'p-32-bench',
      { track: 'Tell us', title: 'What is the strangest thing they are afraid of?' },
      'p-34-crate',
      { track: 'Season', title: 'Spring: the shedding, the ticks, the first swim.' },
      'p-35-highfive',
      { track: 'Product', title: 'Weight, written down once a month, tells you more than memory.' },
    ],
  },
]

const TEXT_LAYOUTS = ['low', 'high', 'split']
const PHOTO_LAYOUTS = ['photo-top', 'photo-bottom', 'photo-inset']

/**
 * Walks the calendar in posting order and deals out the layouts in turn, so two
 * cards that sit next to each other in the feed never share a composition.
 */
const LAYOUTS = (() => {
  const map = new Map()
  let text = 0
  let photo = 0
  for (const month of calendarMonths) {
    for (const slot of month.slots) {
      if (typeof slot !== 'string') continue
      const post = posts.find((item) => item.id === slot)
      if (!post) continue
      /* The teasers are in the calendar too, but they keep the one composition
         they were drawn for and must not take a turn in the rotation. */
      if (post.teaser) {
        map.set(post.id, 'teaser')
        continue
      }
      /* The intro set keeps the compositions it was drawn for. It sits in the
         calendar but must not take a turn, or every card after it would shift. */
      if (post.track === 'intro') continue
      /* A post that shows a screen still takes a turn in the rotation, so the
         cards around it keep the layouts they were dealt, but it renders as
         the device composition instead. */
      const dealt = post.photo
        ? PHOTO_LAYOUTS[photo++ % PHOTO_LAYOUTS.length]
        : TEXT_LAYOUTS[text++ % TEXT_LAYOUTS.length]
      map.set(post.id, post.screen ? 'device' : dealt)
    }
  }
  return map
})()

const layoutOf = (post) =>
  post.teaser
    ? 'teaser'
    : post.layout || LAYOUTS.get(post.id) || (post.screen ? 'device' : post.photo ? 'photo-top' : 'low')

const monthName = (entry) => `${MON_FULL[entry.month]} ${entry.year}`

const calendarRows = (entry) => {
  const dates = entry.dates
    ? entry.dates.map((day) => new Date(Date.UTC(entry.year, entry.month, day)))
    : slotsFor(entry.year, entry.month)
  return entry.slots.map((slot, index) => {
    const date = dates[index]
    if (typeof slot === 'string') {
      const post = posts.find((item) => item.id === slot)
      return {
        date,
        track: TRACKS[post.track].title,
        title: `${postNumber(post)} · ${post.lines.join(' ').replace(/<[^>]+>/g, '')}`,
        post,
        status: 'Designed',
      }
    }
    return { date, track: slot.track, title: slot.title, post: null, status: 'To write' }
  })
}

/* A month reads as weeks: every post in a Monday–Sunday week gets its own small
   table, so the plan can be followed a week at a time. */
const weekStart = (date) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d
}

const weekRange = (start) => {
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 6)
  return start.getUTCMonth() === end.getUTCMonth()
    ? `${start.getUTCDate()}–${end.getUTCDate()} ${MON[end.getUTCMonth()]}`
    : `${start.getUTCDate()} ${MON[start.getUTCMonth()]} – ${end.getUTCDate()} ${MON[end.getUTCMonth()]}`
}

const weekGroups = (rows) => {
  const groups = []
  for (const row of rows) {
    const start = weekStart(row.date)
    const key = start.toISOString().slice(0, 10)
    let group = groups.find((item) => item.key === key)
    if (!group) {
      group = { key, start, rows: [] }
      groups.push(group)
    }
    group.rows.push(row)
  }
  return groups.map((group, index) => ({ ...group, label: `Week ${index + 1} · ${weekRange(group.start)}` }))
}

const downloadMonthSlug = (entry) =>
  `${entry.year}-${String(entry.month + 1).padStart(2, '0')}-${MON_FULL[entry.month].toLowerCase()}`
const monthAnchor = (entry) => `month-${downloadMonthSlug(entry)}`

/* The zip list is built from the calendar: everything, then each track, then each
   month. A post appears once per group, so a zip is always safe to post on its own. */
const downloadGroups = (() => {
  const rows = calendarMonths.flatMap(calendarRows)
  const toItem = (row) => ({
    id: row.post.id,
    date: row.date.toISOString().slice(0, 10),
    day: prettyDate(row.date),
    track: row.track,
    title: row.title,
    caption: row.post.caption,
    tags: row.post.tags.map((tag) => '#' + tag).join(' '),
    alt: postAlt(row.post),
  })
  const designed = rows.filter((row) => row.post).map(toItem)
  const groups = [
    { file: 'petlyfe-all-posts.zip', group: 'Everything', label: `All ${designed.length} posts`, items: designed },
  ]
  const trackFiles = [
    ['intro', 'intro'],
    ['tellus', 'tell-us'],
    ['dyk', 'did-you-know'],
    ['photo', 'photo'],
  ]
  for (const [track, slug] of trackFiles) {
    const items = designed.filter((item) => posts.find((post) => post.id === item.id).track === track)
    groups.push({ file: `petlyfe-${slug}.zip`, group: 'By track', label: TRACKS[track].title, items })
  }
  for (const entry of calendarMonths) {
    const items = calendarRows(entry).filter((row) => row.post).map(toItem)
    if (!items.length) continue
    groups.push({
      file: `petlyfe-${downloadMonthSlug(entry)}.zip`,
      group: 'By month',
      label: monthName(entry),
      items,
    })
  }
  return groups
})()

const downloadSection = () => {
  const card = (group) =>
    `        <a href="downloads/${group.file}"><b>${group.label}</b><span>${group.items.length} ${group.items.length === 1 ? 'post' : 'posts'} · JPG + captions</span></a>`
  const list = (name) => downloadGroups.filter((group) => group.group === name).map(card).join('\n')
  return `    <section class="downloads" id="downloads">
      <div class="dl-head"><h2>Download</h2><span>ZIP · JPG + captions</span></div>
      <p>Every set is a zip file. Each zip holds the images in posting order, a captions file with the caption, hashtags and alt text, and a README. On a phone, tap a zip and open it in Files.</p>
      <h3>Everything</h3>
      <div class="dl-grid">
${list('Everything')}
      </div>
      <h3>By track</h3>
      <div class="dl-grid">
${list('By track')}
      </div>
      <h3>By month</h3>
      <div class="dl-grid">
${list('By month')}
      </div>
    </section>`
}

const slideFile = (car, index) => `exports/${car.id}-${PAD2(index + 1)}.png`

const carouselsMd = () =>
  carousels
    .map((car) => {
      const slides = car.slides
        .map(
          (slide, index) =>
            `![Slide ${index + 1}](${slideFile(car, index)})\n\n_${slideAlt(car, slide, index)}_`,
        )
        .join('\n\n')
      return `### ${car.kind || 'Carousel'} · ${car.title} · ${car.id} · ${car.slides.length} slides\n\n_${car.note}_\n\n${slides}\n\n**Caption**\n\n\`\`\`\n${car.caption}\n\`\`\`\n\n**Hashtags**\n\n\`\`\`\n${car.tags.map((tag) => '#' + tag).join(' ')}\n\`\`\`\n`
    })
    .join('\n')

const carouselSection = () =>
  carousels
    .map(
      (car) => `    <section class="track" id="${car.id}">
      <div class="track-head"><h2>${car.title}</h2><span class="track-count">${car.kind || 'Carousel'} · ${car.slides.length} slides</span></div>
      <p class="track-note">${car.note}</p>
      <div class="strip-wrap">
        <div class="strip">
${car.slides
  .map(
    (slide, index) =>
      `          <a href="${slideFile(car, index)}" target="_blank" rel="noopener"><img src="${slideFile(car, index)}" alt="${escapeAttr(slideAlt(car, slide, index))}" width="1080" height="1350" loading="lazy"></a>`,
  )
  .join('\n')}
        </div>
        <div class="acts">
          <button class="copy" type="button" data-copy="${escapeAttr(car.caption)}">Copy caption</button>
          <a href="captions.md">Caption in captions.md</a>
        </div>
        <p class="tags">${car.tags.map((tag) => '#' + tag).join(' ')}</p>
      </div>
    </section>`,
    )
    .join('\n')

const builtCount = posts.length
const plannedCount = calendarMonths.reduce(
  (total, entry) => total + entry.slots.filter((slot) => typeof slot !== 'string').length,
  0,
)
/* Every built post with a date counts as a designed slot, including the three
   intro cards; the rest of the calendar is made up of the slots still to write. */
const scheduledCount = calendarMonths.reduce(
  (total, entry) => total + entry.slots.filter((slot) => typeof slot === 'string').length,
  0,
)

const FACT_SOURCES = [
  ['Nose prints', 'Research imaging 60 dogs across 18 breeds found unique, stable nose patterns (PMC8697952); a second study followed ten beagles over ten months (PMC8468693).'],
  ['Taste buds', 'Dogs about 1,700, humans about 9,000 (PetMD; American Kennel Club; Whole Dog Journal).'],
  ['Scent receptors', 'Dogs up to about 300 million, humans about 6 million (Purina; AKC).'],
  ['Everyday dog facts', 'Third eyelid, paw-pad sweat glands, puppies born blind and deaf, dreaming, whiskers and reading human faces: American Kennel Club, PetMD and standard veterinary references.'],
  ['Learning words', 'Most dogs can learn around 165 words: standard behaviour references.'],
]

function calendarMd() {
  const months = calendarMonths
    .map((entry) => {
      const rows = calendarRows(entry)
      const weeks = weekGroups(rows)
        .map(
          (group) => `**${group.label}**

| Date | Track | Post | Status |
|---|---|---|---|
${group.rows
  .map((row) => {
    const title = row.post ? `[${row.title}](posts/${row.post.id}.html)` : row.title
    return `| ${prettyDate(row.date)} | ${row.track} | ${title} | ${row.status} |`
  })
  .join('\n')}`,
        )
        .join('\n\n')
      return `### ${monthName(entry)}

_${entry.theme}_

${weeks}
`
    })
    .join('\n')

  const overview = calendarMonths
    .map((entry) => {
      const rows = calendarRows(entry)
      const designed = rows.filter((row) => row.post).length
      return `| ${monthName(entry)} | ${weekGroups(rows).length} | ${designed} | ${rows.length - designed} |`
    })
    .join('\n')

  return `# Ten months of PetLyfe content

December 2026 to September 2027 — ${scheduledCount + plannedCount} slots, ${scheduledCount} already designed and ${plannedCount} outlined for writing. The three intro cards open the feed this week, one a day: what PetLyfe is, what is inside it, and the waitlist. After that the plan runs Tuesday and Friday. It is deliberately lopsided: December to April is finished work, and May through September mixes the last of the pictures with the ideas still to write.

## The plan at a glance

| Month | Weeks | Designed | To write |
|---|---|---|---|
${overview}

## How the feed runs

- **Cadence:** the three intro cards go out one a day from the Tuesday, then Tuesday and Friday. Mornings, before the commute (06:30–07:30) and again at lunch, when the local feed is busiest. Friday's post should be the lighter one.
- **Order:** alternate an image card with a text card, and never repeat a layout twice in a row — the seven compositions are dealt out in turn across the calendar below. The rhythm is _promise → question → fact → proof_, on repeat.
- **Facebook:** the same image, the same caption, hashtags trimmed to two or three.
- **Stories:** every designed post is a 4:5 image on a 9:16 canvas — give it 8–10px of cream on each side and it sits in Stories without a crop. Put the question posts into the Story with a question sticker; the answers become next month's "Tell us" posts.
- **Reposting:** the "Tell us" replies are the content. One reply, screenshotted with permission, makes a post of its own.
- **Facts:** every "Did you know" card is checked against the sources at the bottom of this file. If a fact needs a number, keep the number from the source and no other.

## The months

${months}
## Sources for the facts

${FACT_SOURCES.map(([label, note]) => `- **${label}:** ${note}`).join('\n')}

## Regenerating

Everything here is built from \`scripts/build-social.mjs\`. Change a date, add a month or move a post, and rerun \`node scripts/build-social.mjs\`.
`
}

/* ------------------------------------------------------------------- exports */

const escapeAttr = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

function captionsMd() {
  const section = (track) => {
    const trackPosts = byTrack(track)
    return `## ${TRACKS[track].title} — ${trackPosts.length} posts

_${TRACKS[track].note}_

${trackPosts
  .map((post) => {
    const n = postNumber(post)
    const alt = postAlt(post)
    return `### ${n} · ${post.kind} · ${post.id}

![${escapeAttr(alt)}](exports/${post.id}.png)

**Caption**

\`\`\`
${post.caption}
\`\`\`

**Hashtags**

\`\`\`
${post.tags.map((tag) => '#' + tag).join(' ')}
\`\`\`

**Alt text**

\`\`\`
${alt}
\`\`\`
`
  })
  .join('\n')}`
  }

  return `# PetLyfe social — captions

${builtCount} posts and ${carousels.length} carousels, including the three-card introduction to the waitlist, written for the Instagram and Facebook feed. The designs are in [\`posts/\`](posts/) and [\`carousels/\`](carousels/) (one 1080×1350 page per card), the exported images in [\`exports/\`](exports/), and the ten-month plan in [\`calendar.md\`](calendar.md). Read everything at once in [\`index.html\`](index.html).

## Before you post

- **Images:** in posting order below, or as ready-to-post JPG zips on the preview page. Instagram crops the grid thumbnail to 1:1 from the centre. The type sits low enough to still read.
- **Facebook:** the same copy works. Trim the hashtags to two or three, or drop them; they do nothing on Facebook and read as spam.
- **Checked against the site:** the launch offer is the first 25 places on the list for PetLyfe Plus for life at R49, once, and the tracker has no price until before launch. There are no contact details and no claims about numbers of users.
- **Alt text** is on every post and every slide below. Paste it into Instagram's *Write alt text* field (Advanced settings) and Facebook's *Alt text* box. It is the one part of accessibility a caption cannot do.
- **First comment:** the link, so the caption stays clean: \`https://www.petlyfe.co.za\`. It opens the waitlist.
- **Comments:** the "Tell us" posts only work if someone is there to answer. Reply to every comment in the first hour, with a question back.

---

${section('intro')}
---

${section('tellus')}
---

${section('dyk')}
---

${section('photo')}
---

## Carousels — ${carousels.length} sets, ${carousels.reduce((n, car) => n + car.slides.length, 0)} slides

_Each carousel is a swipe, not a single image. The three five-slide product tours and the four numbered walkthroughs open with a cover, show the app itself on three screens and close with an invitation. The six-slide app-and-Friends tour shows the record, the timeline, the estate groups and the places before its invitation. The six-slide invitation, Calling All Pet Owners, pairs two photos with the timeline and an estate group, then names the goal. The six-slide story and the seven-slide claims set use real photos instead. Post the slides in order as one carousel, and let the last one carry the link._

${carouselsMd()}`
}

function galleryHtml() {
  const trackSection = (track) => {
    const trackPosts = byTrack(track)
    return `    <section class="track" id="${track}">
      <div class="track-head">
        <h2>${TRACKS[track].title}</h2>
        <span class="track-count">${trackPosts.length} posts</span>
      </div>
      <p class="track-note">${TRACKS[track].note}</p>
      <div class="grid">
${trackPosts
  .map((post) => {
    const n = postNumber(post)
    return `        <section class="post" id="post-${post.id}">
          <a class="shot" href="exports/${post.id}.png" target="_blank" rel="noopener">
            <img src="exports/${post.id}.png" alt="${escapeAttr(postAlt(post))}" width="1080" height="1350" loading="lazy">
          </a>
          <div>
            <div class="who"><span class="num">${n} · ${post.kind}</span><span class="layout">${layoutOf(post)}</span></div>
            <h3>${post.lines.join(' ').replace(/<[^>]+>/g, '')}</h3>
            <p class="caption" data-caption>${post.caption}</p>
            <p class="tags">${post.tags.map((tag) => '#' + tag).join(' ')}</p>
            <p class="alt"><b>Alt text</b> ${postAlt(post)}</p>
            <div class="acts">
              <button class="copy" type="button" data-copy="${escapeAttr(post.caption)}">Copy caption</button>
              <a href="exports/${post.id}.png" target="_blank" rel="noopener">Open PNG</a>
              <a href="posts/${post.id}.html" target="_blank" rel="noopener">Open design</a>
            </div>
          </div>
        </section>`
  })
  .join('\n')}
      </div>
    </section>`
  }

  const calendarSections = calendarMonths
    .map((entry, index) => {
      const rows = calendarRows(entry)
      const weeks = weekGroups(rows)
        .map((group) => {
          const list = group.rows
            .map((row) => {
              const thumb = `<span class="cal-thumb${row.post ? '' : ' blank'}" aria-hidden="true">${row.post ? `<img src="exports/${row.post.id}.png" alt="" width="52" height="65" loading="lazy">` : ''}</span>`
              const head = `${thumb}
                <span class="cal-main">
                  <span class="cal-meta"><span class="cal-date">${prettyDate(row.date)}</span><span class="cal-track">${row.track}</span><span class="pill ${row.status === 'Designed' ? 'done' : ''}">${row.status}</span></span>
                  <span class="cal-title">${row.title}</span>
                </span>`
              if (!row.post) {
                return `            <li class="cal-row">
                ${head}
            </li>`
              }
              const post = row.post
              return `            <li class="cal-item">
              <details class="cal-post">
                <summary class="cal-row">
                ${head}
                <span class="cal-more">Caption</span>
                </summary>
                <div class="cal-caption">
                  <p class="cal-copy-text">${post.caption}</p>
                  <p class="tags">${post.tags.map((tag) => '#' + tag).join(' ')}</p>
                  <p class="alt"><b>Alt text</b> ${escapeAttr(postAlt(post))}</p>
                  <div class="acts">
                    <button class="copy" type="button" data-copy="${escapeAttr(post.caption)}">Copy caption</button>
                    <a class="cal-jump" href="#post-${post.id}" data-target="post-${post.id}">In gallery ↓</a>
                    <a href="exports/${post.id}.png" target="_blank" rel="noopener">Open image</a>
                    <a href="posts/${post.id}.html" target="_blank" rel="noopener">Open design</a>
                  </div>
                </div>
              </details>
            </li>`
            })
            .join('\n')
          return `        <div class="week">
          <p class="week-head">${group.label}</p>
          <ul class="cal-list">
${list}
          </ul>
        </div>`
        })
        .join('\n')
      return `      <details class="month" id="${monthAnchor(entry)}"${index === 0 ? ' open' : ''}>
        <summary class="month-head"><h3>${monthName(entry)}</h3><span>${rows.length} posts</span></summary>
        <p class="month-note">${entry.theme}</p>
${weeks}
      </details>`
    })
    .join('\n')

  const monthNav = calendarMonths
    .map(
      (entry, index) =>
        `        <a class="month-jump${index === 0 ? ' active' : ''}" href="#${monthAnchor(entry)}" data-month="${monthAnchor(entry)}">${MON_FULL[entry.month]} <span>${entry.year}</span></a>`,
    )
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PetLyfe social — preview</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  :root { --bg:${CREAM}; --card:#fff; --ink:${INK}; --mute:${MUTE}; --acc:${FOREST}; --soft:#E5EDDF; --line:#D8E1CF; color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font-family: ${BODY_FONT}; font-size: 15px; line-height: 1.55; -webkit-font-smoothing: antialiased; }
  a { color: var(--acc); }
  .ribbon { display: flex; height: 4px; }
  .ribbon span:nth-child(1) { width: 62%; background: ${LIME}; }
  .ribbon span:nth-child(2) { width: 20%; background: ${ORANGE}; }
  .ribbon span:nth-child(3) { width: 18%; background: ${ROSE}; }
  .top { position: sticky; top: 0; z-index: 5; background: rgba(247,247,242,.94); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border-bottom: 1px solid var(--line); }
  .top-in { max-width: 1080px; margin: 0 auto; padding: 13px 24px; display: flex; align-items: center; gap: 10px; }
  .brand { margin-right: auto; font-family: ${HEAD_FONT}; font-size: 21px; font-weight: 800; letter-spacing: -.035em; color: var(--acc); text-decoration: none; display: inline-flex; align-items: baseline; gap: 10px; }
  .brand span { font-family: ${BODY_FONT}; font-size: 10.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--mute); }
  .top a.dl { font-size: 12px; font-weight: 800; text-decoration: none; padding: 8px 12px; border-radius: 999px; background: var(--soft); color: var(--acc); }
  main { max-width: 1080px; margin: 0 auto; padding: 34px 24px 80px; }
  .intro h1 { margin: 0; font-family: ${HEAD_FONT}; font-size: 40px; font-weight: 800; line-height: 1.04; letter-spacing: -.04em; }
  .intro p { max-width: 68ch; margin: 14px 0 0; font-size: 14.5px; color: var(--mute); }
  .stats { display: flex; gap: 26px; margin: 22px 0 0; flex-wrap: wrap; }
  .stats div { font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--mute); }
  .stats b { display: block; font-family: ${HEAD_FONT}; font-size: 26px; letter-spacing: -.03em; color: var(--acc); }
  .track { margin-top: 44px; }
  .track-head { display: flex; align-items: baseline; gap: 12px; border-top: 1px solid var(--line); padding-top: 22px; }
  .track-head h2 { margin: 0; font-family: ${HEAD_FONT}; font-size: 27px; font-weight: 800; letter-spacing: -.035em; }
  .track-count { font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--mute); }
  .track-note { max-width: 68ch; margin: 8px 0 0; font-size: 13.5px; color: var(--mute); }
  .grid { margin-top: 22px; display: grid; gap: 22px; }
  .post { display: grid; grid-template-columns: 300px 1fr; gap: 26px; padding: 22px; background: var(--card); border-radius: 22px; box-shadow: 0 1px 2px rgba(20,30,20,.04), 0 18px 34px -30px rgba(20,30,20,.4), inset 0 0 0 1px rgba(20,30,20,.05); scroll-margin-top: 74px; }
  .post:target, .post.cal-hit { box-shadow: 0 1px 2px rgba(20,30,20,.04), 0 18px 34px -30px rgba(20,30,20,.4), inset 0 0 0 2px var(--acc); }
  .shot { display: block; border-radius: 14px; overflow: hidden; background: var(--soft); box-shadow: 0 10px 24px -18px rgba(20,30,20,.6), inset 0 0 0 1px rgba(20,30,20,.06); }
  .shot img { display: block; width: 100%; height: auto; }
  .who { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .num { font-size: 11px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: var(--acc); }
  .layout { font-size: 10px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--mute); padding: 2px 8px; border-radius: 999px; background: #F1F3EA; }
  h3 { margin: 6px 0 0; font-family: ${HEAD_FONT}; font-size: 22px; font-weight: 800; letter-spacing: -.03em; line-height: 1.15; }
  .caption { margin: 14px 0 0; padding: 14px 16px; border-radius: 14px; background: #FAFAF6; box-shadow: inset 0 0 0 1px var(--line); font-size: 13.5px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
  .tags { margin: 10px 0 0; font-size: 12.5px; font-weight: 600; color: var(--acc); }
  .alt { margin: 10px 0 0; font-size: 12px; line-height: 1.55; color: var(--mute); }
  .alt b { color: var(--ink); font-weight: 800; letter-spacing: .06em; text-transform: uppercase; font-size: 10.5px; }
  .acts { display: flex; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
  .acts button, .acts a { font: inherit; font-size: 12px; font-weight: 800; border: 0; border-radius: 999px; padding: 8px 13px; cursor: pointer; text-decoration: none; }
  .acts button { background: var(--acc); color: #fff; }
  .acts button:hover { background: #0F4A35; }
  .acts a { background: var(--soft); color: var(--acc); }
  .acts button:focus-visible, .acts a:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
  .strip { margin-top: 20px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
  .strip a { display: block; border-radius: 12px; overflow: hidden; background: var(--soft); box-shadow: 0 8px 20px -16px rgba(20,30,20,.6), inset 0 0 0 1px rgba(20,30,20,.06); }
  .strip img { display: block; width: 100%; height: auto; }
  .strip-wrap .acts { margin-top: 12px; }
  .strip-wrap .tags { margin-top: 8px; }
  .downloads { margin-top: 44px; border-top: 1px solid var(--line); padding-top: 22px; }
  .dl-head { display: flex; align-items: baseline; gap: 12px; }
  .dl-head h2 { margin: 0; font-family: ${HEAD_FONT}; font-size: 27px; font-weight: 800; letter-spacing: -.035em; }
  .dl-head span { font-size: 11px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--mute); }
  .downloads > p { max-width: 68ch; margin: 8px 0 0; font-size: 13.5px; color: var(--mute); }
  .downloads h3 { margin: 18px 0 0; font-family: ${BODY_FONT}; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--mute); }
  .dl-grid { margin-top: 10px; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
  .dl-grid a { display: block; padding: 12px 14px; border-radius: 12px; background: var(--card); color: var(--ink); text-decoration: none; box-shadow: inset 0 0 0 1px var(--line); }
  .dl-grid a:hover { background: var(--soft); }
  .dl-grid b { display: block; font-size: 13px; }
  .dl-grid span { display: block; margin-top: 2px; font-size: 11px; color: var(--mute); }
  .calendar { margin-top: 32px; border-top: 1px solid var(--line); padding-top: 24px; scroll-margin-top: 68px; }
  .calendar h2 { margin: 0; font-family: ${HEAD_FONT}; font-size: 27px; font-weight: 800; letter-spacing: -.035em; }
  .calendar > p { max-width: 68ch; margin: 8px 0 0; font-size: 13.5px; color: var(--mute); }
  .month-nav { display: flex; gap: 8px; margin: 16px 0 2px; padding-bottom: 6px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .month-nav::-webkit-scrollbar { display: none; }
  .month-jump { flex: 0 0 auto; display: inline-flex; align-items: baseline; gap: 5px; padding: 8px 13px; border-radius: 999px; background: var(--card); color: var(--ink); text-decoration: none; box-shadow: inset 0 0 0 1px var(--line); font-size: 12px; font-weight: 800; white-space: nowrap; }
  .month-jump span { font-size: 10px; font-weight: 700; color: var(--mute); }
  .month-jump:hover, .month-jump.active { background: var(--acc); color: #fff; box-shadow: none; }
  .month-jump:hover span, .month-jump.active span { color: rgba(255,255,255,.78); }
  .month { margin-top: 12px; background: var(--card); border-radius: 16px; box-shadow: inset 0 0 0 1px var(--line); overflow: hidden; scroll-margin-top: 68px; }
  .month-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px; cursor: pointer; list-style: none; user-select: none; }
  .month-head::-webkit-details-marker { display: none; }
  .month-head::after { content: ''; margin-left: auto; width: 8px; height: 8px; border-right: 2px solid var(--mute); border-bottom: 2px solid var(--mute); transform: rotate(45deg); transition: transform .15s ease; flex: 0 0 auto; }
  .month[open] .month-head::after { transform: rotate(-135deg); }
  .month-head:focus-visible { outline: 2px solid var(--acc); outline-offset: -2px; }
  .month-head h3 { margin: 0; font-size: 17px; }
  .month-head span { font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--mute); }
  .month-note { margin: 0; padding: 0 16px 12px; font-size: 12.5px; line-height: 1.55; color: var(--mute); }
  .week { padding: 0 12px 12px; }
  .week + .week { border-top: 1px solid #F0F2EA; padding-top: 2px; }
  .week-head { margin: 10px 4px 8px; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--acc); }
  .cal-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .cal-row { display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 12px; background: #FAFAF6; box-shadow: inset 0 0 0 1px #EDF0E6; }
  .cal-item { list-style: none; }
  .cal-post { border-radius: 12px; background: #FAFAF6; box-shadow: inset 0 0 0 1px #EDF0E6; overflow: hidden; }
  .cal-post[open] { background: var(--card); box-shadow: inset 0 0 0 1px var(--line); }
  .cal-post > summary.cal-row { cursor: pointer; list-style: none; user-select: none; background: transparent; box-shadow: none; border-radius: 0; }
  .cal-post > summary.cal-row::-webkit-details-marker { display: none; }
  .cal-post > summary.cal-row:focus-visible { outline: 2px solid var(--acc); outline-offset: -2px; }
  .cal-more { flex: 0 0 auto; margin-left: auto; display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 999px; background: var(--soft); color: var(--acc); font-size: 9.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
  .cal-more::after { content: ''; width: 5px; height: 5px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: rotate(45deg) translateY(-2px); transition: transform .15s ease; }
  .cal-post[open] .cal-more::after { transform: rotate(-135deg) translateY(-1px); }
  .cal-caption { padding: 12px 14px 14px; border-top: 1px solid #F0F2EA; }
  .cal-copy-text { margin: 0; font-size: 13px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
  .cal-caption .tags { margin: 10px 0 0; }
  .cal-caption .alt { margin: 8px 0 0; }
  .cal-caption .acts { margin-top: 12px; }
  .cal-thumb { flex: 0 0 auto; width: 52px; height: 65px; border-radius: 8px; overflow: hidden; background: var(--soft); box-shadow: inset 0 0 0 1px rgba(20,30,20,.06); display: block; }
  .cal-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .cal-thumb.blank { background: transparent; box-shadow: inset 0 0 0 1px var(--line); border: 1px dashed var(--line); }
  .cal-main { min-width: 0; display: block; }
  .cal-meta { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .cal-date { font-size: 11.5px; font-weight: 800; color: var(--ink); font-variant-numeric: tabular-nums; }
  .cal-track { font-size: 10px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: var(--mute); }
  .cal-title { display: block; margin-top: 4px; font-size: 13.5px; font-weight: 700; line-height: 1.35; }
  .pill { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 10.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; background: #F1F3EA; color: var(--mute); white-space: nowrap; }
  .pill.done { background: var(--soft); color: var(--acc); }
  .sources { margin-top: 30px; padding: 18px 20px; border-radius: 14px; background: var(--card); box-shadow: inset 0 0 0 1px var(--line); }
  .sources h3 { margin: 0 0 8px; font-family: ${BODY_FONT}; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--mute); }
  .sources ul { margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.65; color: var(--mute); }
  .sources li + li { margin-top: 4px; }
  .sources b { color: var(--ink); }
  #posts { margin-top: 40px; scroll-margin-top: 68px; }
  .downloads { scroll-margin-top: 68px; }
  .foot { margin: 44px 0 0; font-size: 12px; line-height: 1.7; color: var(--mute); }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .92em; }
  @media (max-width: 800px) {
    .post { grid-template-columns: 1fr; }
    .shot { max-width: 320px; }
    .intro h1 { font-size: 30px; }
    .top-in { padding: 11px 14px; gap: 6px; overflow-x: auto; scrollbar-width: none; }
    .top-in::-webkit-scrollbar { display: none; }
    .brand { font-size: 19px; }
    .brand span { display: none; }
    .top a.dl { font-size: 11.5px; padding: 7px 10px; white-space: nowrap; }
    .month-head { padding: 13px 14px; }
    .month-note { padding: 0 14px 12px; }
    .week { padding: 0 8px 10px; }
    .cal-row { gap: 10px; padding: 7px; }
    .cal-thumb { width: 46px; height: 58px; }
    .cal-title { font-size: 13px; }
  }
</style>
</head>
<body>
<div class="ribbon" aria-hidden="true"><span></span><span></span><span></span></div>
<header class="top">
  <div class="top-in">
    <a class="brand" href="#top">PetLyfe<span>Social</span></a>
    <a class="dl" href="#calendar">Calendar</a>
    <a class="dl" href="#posts">Posts</a>
    <a class="dl" href="#downloads">Zips</a>
    <a class="dl" href="captions.md">Captions</a>
  </div>
</header>
<main id="top">
  <div class="intro">
    <h1>${builtCount} posts. ${carousels.length} carousels. ${calendarMonths.length} months of calendar.</h1>
    <p>Four tracks and one design language: the three-card introduction that opens the account, the questions that fill the comments, the facts people save and the photo stories that make the feed feel human. Every card is exported at 1080 × 1350, with its caption, hashtags and alt text beside it. The ten-month calendar comes first, and each post opens its caption in place; the full gallery follows below it. Everything is generated by <code>scripts/build-social.mjs</code>.</p>
    <div class="stats">
      <div><b>${builtCount}</b>Designed posts</div>
      <div><b>${carousels.length}</b>Carousels</div>
      <div><b>${carousels.reduce((n, car) => n + car.slides.length, 0)}</b>Carousel slides</div>
      <div><b>${plannedCount}</b>Planned slots</div>
    </div>
  </div>
    <section class="calendar" id="calendar">
      <h2>December 2026 – September 2027</h2>
      <p>Tap a month to open it, then a post to open its caption. Each caption has its hashtags, alt text and a Copy button, plus links to the gallery, the design and the image. The three intro cards open the feed this week, one a day; after that, two posts a week, Tuesday and Friday. December to April is fully designed; May through September mixes the last of the pictures with the ideas still to write. The full plan is also in <a href="calendar.md">calendar.md</a>.</p>
      <nav class="month-nav" aria-label="Jump to a month">
${monthNav}
      </nav>
${calendarSections}
      <div class="sources">
        <h3>Sources for the facts</h3>
        <ul>
${FACT_SOURCES.map(([label, note]) => `          <li><b>${label}:</b> ${note}</li>`).join('\n')}
        </ul>
      </div>
    </section>
  <div id="posts">
${trackSection('intro')}
${trackSection('tellus')}
${trackSection('dyk')}
${trackSection('photo')}
  </div>
${carouselSection()}
${downloadSection()}
    <p class="foot">Generated by <code>scripts/build-social.mjs</code>. Images in <code>exports/</code>; designs in <code>posts/</code>; carousel slides in <code>carousels/</code>.</p>
</main>
<script>
  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); return true } catch (error) { /* fall through */ }
    }
    const field = document.createElement('textarea')
    field.value = text
    field.setAttribute('readonly', '')
    field.style.position = 'fixed'
    field.style.top = '-1000px'
    document.body.appendChild(field)
    field.select()
    let copied = false
    try { copied = document.execCommand('copy') } catch (error) { /* clipboard blocked */ }
    document.body.removeChild(field)
    return copied
  }

  document.querySelectorAll('.copy').forEach((button) => {
    button.addEventListener('click', async () => {
      const copied = await copyText(button.dataset.copy || '')
      button.textContent = copied ? 'Copied ✓' : 'Copy blocked'
      setTimeout(() => { button.textContent = 'Copy caption' }, 1800)
    })
  })

  const monthDetails = [...document.querySelectorAll('details.month')]
  const monthJumps = [...document.querySelectorAll('.month-jump')]
  const showMonth = (id) => {
    const target = document.getElementById(id)
    if (!target || !target.matches('details.month')) return null
    monthDetails.forEach((item) => { item.open = item === target })
    monthJumps.forEach((link) => link.classList.toggle('active', link.dataset.month === id))
    return target
  }
  monthDetails.forEach((item) => {
    item.addEventListener('toggle', () => {
      if (!item.open) return
      monthDetails.forEach((other) => { if (other !== item) other.open = false })
      monthJumps.forEach((link) => link.classList.toggle('active', link.dataset.month === item.id))
    })
  })
  monthJumps.forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault()
      const target = showMonth(link.dataset.month)
      if (!target) return
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      history.replaceState(null, '', '#' + link.dataset.month)
    })
  })
  if (location.hash) showMonth(location.hash.slice(1))

  document.querySelectorAll('.cal-jump').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = document.getElementById(link.dataset.target)
      if (!target) return
      event.preventDefault()
      document.querySelectorAll('.post.cal-hit').forEach((item) => item.classList.remove('cal-hit'))
      target.classList.add('cal-hit')
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      history.pushState(null, '', location.pathname + location.search + '#' + link.dataset.target)
    })
  })
</script>
</body>
</html>
`
}

const readme = () => `# PetLyfe social

${builtCount} posts and ${carousels.length} carousels across four tracks, plus a ten-month content calendar. Each post is a 1080 × 1350 design — the 4:5 the feed and the grid use.

- [\`index.html\`](index.html) — the ten-month calendar at the top, where each post opens its caption, hashtags and alt text in place, with a link to the same post in the gallery below, then every image, caption, hashtags and alt text in one page, with a Copy button per caption. Double-click it; no server needed.
- [\`exports/\`](exports/) — the finished PNGs (1080 × 1350) for every post and every carousel slide.
- [\`downloads/\`](downloads/) — zip files of the JPGs with their captions: everything, each track, and each month.
- [\`captions.md\`](captions.md) — the same copy as plain text, grouped by track, with carousel captions and alt text.
- [\`calendar.md\`](calendar.md) — December 2026 to September 2027, by week and month, with what each slot is for.
- [\`posts/\`](posts/) — the design of each post as a page at exact size.
- [\`carousels/\`](carousels/) — every carousel slide as a page at exact size.
- [\`screens/\`](screens/) — the app screenshots the carousels and the device posts are built on.

Generated by \`node scripts/build-social.mjs\`. Edit the copy or the design in that script and rerun it; the files here are build output.

## The tracks

1. **Intro** — three cards, posted first and one a day: what PetLyfe is, what is inside it, and the ask. Every card sends the reader to the waitlist.
2. **Tell us** — nine questions. "How did you two meet?" The caption asks, the comments answer, and the best answers become posts.
3. **Did you know** — eight facts, each one checked. These are the save-and-share posts.
4. **Photo** — thirty-five photo stories, one image per card and never the same image twice, with the type kept below the picture so a face is never covered.

## The layouts

Seven compositions, dealt out in posting order so neighbours never match:

- **low** — type anchored to the bottom, the space above it is the design (the launch look).
- **high** — the type becomes the centre of the card: lockup at the top, footer on the bottom edge, and the headline and copy held as one block in between, its air shared equally above and below rather than pooling under the copy.
- **split** — headline at the top, body copy sitting just above the footer.
- **device** — a feature post: the type on the left and the phone on the right, both centred in the space between the lockup and the footer, with the screen itself in the device frame instead of being described in copy. The phone has a fixed 408px width, so the screen is never cropped by the card edge.
- **photo-top** — the picture over the type, full bleed to the top edge.
- **photo-bottom** — the type first, the picture under it.
- **photo-inset** — the picture framed inside the cream card, rounded corners, type beneath.
- **framed** (a framing rule for small photos) — when a photo arrives smaller than the card (under 1080px wide) the
  card frames it narrower, 700–820px, instead of stretching it full bleed, so the
  picture stays sharp. Send new photos at 1080 × 1350 (portrait) or 1600 × 1067
  (landscape) and they can run full width again.

## The design

One type system, shared with the app and the email templates:

- **Type:** Bricolage Grotesque 800 for the headline, Manrope for everything else. Both are loaded from Google Fonts, the same request the site makes.
- **Colour:** cream \`#F7F7F2\` canvas, forest \`#145C42\`, ink \`#292D29\`, muted \`#4E554B\`, and the three brand colours taking whole cards in turn: lime \`#C8F39A\`, orange \`#F28A3C\`, rose \`#E8A9B0\`. The brand colours take whole cards in turn, with the type in forest or ink on top. Every tone is a gradient, not a flat fill: a tint of a second brand colour bleeding in from one corner over a deeper end of the first, which is what makes the colour read crisp.
- **Elements:** the real logo lockup from the site's own file, set large enough to lead the card (58px tall on text cards, 52 on framed photo cards, 46 on full-bleed photo cards), the three-segment stripe from the email masthead on cream cards (lime / orange / rose — a colour card runs clean to the top edge instead), one underlined word, a tilted round series stamp in the top-right corner with its own text and colour (Start here, Tell us, Walk, Nose, Home, Care, Portrait, Claims, Friends), a matching series stamp beside the slide number on carousels, and a footer with the action: join the waitlist, answer in the comments, or start at petlyfe.co.za. Photographs and colour panels sit on the app's soft shape — 28px corners and the same layered shadow as its cards. No card carries a kicker: the headline and one short line do the work.
- **Layout:** a 96px margin on every side, the headline set in the lower half, and nothing else. The space above the type is the design.

## Carousels

Eleven swipe sets: seven are five slides (three product tours — the setup, the day it matters and the street — and four numbered walkthroughs with a three-stage rail above the phone: the vet's desk, a second pet, the lost-pet poster and the tracker waitlist). One is a six-slide story set on real photos: what PetLyfe is, why it exists, who it is for, what it does, the goal and the waitlist. One is a six-slide guide to the app and Friends: the record, then the timeline, the estate groups and the pet friendly places. One is a six-slide invitation to join Friends, Calling All Pet Owners: two photos, the timeline and an estate group, and the goal of no owner on their own. One is the seven-slide save-this set on why insurance claims get rejected: the four things insurers ask for and a closing checklist. The screens are real captures of the app (390 × 844) inside a phone frame, not drawings of it.

The screens are in [\`screens/\`](screens/), captured from the built app: run it on a phone-sized viewport, open each tab (\`/?tab=profile\`, \`/?tab=vax\`, \`/?tab=wallet\`, \`/?tab=files\`, \`/?tab=market\`, \`/?tab=neighbourhood\`, \`/?tab=budget\`, \`/?tab=shop\`, \`/?tab=activity\`), plus the lost-pet alert from the profile's button and the three Friends tabs (Timeline, Groups with a group listed, Places with a place open), and save each as a 390 × 844 PNG. They are captured against a demo account, so no real account's details appear in the pictures. Slides are built to \`carousels/\` and exported to \`exports/\` at 1080 × 1350, same as the single posts.
- **The one accent:** every post underlines one word — forest on cream, ink on lime and rose, forest on orange — with \`text-decoration-skip-ink: none\` so descenders don't break the stroke.

## Exporting

The PNGs are screenshots of \`posts/*.html\`, taken larger than they ship and reduced to 1080 × 1350, so the type edges are crisp rather than resampled from a 1× render. Take them after the webfonts load — the headline shrinks itself to fit the column once they do:

\`\`\`js
await page.setViewportSize({ width: 2160, height: 2700 })
await page.goto(url)
await page.evaluate(() => document.fonts.ready)
await page.evaluate(() => { document.documentElement.style.zoom = '2' })
const shot = await page.screenshot({ fullPage: true, scale: 'css' }) // 2160 × 2700
// then draw it into a 1080 × 1350 canvas with imageSmoothingQuality: 'high'
// and save that PNG — the file the feed gets
\`\`\`

## Photos

Pictures live in [\`photos/\`](photos/), reduced to 2400px on the long edge so the repo stays light; the originals are untouched wherever they were uploaded. A photo card is the image from the top of the card to 720px, then a cream panel with the logo, headline, one or two lines of body and the footer, so a face never runs under a headline. Add \`photo\`, \`focus\` (the \`object-position\` that frames the subject) and \`photoAlt\` to any post in the script to turn it into a photo card.
`

await Promise.all(
  posts.map(async (post) => {
    const target = join(ROOT, 'social', 'posts', `${post.id}.html`)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, postHtml(post), 'utf8')
  }),
)

for (const car of carousels) {
  for (const [index, slide] of car.slides.entries()) {
    const target = join(ROOT, 'social', 'carousels', `${car.id}-${PAD2(index + 1)}.html`)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, slideHtml(car, slide, index), 'utf8')
  }
}

await mkdir(join(ROOT, 'social', 'exports'), { recursive: true })
await writeFile(join(ROOT, 'social', 'index.html'), galleryHtml(), 'utf8')
await writeFile(join(ROOT, 'social', 'captions.md'), captionsMd(), 'utf8')
await writeFile(join(ROOT, 'social', 'calendar.md'), calendarMd(), 'utf8')
await writeFile(join(ROOT, 'social', 'README.md'), readme(), 'utf8')
await writeFile(join(ROOT, 'social', 'downloads.json'), JSON.stringify({ groups: downloadGroups }, null, 2), 'utf8')

for (const post of posts) {
  console.log(`social/posts/${post.id}.html — ${TRACKS[post.track].title}`)
}
console.log(
  `\n${posts.length} posts built, plus captions, a ten-month calendar and the preview at social/index.html.`,
)
