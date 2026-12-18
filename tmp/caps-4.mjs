// Captions 57-73: finish with the payoff, then one clear next step.
import { readFileSync, writeFileSync } from 'node:fs'

const START = 57
const caps = [
// 57 p-27-collie
`Face to face.

The greeting that starts before you are through the door: the whole body, the lean, the nose in your ear.

It is the same every day, which is exactly why it works.

Tell us who greets you like this.`,

// 58 p-28-apricot
`Coming toward you.

A puppy who decides you are the most interesting thing on the street is not luck. It is a hundred small rewards, a name said kindly, and never a telling-off for coming back.

Inside first, then the garden, then the road with a lead on. Slow steps are still progress.

Tell us how you taught yours to come.`,

// 59 p-29-bowl
`Started out in a bowl.

Same dog, same bowl, a couple of years apart. The bowl stayed the same size. They did not.

Take the photo now: the paws, the ears, the way they fit in your arms. Put the birthday on the record, so the next vet visit does not have to guess their age.

Send us the before and after.`,

// 60 p-30-peek
`Half in, half out.

A new place, a new person, a new noise. The kindest thing you can do is not pull.

Crouch, wait, let them come the last step on their own. Confidence is built at the pace of the dog, and a shy one may need more than one visit.

Tell us what your shy one needs.`,

// 61 p-31-teal
`Dressed for it.

A coat is not a costume when the dog is small and the morning has teeth. Short legs, thin coat, low body: three reasons a jersey earns its place by the door.

Fit matters more than the colour: it should cover the back, leave the tail and the toilet clear, and never rub under the arms.

Does yours wear one? Show us the fit.`,

// 62 p-32-bench
`They wait for you.

Ten minutes on a bench. A call that could have been a message. A lead looped round your wrist and a dog who has decided that this, right here, is still the best part of the day.

They are not keeping score. That is the whole point, and it is why the ten minutes are worth more than the call.

Tell us what they do while you are on the phone.`,

// 63 p-33-vizsla
`The look up.

Head tilted, eyes on your face, one question on repeat: is this for me?

Nobody teaches a dog to ask. They ask from the first week. All they need is someone who notices, and who answers the same way every time.

Tell us what yours asks for most.`,

// 64 p-34-crate
`Outgrew the box.

It was a bed for a fortnight. Now it is a place to stand with your paws over the edge and complain about the service.

They do that fast, so take the photo while the paws still fit.

Tell us what yours outgrew first, the bed or the basket?`,

// 65 p-35-highfive
`Good job.

A hand up, a treat, a voice that means it. That is the whole method: something worth doing, and someone glad you did it.

Praise is not a reward you run out of. It is the cheapest thing in the house and the one that works.

Tell us the trick your dog is proudest of.`,

// 66 p-36-heard
`Where did you hear about us?

We are asking properly, because it is the one thing we cannot see from here.

A friend who sent the link. The vet's waiting room, with somebody showing the ID card on their phone. A groomer who will not stop talking about it. The poster at the park gate. A comment under a photo of a dog who looked exactly like yours.

None of those answers are wrong — and the boring ones are the useful ones. "A friend" and "a post" tell us two very different things about where to put the next bit of work.

So tell us where you found us. And if you have been here since the first week, say so. We would like to know who you are.`,

// 67 carousel start
`Start with your pet.

One profile — name, breed, birthday, the microchip — and the rest of the app fills itself in: the ID card, the vaccine dates, the paperwork the vet asks for.

Five screens, five minutes, and it is done. That is the whole setup, and then it is there when someone asks.

Start at @SITE@`,

// 68 carousel day
`For the day it matters.

Nobody opens an app on a good day. They open it at the vet's desk, at the gate, or the hour a dog gets out.

So it is already saved: the whole history, the microchip, the printable poster that works with no signal, and the walk on the map.

That is the point of doing it now, while the day is quiet.

Start at @SITE@`,

// 69 carousel street
`Your street, not a feed.

One group per estate, for the people a few doors away: a vet tip, the groomer who is good with anxious dogs, and twenty people who will walk the block when it matters.

No algorithm. Just neighbours.

Find yours at @SITE@`,

// 70 carousel phone
`The vet asks for the file.

Not "do you have the card?" — the whole file. Every vaccination with the date on it, the treatments, the weight they wrote down last time, and the scan of the adoption papers.

It is already on the pet. Three screens, and you hand over the phone.

Start the record at @SITE@, so the next visit takes three screens.`,

// 71 carousel two pets
`Two pets, one account.

The second one takes a minute — name, photo, birthday — and then nothing gets mixed up.

Two vaccine histories. Two sets of files. Two posters, each with the right face on it. The vet asks about one dog and you are not scrolling past the other one's records to find the answer.

Add the second one at @SITE@`,

// 72 carousel poster
`The poster, made before you need it.

Nobody builds a lost-pet poster calmly. It gets done at nine at night, on a phone, with a photo that is the wrong shape and a number typed from memory.

So make it on a good day. The profile has the photo and the microchip, the alert fills the rest in, and the poster prints with no signal at all. Then it sits there, finished, until the one day you need it.

Make yours at @SITE@, on a good day.`,

// 73 carousel waitlist
`The tracker, before it goes on sale.

There is no price yet, so there is nothing to buy. The waitlist asks for two things: the collar colour you want, and an email to tell you when it launches in March.

No payment and no card details. Delivery details come when the price is set, live tracking switches on only when you activate the tracker in the app, and the colour and email stay on your device.

Join the waitlist at @SITE@/tracker`,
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
