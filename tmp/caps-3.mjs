// Captions 38-56: end each one with the payoff, then an instruction.
import { readFileSync, writeFileSync } from 'node:fs'

const START = 38
const caps = [
// 38 p-08-belly
`Belly up means the walk can wait.

The flop. The paws curling over. The grin that says the negotiation is already over and you lost it in the first three seconds.

Some days the plan is a route and a lead. Some days the plan is the grass, the sun, and being a cushion with legs. Both are part of the care.

Tell us: is your pet the one who asks, or the one who decides?`,

// 39 p-09-trio
`Dogs. Cats. The ones in between.

A household rarely has just the one. There is the dog who runs the place, the cat who disagrees, and a small furry someone in the corner that everybody has agreed not to mention.

Each one needs the same record: name, photo, microchip, the vet's number, the next date due. PetLyfe keeps one for each of them.

One household, one place to keep every one of them straight.

Introduce them in the comments, and add their records at @SITE@`,

// 40 p-10-christmas
`Dressed up. Deeply unimpressed.

Antlers on the retriever. A hat on the spaniel. A bow on the cat, who has already worked out that this is temporary and is simply waiting you out.

Every December, the same negotiation, the same photographs, the same face that says "I am doing this for you". It is the photo you will still have in ten years.

Show us this year's photo. Antlers, hats, tinsel — we will not judge.`,

// 41 p-11-family
`The family photo, plus one.

The dog who was the whole family, and then had to make room. The one who now sits slightly to the side of the pram, taking the job of watching very seriously.

Nothing about the household got smaller. It just got one more person to look after, and one more looking after all of you. PetLyfe keeps a record for each of them.

Tell us how your pet took to a new baby — the good, the jealous, the funny.`,

// 42 p-12-small
`Small dog. Full-sized opinion.

She knows the route. She knows the gate with the cat behind it. She knows exactly where the walk is supposed to end, and she has a view about going any further.

Small pets are not smaller members of the household. They are the whole household, in a smaller coat.

Tell us about the smallest one in your house, and tell us what they run.`,

// 43 p-13-park
`You came for the dog.

And then, somewhere between the first lead-tangle and the fourth Sunday in a row, they became your people. The ones who know your pet's name before yours. The ones who hold the lead while you get a coffee.

Nobody tells you a dog comes with a social life. It is the best part of the deal.

Who did your pet introduce you to? Tag them.`,

// 44 p-14-space
`No such thing as personal space.

The nose in your ear while you are on a call. The chin on your shoulder the second you sit down. The stare from four centimetres away, at your plate, with total confidence.

They are not being rude. They are completely sure they belong next to you.

Tell us where they sit when you are working.`,

// 45 p-15-intro
`Nose to nose, then friends.

Dogs do the introduction properly: a curve in, a turn of the head, a sniff, a pause. No reaching over the top, no lead pulled tight, no rush.

The calm hello is the kind one. It also happens to be the one that lasts, so give them the minute.

Tell us how your pet met their best friend.`,

// 46 p-16-strut
`Not a walk. A strut.

Fresh from the groomer, brushed to a cloud, and completely aware of it. The lead is now a formality. This is a parade with one guest.

You booked the appointment for the knots and the nails. You got this face for the rest of the week.

Tell us the truth: do they know when they look good?`,

// 47 p-17-second
`Your dog has a second human.

The friend who looks after them when you are away, the neighbour who checks the gate, the one your dog hears before you do and loses their mind over.

Care is rarely one person. It is a small circle that knows the food, the vet, the fear of thunder and the spot on the couch, and every one of them should know the same facts.

Who is your pet's second human? Tag them — they have earned it.`,

// 48 p-18-walkforyou
`Some days the walk is for you.

Not the route, not the training, not the step count. The air, the field, the twenty minutes where nothing is asking anything of you and someone is very happy to be beside you.

The dog gets the walk. You get the quiet. Nobody has to book it.

Tell us what your walk fixes.`,

// 49 p-19-brush
`Ten minutes with the brush.

The hair on everything. The pile that grows beside you. The bit where they lean in and forget they were ever unsure about it.

Coat care is not only about the coat. It is ten minutes of being looked at closely and enjoying every second of it.

Tell us your routine — the brush, the nails, the bath-time negotiation.`,

// 50 p-20-cold
`Cold hands. Warm dog.

The coat by the door. The lead you put on with gloves. The first fifty metres where you question every choice, and then the dog finds something worth sniffing and you both forget the temperature.

Winter walks are shorter. They still count, and they still go on the record.

Tell us the coldest walk you have done for them.`,

// 51 p-21-nails
`Small job. Big trust.

Nails are not the glamorous part. They are the part where someone has to be still, and where a dog has to decide you are safe to hold their paw.

Slow, calm, a break if they need one. Two nails today is still two nails, and the next person should know that.

That is the kind of detail worth writing down. Start their record at @SITE@, then tell us how you and your dog handle the clippers.`,

// 52 p-22-teeth
`You know this face.

Half smile, half reminder that they have teeth and opinions, usually delivered from your knee.

It is also the face that would go on the poster, which is why one good photo on the record matters.

Drop yours in the comments. Extra credit for the ones where the eyes disagree with each other.`,

// 53 p-23-hands
`The bit they do not love, done gently.

A hand under the chin, one paw at a time, and no hurry. Some dogs need a break halfway; some need the clippers to be the least interesting thing in the room.

Vet visits and the next date due go on one record, so the next person knows what your dog will and will not sit for.

Tell us: what is the job your dog would vote to skip?`,

// 54 p-24-puppy
`Nowhere to be.

No walk to finish, no cue to learn, nothing to prove. A puppy, a patch of low winter sun, and the two minutes where the day stops asking for anything.

Rest is part of care too. It just does not show up on a list.

Tell us what your dog does when nobody needs them.`,

// 55 p-25-studio
`Worth framing.

A good photo is not vanity. It is the face that goes on the record, on the card, on the poster nobody wants to make, and on the wall ten years from now.

A plain wall, soft light, a treat in your hand and twenty minutes of patience.

Do you have a proper portrait of yours, or only camera-roll chaos? Put the best one on the record at @SITE@`,

// 56 p-26-corgi
`Up on two.

Nobody taught them that. They tried it once, the room laughed, and it became a personality.

Every dog invents one thing the household cannot explain, and every one of them is worth a photo.

Tell us what your dog's is.`,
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
