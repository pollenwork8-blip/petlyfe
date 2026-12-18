import { readFileSync, writeFileSync } from 'node:fs'

const DESIRE = {
  'x-01-teaser': 'One app on your phone, ready when someone asks.',
  'x-02-teaser': 'Made from what you already saved, in your hand.',
  'x-03-teaser': 'One record, at the vet, the gate or the shelter.',
  'd-01-nose': 'One of a kind, like the photo you keep of them.',
  'd-02-eyelids': 'A sleepy dog is still watching out for you.',
  'd-03-paws': 'On a hot day, walk in the cool of the morning.',
  'd-04-born': 'The first weeks are smell and touch. Keep the date.',
  'd-05-taste': 'A smelly dinner is not fussiness. It is taste.',
  'd-06-faces': 'They are reading you, so say it with your face.',
  'd-07-dream': 'A twitching sleeper is dreaming. Now you know.',
  'd-08-whiskers': 'Leave them alone, and tell the groomer the same.',
  'p-01-walk': 'Six in the evening, every day, and a record of the run.',
  'p-02-street': 'The group that turns up when your dog is out.',
  'p-03-name': 'The word they know best, ready on their record.',
  'p-04-photo': 'The photo you would need, already in the right place.',
  'p-05-face': 'One face, a hundred looks. Keep the best of them.',
  'p-06-corgi': 'The dent stays, and the record says who made it.',
  'p-07-hello': 'Ten minutes of that is worth the walk home.',
  'p-08-belly': 'Furniture or not, dinner is still at six.',
  'p-09-trio': 'Every pet in the house, on one account.',
  'p-10-christmas': 'Nobody asked for the hat. The photo stays.',
  'p-11-family': 'Two of them now, and one record either way.',
  'p-12-small': 'A route, a routine, and a record that keeps both.',
  'p-13-park': 'You came for the dog. You stayed for the people.',
  'p-14-space': 'The nose in your ear is the whole relationship.',
  'p-15-intro': 'Give them the minute. It is the introduction.',
  'p-16-strut': 'A strut like that deserves a photo that lasts.',
  'p-17-second': 'Two people who would both come running.',
  'p-18-walkforyou': 'The half hour that resets the day, kept on record.',
  'p-19-brush': 'Ten minutes, and a coat that stays that way.',
  'p-20-cold': 'Cold hands, warm dog, and a walk worth it.',
  'p-21-nails': 'Care is mostly this: patience with a deadline.',
  'p-22-teeth': 'Between a smile and a warning. Send us yours.',
  'p-23-hands': 'Slowly, with a break halfway. That is the job.',
  'p-24-puppy': 'A patch of winter sun, and nowhere to be.',
  'p-25-studio': 'The face for the file, the poster and the wall.',
  'p-26-corgi': 'Two paws up is a request, and it works.',
  'p-27-collie': 'Every time you walk in, like the first time.',
  'p-28-apricot': 'A hundred small rewards, and a name said kindly.',
  'p-29-bowl': 'Take the photo. You will want the size of them.',
  'p-30-peek': 'A new place, and the last step taken alone.',
  'p-31-teal': 'A coat for a small dog and a cold morning.',
  'p-32-bench': 'Ten minutes on a bench is the best part of the day.',
  'p-33-vizsla': 'Nobody teaches a dog to ask. Listen.',
  'p-34-crate': 'A bed for a fortnight, a complaint ever since.',
  'p-35-highfive': 'Encouragement, repeated, and a hand up.',
}

const file = 'scripts/build-social.mjs'
let src = readFileSync(file, 'utf8')
const PREFIX = "    body: '"
let done = 0

for (const [id, desire] of Object.entries(DESIRE)) {
  const idPos = src.indexOf(`id: '${id}'`)
  if (idPos < 0) throw new Error('no id ' + id)
  const start = src.indexOf(PREFIX, idPos)
  if (start < 0 || start - idPos > 4000) throw new Error('no body for ' + id)
  let i = start + PREFIX.length
  while (i < src.length && !(src[i] === "'" && src[i - 1] !== '\\')) i++
  const literal = src.slice(start + PREFIX.length, i)
  if (!src.startsWith("',", i)) throw new Error('unexpected end for ' + id)
  if (/\|\s*\[/.test(literal.slice(0, 2))) throw new Error('already an array: ' + id)
  src = src.slice(0, start) + `    body: ['${literal}', '${desire}'],` + src.slice(i + 2)
  done++
}

writeFileSync(file, src)
console.log('added a desire line to', done, 'cards')
