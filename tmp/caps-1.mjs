// Rewrite captions 0-18 so each one ends with desire, then a clear action.
import { readFileSync, writeFileSync } from 'node:fs'

const START = 0
const caps = [
// 0 n-01-meet
`The vet asks for the file. You are still scrolling.

The microchip number is in a photo. The vaccination card is in a drawer. The one picture you would need is somewhere in the camera roll.

One record would end that: the jabs, the chip, the files and the photo, together on the phone in your hand, ready before anyone asks.

PetLyfe is live. Start with your pet at @SITE@`,

// 1 n-02-file
`You fill in the profile once — photo, breed, microchip, your number.

Everything else is made from it: an ID card for the vet's desk, vaccination records with the next date due, a lost-pet poster you can print, and a group for your street.

Four things from one form, there before you need them.

PetLyfe is live. Start your pet's record at @SITE@`,

// 2 n-03-care
`The gate is open and the street is quiet.

That is the moment PetLyfe is built for. The poster already has their photo, their microchip and your number on it. Print it, post it, and the neighbours who would help you look are already in the group.

You do not want to need an app like this. You want it to be there if you do.

PetLyfe is free to start at @SITE@`,

// 3 teaser 3 days
`Three days. We care.

On Tuesday, the vaccination card stops living in a drawer. The microchip number stops being a photo. The one picture you would need is already on the record.

One app on your phone holds all of it, ready when someone asks.

PetLyfe opens Tuesday 1 December at petlyfe.co.za`,

// 4 teaser 2 days
`Two days. We care.

The gate is open and the street is quiet. That is the hour this app is built for.

The lost-pet poster is made on the phone in your hand: no signal, no printer, no missing details. Print it, or send it to your street.

PetLyfe opens Tuesday 1 December at petlyfe.co.za`,

// 5 teaser 1 day
`One day. We care.

Built for the person who fills in the forms a pet cannot: the microchip number, the vet's file, the next jab due.

All of it on one record, on your phone, at the vet, the gate or the shelter.

PetLyfe opens tomorrow, Tuesday 1 December, at petlyfe.co.za`,

// 6 01-launch
`We started PetLyfe with one question.

Would this help someone who loves their pet?

If the answer was no, it did not make it in. Not a social network with a vet tab, not a shop with an app attached — just the things that matter when it matters: your pet's records, their ID card, the lost-pet poster you hope you never need, and the people on your street who would help you look.

That is what care looks like when it has to work at 6pm on a Sunday.

PetLyfe is live. Start with your pet at @SITE@`,

// 7 02-belief
`Care is easy to write on a landing page. It is harder to build.

You can tell what an app cares about by what it does when things go wrong: the signal drops, the vet asks for the file, the dog gets out at 6pm on a Sunday.

We built for those hours first. Everything else followed.

What you get is the quieter version of that day: the answer on your phone, before the panic sets in.

See what it holds at @SITE@`,

// 8 03-id-card
`At the vet's desk, nobody wants to scroll.

Your pet's photo, breed, microchip number and your contact number in one card, made from the profile you already filled in.

Show it at the vet, the gate, the shelter, or to the groomer who needs to know your dog is nervous. It is already waiting in PetLyfe.

Make the card yours at @SITE@`,

// 9 04-lost-poster
`The worst hour of owning a pet has no signal.

So the poster is made on your phone, from what you already saved: the photo, the name, the microchip, the number to call. Add where they were last seen, save the PDF, print it at the corner shop.

No server, no app store, no waiting. We hope you never open this screen.

Fill in the profile now, at @SITE@, so the poster is ready`,

// 10 05-records
`"Where's the vaccination card?"

It is the question that finds you at the worst time — a new vet, a new groomer, a boarding kennel the week you are flying out.

Keep the dates, the files and the next one due in one place, with a reminder before it comes around.

The next time someone asks, you answer in one tap.

Keep the next date at @SITE@`,

// 11 06-places
`Your dog does not care about star ratings. You do, a little, when it is 4pm, the car is hot, and you need somewhere they are welcome.

Pet-friendly places near your home pin, nearest first, rated by owners who take their pets there.

No guessing, and no drive across town to a gate with a "no dogs" sign.

Find them at @SITE@`,

// 12 07-neighbourhood
`Someone's dog gets out. The group chat goes quiet, then it does not.

One group for your estate: a hello, a vet tip, a recommendation for the groomer who is good with anxious dogs — and the twenty people who will walk the block when it matters.

You will not need it every week. You will be glad it is there the week you do.

Find yours at @SITE@`,

// 13 08-tracker
`A collar that can tell you where they are.

The PetLyfe 4G GPS tracker clips to the collar and pairs with the app for location and routes.

A pet that slips out becomes something you can find, not just worry about.

Join the waitlist at @SITE@/tracker. No payment now, and the price is confirmed before launch.`,

// 14 09-start
`Start with the pet you would do anything for.

Add them once — name, photo, microchip, the vet's number — and the ID card and lost-pet poster fill themselves in from there.

That is the whole trick. Everything else is there when you need it, not before.

Begin at @SITE@.

PetLyfe Group (Pty) Ltd · Gauteng, South Africa`,

// 15 t-01-meet
`How did you two meet?

The adoption form you filled in twice because you got a question wrong. The friend whose dog had puppies. A car park at 9pm and a decision you made in about four seconds. The shelter dog who walked past everyone else and sat down in front of you.

We want the whole story — the version you tell at braais.

Tell us in the comments. And if you are reading this with a pet asleep on your feet, start their record free at @SITE@`,

// 16 t-02-choose
`Be honest: what actually made you choose them?

For some of us it was the eyes. For some, a name on a shelter page. For a few, it was that nobody else wanted the anxious one, and that felt like a good enough reason.

And sometimes there was no reason at all. A friend needed someone to take the dog, and suddenly you had a dog.

The reason is worth keeping, next to the photo and the day they came home.

Tell us in the comments, and keep their record at @SITE@`,

// 17 t-03-changed
`How has your life changed since they arrived?

Not the big answer. The small one.

You wake up earlier and you don't mind. The walk after supper became the best part of the day. Your camera roll is 90% one face. You plan around a creature who has no idea what a plan is.

The small things are the ones you forget first. A record keeps the dates, the photos and the firsts.

Tell us the small thing in the comments.`,

// 18 t-04-breed
`So what's their breed? And what do they think they are?

Purebred with papers. A rescue special. A mix the vet wrote down as "other" and moved on. Or a small dog who is absolutely certain they're a wolf.

Tell us the breed, and the one thing that gives it away — the nose that never leaves the ground, the herding of children, the bark that arrives before the doorbell.

Whatever the paperwork says, the record holds the truth: the breed, the birthday, the chip, the photo.

Tell us below, and put theirs on record at @SITE@`,
]

let src = readFileSync('scripts/build-social.mjs', 'utf8')
let i = 0
let replaced = 0
const out = src.replace(/caption: `[^`]*`/g, (m) => {
  const n = i++
  if (n < START || n >= START + caps.length) return m
  replaced++
  return 'caption: `' + caps[n - START].replace(/@SITE@/g, '${SITE}') + '`'
})
writeFileSync('scripts/build-social.mjs', out)
console.log('replaced', replaced, 'of', caps.length, 'total captions', i)
