// Captions 19-37: keep the hook and story, close with desire, then a clear action.
import { readFileSync, writeFileSync } from 'node:fs'

const START = 19
const caps = [
// 19 t-05-name
`Their name. And the story behind it.

Some are named after a grandparent who would have loved them. Some after a song, a food, a character, the street where they were found. One of us knows a dog called Kitchen, and honestly, it suits him.

And the second question, the important one: do they actually come when you call it, or only when they feel like it?

The name and the story are worth keeping, next to the photo and the dates.

Tell us in the comments, and put theirs on record at @SITE@`,

// 20 t-06-quirk
`What's the one thing only they do?

The three spins before dinner. The paw on your arm the second you pick up the phone. The specific spot on the couch that has been theirs since day one. The greeting at the gate that could wake the street.

Those are also the things you would want the sitter to know, and the ones you never think to write down.

Tell us the thing you'd recognise from a hundred dogs. We want the ones that make no sense to anyone else.`,

// 21 t-07-taught
`What did they teach you?

Patience, for a start. That a walk fixes more than it has any right to. That being needed and being wanted are two different things, and you'll take either.

Ours taught us to slow down at the corner, every single time, because that's where the interesting smells are.

Tell us what yours taught you in the comments — we're taking notes.`,

// 22 t-08-goodest
`Show us the goodest one.

The dog who waits by the gate from 4pm. The cat who runs the house and lets you live in it. The one on your lock screen, your wallpaper and your mother's fridge.

That photo is already the best one you have. It belongs on their record, not only on your phone.

Tag them, post them, bring them into the comments. And add the photo at @SITE@`,

// 23 d-01-nose
`Did you know? No two dog noses are the same.

The pattern of ridges and creases on a dog's nose is as individual as a human fingerprint — individual enough that a nose print can be used to identify a dog. Researchers have photographed the same dogs months apart and found the pattern unchanged.

So the next time they shove that nose into your face at 6am: that's a one-off. Nobody else has one.

Save this for the group chat.`,

// 24 d-02-eyelids
`Did you know? Dogs have three eyelids.

Two you can see, and a third tucked into the inner corner of each eye — the haw, or nictitating membrane. It sweeps across the surface to clear dust and keep the eye moist.

Watch a sleepy dog and you'll catch it. It's also the thing your vet is gently checking when they look at the inner corner.

Save this one for the group chat.`,

// 25 d-03-paws
`Did you know? Dogs sweat through their paws.

Almost all of a dog's cooling happens through panting. The sweat glands they do have sit in their paw pads — which is why you'll sometimes see little damp paw prints on a hot day.

Those prints are also a decent test. If the tar is too hot for the back of your hand, it's too hot for their feet. Walk early, walk late, carry water.

Save this one, and test the tar before the next walk.`,

// 26 d-04-born
`Did you know? Puppies are born deaf and blind.

Their eyes usually open at around two weeks old, and their hearing arrives shortly after. Until then, the whole world is smell, warmth and touch.

It's why the first weeks are all about a calm space and gentle handling — and why a puppy who seems unbothered by noise at eight weeks may still startle at twelve.

Save this one for the group chat.`,

// 27 d-05-taste
`Did you know? Dogs have about 1,700 taste buds. We have around 9,000.

They're not under-equipped — they're built differently. Far fewer taste buds, and a nose with hundreds of millions of scent receptors against our few million.

Which explains a lot: the roll in something unmentionable, the obsession with the smelliest thing in the fridge, the complete indifference to the expensive food you researched for a week.

Save this one for the group chat.`,

// 28 d-06-faces
`Did you know? Dogs can read your face.

Give a dog a choice between a happy human face and an angry one, and they'll look at the happy one.

Researchers think it isn't just training. Thousands of years of living alongside us seem to have tuned dogs to human expressions in a way they aren't tuned to other dogs.

So the face you make when you come home? They noticed. They've always noticed.

Save this one for the group chat.`,

// 29 d-07-dream
`Did you know? Dogs dream, too.

They go through the same stages of sleep we do, including REM — which is when the paws start twitching, the muffled barks happen, and the tail moves while they're flat out.

Puppies and senior dogs tend to dream more often than adult dogs. The usual advice: let them finish. Waking a dreaming dog can leave them disoriented.

Save this one for the group chat.`,

// 30 d-08-whiskers
`Did you know? A dog's whiskers are touch sensors.

They pick up tiny movements of air, which helps a dog judge gaps, corners and what's in front of them in the dark. They sit deeper in the skin than ordinary hairs and are wired to nerves.

Which is the short version of: never trim them. They're equipment, not decoration.

Save this one for the group chat.`,

// 31 p-01-walk
`Same route. Same friend.

The corner where they have to stop. The tree that is somehow new every morning. The gate with the cat behind it. You could do this walk with your eyes closed, and some days you do.

The walk is not the chore in this house. It is the part of the day that belongs to both of you, and it is worth keeping: the route, the dates, the photos.

Where is yours? Show us the route in the comments.`,

// 32 p-02-street
`The street turns up.

A lead from every second house, a dog who knows exactly which gate has the friendly one, and the same twenty people you see every evening without ever planning it.

That is the whole idea behind a neighbourhood group: not a feed, just the people a few doors away, already outside.

Find yours at @SITE@`,

// 33 p-03-name
`Say "walk" and watch.

The head tilt. The ears. The sudden, total recall of every command they have ever ignored. You have not even picked up the lead yet.

Every dog has that one word. For most of them it is "walk". For some it is "car". For one we know, it is "cheese". One word does all that, so it is worth knowing exactly which one.

Tell us yours. We are collecting them.`,

// 34 p-04-photo
`The most important photo on your phone is the one you took by accident.

Not the one with the good light. The one where they are mid-yawn, or staring at you like you owe them money.

That is the face that goes on the ID card — the one someone shows at the gate, the vet or the shelter if the worst happens. It should not be somewhere in the camera roll.

Fill it in once at @SITE@, and it is there when you need it. Not before.`,

// 35 p-05-face
`A whole personality with ears.

The serious face that has never done anything wrong in its life. The one who looks personally betrayed by a bath. The one who knows exactly what they are doing and is choosing chaos anyway.

That is the face you would want on a poster, and the one the vet asks to see. One good photo covers both.

Tell us about the face you come home to. One photo, one line — we are not asking for much.`,

// 36 p-06-corgi
`Nobody sits here but her.

The dent in the cushion. The warm patch you find when you get up. The seat that is somehow always already taken, usually by someone upside down with her tongue out.

We design for households that have a spot like this in every room, and a pet who believes it is hers by law.

Tell us who owns the best seat in your house.`,

// 37 p-07-hello
`The ten-minute hello.

You are late. The day was long. There is nothing in the fridge. And then the door opens and none of it counts, because someone has been rehearsing this greeting since lunchtime.

The chin scratch. The lean into your leg. The full body wag that knocks the keys out of your hand. It is the same every day, which is exactly why it works.

Tell us how long your hello is.`,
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
