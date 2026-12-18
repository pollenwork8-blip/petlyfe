#!/usr/bin/env python3
"""One-off copy-quality pass over scripts/build-social.mjs.

Rewrites every caption, the carousel notes and captions, and the preview,
README and calendar copy. Also removes the hand-written post alt fields and
switches every alt text to the new postAlt()/slideAlt() builders. Exits before
writing if any anchor is missing or appears more than once.
"""
from pathlib import Path
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / 'scripts' / 'build-social.mjs'
BACKUP = ROOT / 'tmp' / 'build-social.before-quality.mjs'

shutil.copyfile(TARGET, BACKUP)
s = TARGET.read_text(encoding='utf-8')
original = s


def sub(old, new, label):
    global s
    count = s.count(old)
    if count != 1:
        print(f'FAIL {label}: expected 1 match, found {count}')
        sys.exit(1)
    s = s.replace(old, new, 1)


POST_CAPTIONS = {
    'n-01-meet': r"""One record. Every pet.

The vaccination card is in a drawer. The microchip number is in a photo. The one picture you would need is somewhere in the camera roll.

PetLyfe puts all of it on one record: the jabs, the chip, the files and the photo. From that record come the ID card and the lost-pet poster, ready before the vet, the gate or the shelter asks.

Join the waitlist at ${SITE}. We will tell you the moment PetLyfe opens.""",
    'n-02-file': r"""You fill in the profile once: photo, breed, microchip, your number.

Everything else is made from it: an ID card for the vet’s desk, vaccination records with the next date due, a lost-pet poster you can print, and a group for your street.

Four things from one form, ready before you need them.

Join the waitlist at ${SITE}.""",
    'n-03-care': r"""Get on the list.

The first 25 people on the list get PetLyfe Plus for life for R49, once. Everyone else on the list hears from us first when PetLyfe opens.

We ask for your email and your phone number, and nothing else. No payment now, and we use them only to tell you when PetLyfe opens.

Join the waitlist at ${SITE}.""",
    't-01-meet': r"""How did you two meet?

The adoption form you filled in twice because you got one question wrong. The friend whose dog had puppies. A car park at 9pm and a decision that took about four seconds. The shelter dog who walked past everyone else and sat down in front of you.

We want the whole story, including the version you tell at braais.

Tell us in the comments. And if there is a pet asleep on your feet right now, join the waitlist at ${SITE} so their record is ready when PetLyfe opens.""",
    't-02-choose': r"""Be honest: what actually made you choose them?

For some of us it was the eyes. For some, a name on a shelter page. For a few, it was that nobody else wanted the anxious one, and that felt like reason enough.

And sometimes there was no reason at all. A friend needed someone to take the dog, and suddenly you had a dog.

The reason is worth keeping, next to the photo and the day they came home.

Tell us in the comments, and join the waitlist at ${SITE}.""",
    't-03-changed': r"""How has your life changed since they arrived?

Not the big answer. The small one.

You wake up earlier and you do not mind. The walk after supper became the best part of the day. Your camera roll is almost all one face. You plan around a creature who has no idea what a plan is.

The small things are the ones you forget first. A record keeps the dates, the photos and the firsts.

Tell us the small thing in the comments. And join the waitlist at ${SITE} so their record is ready from day one.""",
    't-04-breed': r"""So what’s their breed? And what do they think they are?

Purebred with papers. A rescue special. A mix the vet wrote down as “other” and moved on. Or a small dog who is absolutely certain they are a wolf.

Tell us the breed, and the one thing that gives it away: the nose that never leaves the ground, the herding of children, the bark that arrives before the doorbell.

Whatever the paperwork says, the record holds the truth. The breed, the birthday, the chip, the photo.

Tell us in the comments, and join the waitlist at ${SITE}.""",
    't-05-name': r"""Their name. And the story behind it.

Some are named after a grandparent who would have loved them. Some after a song, a food, a character, or the street where they were found. One of us knows a dog called Kitchen, and honestly, it suits him.

The second question matters too: do they actually come when you call it, or only when they feel like it?

The name and the story belong next to the photo and the dates.

Tell us in the comments, and join the waitlist at ${SITE}.""",
    't-06-quirk': r"""What’s the one thing only they do?

The three spins before dinner. The paw on your arm the second you pick up the phone. The one spot on the couch that has been theirs since day one. The greeting at the gate that could wake the street.

Those are also the things you would want the sitter to know, and the ones you never think to write down.

Tell us the thing you would recognise from a hundred dogs. We want the ones that make no sense to anyone else. And join the waitlist at ${SITE} so their record is ready when it matters.""",
    't-07-taught': r"""What did they teach you?

Patience, for a start. That a walk fixes more than it has any right to. That being needed and being wanted are two different things, and you will take either.

Ours taught us to slow down at the corner, every single time, because that is where the interesting smells are.

Tell us what yours taught you in the comments. We are taking notes. And join the waitlist at ${SITE}.""",
    't-08-goodest': r"""Show us the goodest one.

The dog who waits by the gate from 4pm. The cat who runs the house and lets you live in it. The one on your lock screen, your wallpaper and your mother’s fridge.

That photo is already the best one you have. It belongs on their record, not only on your phone.

Tag them, post them, or bring them into the comments. And join the waitlist at ${SITE} so the photo has a home when PetLyfe opens.""",
    't-09-heard': r"""Where did you hear about us?

We are asking properly, because it is the one thing we cannot see from here.

A friend who sent the link. The vet’s waiting room, with someone showing the ID card on their phone. A groomer who will not stop talking about it. The poster at the park gate. A comment under a photo of a dog who looked exactly like yours.

None of those answers are wrong, and the boring ones are the most useful. “A friend” and “a post” tell us two very different things about where to put the next bit of work.

So tell us where you found us. And if you have been here since the first week, say so. We would like to know who you are. If you are new, join the waitlist at ${SITE}.""",
    'd-01-nose': r"""Did you know? No two dog noses are the same.

The pattern of ridges and creases on a dog’s nose is as individual as a human fingerprint, right down to the detail that a nose print can be used to identify a dog. Researchers have photographed the same dogs months apart and found the pattern unchanged.

So the next time that nose pushes into your face at 6am, remember: it is a one-off. Nobody else has one.

Save this for the group chat, then go and look at that nose up close.""",
    'd-02-eyelids': r"""Did you know? Dogs have three eyelids.

Two you can see, and a third tucked into the inner corner of each eye: the haw, or nictitating membrane. It sweeps across the eye to clear dust and keep it moist.

Watch a sleepy dog and you will catch it. It is also what your vet is gently checking when they look at the inner corner.

Save this for the group chat, and watch your dog drift off tonight.""",
    'd-03-paws': r"""Did you know? Dogs sweat through their paws.

Almost all of a dog’s cooling happens through panting. The sweat glands they do have sit in their paw pads, which is why you sometimes see small damp paw prints on a hot day.

A simple test for the walk: if the tar is too hot for the back of your hand, it is too hot for their feet. Walk early, walk late, carry water.

Save this one, and test the tar before the next walk.""",
    'd-04-born': r"""Did you know? Puppies are born deaf and blind.

Their eyes usually open at around two weeks old, and hearing arrives shortly after. Until then, the whole world is smell, warmth and touch.

That is why the first weeks are about a calm space and gentle handling. A puppy who seems unbothered by noise at eight weeks may still startle at twelve.

Save this for the group chat, and keep those first weeks quiet.""",
    'd-05-taste': r"""Did you know? Dogs have about 1,700 taste buds. We have around 9,000.

They are not under-equipped. They are built differently: far fewer taste buds, and a nose with hundreds of millions of scent receptors against our few million.

That explains a lot. The roll in something unmentionable. The obsession with the smelliest thing in the fridge. The complete indifference to the expensive food you researched for a week.

Save this for the group chat. It explains the smelly roll.""",
    'd-06-faces': r"""Did you know? Dogs can read your face.

Give a dog a choice between a happy human face and an angry one, and they will look at the happy one.

Researchers think it is not just training. Thousands of years of living beside us seem to have tuned dogs to human expressions in a way they are not tuned to other dogs.

So the face you make when you come home? They noticed. They have always noticed.

Save this for the group chat. Then look at your dog. They are reading you right now.""",
    'd-07-dream': r"""Did you know? Dogs dream, too.

They go through the same stages of sleep we do, including REM. That is when the paws twitch, the muffled barks happen and the tail moves while they are flat out.

Puppies and senior dogs tend to dream more often than adult dogs. The usual advice: let them finish. Waking a dreaming dog can leave them disoriented.

Save this for the group chat, then let the dreamer finish.""",
    'd-08-whiskers': r"""Did you know? A dog’s whiskers are touch sensors.

They pick up tiny movements of air, which helps a dog judge gaps, corners and what is in front of them in the dark. They sit deeper in the skin than ordinary hairs and are wired to nerves.

Which is the short version of: never trim them. They are equipment, not decoration.

Save this for the group chat. And tell your groomer: leave the whiskers.""",
    'p-01-walk': r"""Same route. Same friend.

The corner where they have to stop. The tree that is somehow new every morning. The gate with the cat behind it. You could do this walk with your eyes closed, and some days you do.

The walk is not the chore in this house. It is the part of the day that belongs to both of you. Worth keeping: the route, the dates, the photos.

Where is yours? Show us the route in the comments.""",
    'p-02-street': r"""The street turns up.

A lead from every second house, a dog who knows exactly which gate has the friendly one, and the same neighbours you see every evening without ever planning it.

That is the whole idea behind a neighbourhood group: not a feed, just the people a few doors away, already outside.

Join the waitlist at ${SITE} and bring your street with you.""",
    'p-03-name': r"""Say “walk” and watch.

The head tilt. The ears. The sudden recall of every command they have ever ignored, and you have not even picked up the lead yet.

Every dog has that one word. For most, it is “walk”. For some, “car”. For one we know, “cheese”. One word does all that, so it is worth knowing exactly which one.

Tell us yours in the comments. We are collecting them.""",
    'p-04-photo': r"""The most important photo on your phone is the one you took by accident.

Not the one with the good light. The one where they are mid-yawn, or staring at you like you owe them money.

That is the face that goes on the ID card, the one someone shows at the gate, the vet or the shelter if the worst happens. It should not be buried in the camera roll.

Join the waitlist at ${SITE}, so the photo is ready before you need it.""",
    'p-05-face': r"""A whole personality, with ears.

The serious face that has never done anything wrong in its life. The one who looks personally betrayed by a bath. The one who knows exactly what they are doing and is choosing chaos anyway.

That is the face you would want on a poster, and the one the vet asks to see. One good photo covers both.

Tell us about the face you come home to. One photo, one line. We are not asking for much.""",
    'p-06-corgi': r"""Nobody sits here but her.

The dent in the cushion. The warm patch you find when you get up. The seat that is somehow always taken, usually by someone upside down with her tongue out.

Every house like this has the same rule: the best seat belongs to the one with four legs.

Tell us who owns the best seat in your house.""",
    'p-07-hello': r"""The ten-minute hello.

You are late. The day was long. There is nothing in the fridge. Then the door opens and none of it counts, because someone has been rehearsing this greeting since lunchtime.

The chin scratch. The lean into your leg. The full-body wag that knocks the keys out of your hand. It is the same every day, which is exactly why it works.

Tell us how long your hello is.""",
    'p-08-belly': r"""Belly up means the walk can wait.

The flop. The paws curling over. The grin that says the negotiation is over and you lost it in the first three seconds.

Some days the plan is a route and a lead. Some days it is the grass, the sun, and being a cushion with legs. Dinner is the only appointment that cannot move.

Tell us: is your pet the one who asks, or the one who decides?""",
    'p-09-trio': r"""Dogs. Cats. The ones in between.

A house rarely has just the one. There is the dog who runs the place, the cat who disagrees, and a small furry someone in the corner that everybody has agreed not to mention.

Each one needs their own record: name, photo, microchip, the vet’s number, the next date due. PetLyfe keeps one for every pet in the house.

Introduce your lot in the comments, and join the waitlist at ${SITE}.""",
    'p-10-christmas': r"""Dressed up. Deeply unimpressed.

Antlers on the retriever. A hat on the spaniel. A bow on the cat, who has already worked out that this is temporary and is simply waiting you out.

Every December brings the same negotiation, the same photographs, the same face that says “I am doing this for you”. It is the photo you will still have in ten years.

Show us this year’s photo. Antlers, hats, tinsel. We will not judge.""",
    'p-11-family': r"""The family photo, plus one.

The dog who was the whole family, and then had to make room. The one who now sits just to the side of the pram, taking the job of watching very seriously.

Nothing about the household got smaller. It just grew: one more person to look after, and one more pair of eyes on the pram.

Tell us how your pet took to a new baby: the good, the jealous, the funny.""",
    'p-12-small': r"""Small dog. Full-sized opinion.

She knows the route. She knows which garden has the best smells. She knows exactly where the walk is supposed to end, and she has a view about going any further.

Small pets are not smaller members of the household. They are the whole household, in a smaller coat.

Tell us about the smallest one in your house, and what they run.""",
    'p-13-park': r"""You came for the dog.

Then, somewhere between the first lead-tangle and the fourth Sunday in a row, the others became your people. The ones who know your pet’s name before yours. The ones who hold the lead while you get a coffee.

Nobody tells you a dog comes with a social life. It is the best part of the deal.

Who did your pet introduce you to? Tag them.""",
    'p-14-space': r"""No such thing as personal space.

The nose in your ear while you are on a call. The chin on your shoulder the second you sit down. The stare from four centimetres away, aimed at your plate, with total confidence.

They are not being rude. They are completely sure they belong next to you.

Tell us where they sit when you are working.""",
    'p-15-intro': r"""Nose to nose, then friends.

Dogs do the introduction properly: a curve in, a turn of the head, a sniff, a pause. No hand reaching over the top, no lead pulled tight, no rush.

The calm hello is the kind one, and it is also the one that lasts. Give them the minute.

Tell us how your pet met their best friend.""",
    'p-16-strut': r"""Not a walk. A strut.

Fresh from the groomer, brushed to a cloud, and completely aware of it. The lead is now a formality. This is a parade with one guest.

You booked the appointment for the knots and the nails. You got this face for the rest of the week.

Tell us the truth: do they know when they look good?""",
    'p-17-second': r"""Your dog has a second human.

The friend who looks after them when you are away. The neighbour who checks the gate. The one your dog hears before you do and loses their mind over.

Care is rarely one person. It is a small circle that knows the food, the vet, the fear of thunder and the spot on the couch. Everyone in that circle should know the same facts.

Who is your pet’s second human? Tag them. They have earned it.""",
    'p-18-walkforyou': r"""Some days the walk is for you.

Not the route, not the training, not the step count. The air, the field, the half hour where nothing asks anything of you and someone is very happy to be beside you.

The dog gets the walk. You get the quiet. Nobody has to book it.

Tell us what your walk fixes.""",
    'p-19-brush': r"""Ten minutes with the brush.

The hair on everything. The pile that grows beside you. The bit where they lean in and forget they were ever unsure about it.

Coat care is not only about the coat. It is ten minutes of being looked at closely and enjoying every second.

Tell us your routine: the brush, the nails, the bath-time negotiation.""",
    'p-20-cold': r"""Cold hands. Warm dog.

The coat by the door. The lead you clip on with gloves. The first fifty metres where you question every choice, and then the dog finds something worth sniffing and you both forget the temperature.

Winter walks are shorter. They still count, and they still go on the record.

Tell us the coldest walk you have done for them.""",
    'p-21-nails': r"""Small job. Big trust.

Nails are not the glamorous part. They are the part where someone has to hold still, and where a dog has to decide you are safe to hold their paw.

Slow, calm, a break if they need one. Two nails today is still two nails, and the next person should know that.

That is the kind of detail worth writing down. Join the waitlist at ${SITE}, and tell us how you and your dog handle the clippers.""",
    'p-22-teeth': r"""You know this face.

Half smile, half reminder that they have teeth and opinions, usually delivered from your knee.

It is also the face that would go on the poster, which is why one good photo on the record matters.

Drop yours in the comments. Extra credit for the ones where the eyes disagree with each other.""",
    'p-23-hands': r"""The bit they do not love, done gently.

A hand under the chin, one paw at a time, and no hurry. Some dogs need a break halfway. Some need the clippers to be the least interesting thing in the room.

Vet visits and the next date due go on one record, so the next person knows what your dog will and will not sit for.

Tell us: what is the job your dog would vote to skip?""",
    'p-24-puppy': r"""Nowhere to be.

No walk to finish, no cue to learn, nothing to prove. A puppy, a patch of low winter sun, and two minutes where the day stops asking for anything.

Rest is part of care too. It just does not show up on a list.

Tell us what your dog does when nobody needs them.""",
    'p-25-studio': r"""Worth framing.

A good photo is not vanity. It is the face that goes on the record, on the card, on the poster nobody wants to make, and on the wall ten years from now.

A plain wall, soft light, a treat in your hand and twenty minutes of patience.

Do you have a proper portrait of yours, or only camera-roll chaos? Join the waitlist at ${SITE} so the best one has a home.""",
    'p-26-corgi': r"""Up on two.

Nobody taught them that. They tried it once, the room laughed, and it became a personality.

Every dog invents one thing the household cannot explain, and every one of them is worth a photo.

Tell us what your dog’s is.""",
    'p-27-collie': r"""Face to face.

The greeting starts before you are through the door: the whole body, the lean, the nose against your cheek.

You have been gone ten minutes or ten hours. As far as they are concerned, it is the same amount of time.

Tell us who greets you like this.""",
    'p-28-apricot': r"""Coming toward you.

A puppy who decides you are the most interesting thing on the street is not luck. It is a hundred small rewards, a name said kindly, and never a scolding for coming back.

Inside first, then the garden, then the road with a lead on. Slow steps are still progress.

Tell us how you taught yours to come.""",
    'p-29-bowl': r"""Started out in a bowl.

Same dog, same bowl, a couple of years apart. The bowl stayed the same size. They did not.

Take the photo now: the paws, the ears, the way they fit in your arms. Put the birthday on the record, so the next vet visit does not have to guess their age.

Send us the before and after.""",
    'p-30-peek': r"""Half in, half out.

A new place, a new person, a new noise. The kindest thing you can do is not pull.

Crouch, wait, and let them come the last step on their own. Confidence is built at the pace of the dog, and a shy one may need more than one visit.

Tell us what your shy one needs.""",
    'p-31-teal': r"""Dressed for it.

A coat is not a costume when the dog is small and the morning has teeth. Short legs, a thin coat, a low body: three reasons a jersey earns its place by the door.

Fit matters more than the colour. It should cover the back, leave the tail and the toilet clear, and never rub under the arms.

Does yours wear one? Show us the fit.""",
    'p-32-bench': r"""They wait for you.

Ten minutes on a bench. A call that could have been a message. A lead looped round your wrist and a dog who has decided that this, right here, is still the best part of the day.

They are not keeping score. That is the whole point, and it is why the ten minutes are worth more than the call.

Tell us what they do while you are on the phone.""",
    'p-33-vizsla': r"""The look up.

Head tilted, eyes on your face, one question on repeat: is this for me?

Nobody teaches a dog to ask. They ask from the first week. All they need is someone who notices, and who answers the same way every time.

Tell us what yours asks for most.""",
    'p-34-crate': r"""Outgrew the box.

It was a bed for a fortnight. Now it is a place to stand with your paws over the edge and complain about the service.

They grow that fast. Take the photo while the paws still fit.

Tell us what yours outgrew first: the bed or the basket?""",
    'p-35-highfive': r"""Good job.

A hand up, a treat, a voice that means it. That is the whole method: something worth doing, and someone glad you did it.

Praise is not a reward you run out of. It is the cheapest thing in the house, and the one that works.

Tell us the trick your dog is proudest of.""",
}

CAROUSEL_NOTES = {
    'car-setup': r"""The five-slide setup: one profile, and the rest of the app fills itself in.""",
    'car-day': r"""Safety first: the records, the lost-pet poster and the tracking screen, shown where they live in the app.""",
    'car-street': r"""The neighbourhood carousel: groups, neighbour-picked services and what the month actually costs.""",
    'car-claims': r"""The save-this set: one reason a claim fails, the four things insurers ask for, and the checklist inside PetLyfe. Seven slides on real dog photos.""",
}

CAROUSEL_CAPTIONS = {
    'car-what': r"""What PetLyfe is.

One account for a pet’s whole care: the jabs, the microchip, the files and the photo, turned into an ID card and a lost-pet poster.

It exists because paperwork fails at the worst hour. The card is in a drawer, the chip number is in a photo, and the one picture you need is somewhere in the camera roll.

It is for dogs, cats and every pet in the house, not only the one with the lead. The goal is simple: every pet has a record that is ready, and every owner knows where it is.

PetLyfe opens soon. The first 25 people on the list get PetLyfe Plus for life for R49, once. Join the waitlist at ${SITE}.""",
    'car-setup': r"""Start with your pet.

One profile — name, breed, birthday, the microchip — and the rest of the app fills itself in: the ID card, the vaccine dates, the paperwork the vet asks for.

The profile, the vaccine dates, the files. Three screens, and the setup is done. After that it is there when someone asks.

Join the waitlist at ${SITE}.""",
    'car-day': r"""For the day it matters.

Nobody opens an app on a good day. They open it at the vet’s desk, at the gate, or in the hour a dog gets out.

So it is already saved: the whole history, the microchip, the printable poster that works with no signal, and the walk on the map.

That is the point of doing it now, while the day is quiet.

Join the waitlist at ${SITE}.""",
    'car-street': r"""Your street, not a feed.

One group per estate, for the people a few doors away: a vet tip, the groomer who is good with anxious dogs, and neighbours who will walk the block when it matters.

No algorithm. Just the people already outside.

Join the waitlist at ${SITE} and bring your street with you.""",
    'car-vet': r"""The vet asks for the file.

Not “do you have the card?” The whole file: every vaccination with the date on it, the treatments, the weight they wrote down last time, the scan of the adoption papers.

It is already on the pet. Three screens, and you hand over the phone.

Join the waitlist at ${SITE}, so the next visit is easier.""",
    'car-multi': r"""Two pets, one account.

Adding the second one is quick: name, photo, birthday. Then nothing gets mixed up.

Two vaccine histories. Two sets of files. Two posters, each with the right face on it. The vet asks about one dog, and you are not scrolling past the other one’s records to find the answer.

Join the waitlist at ${SITE} and add the second one when PetLyfe opens.""",
    'car-poster': r"""The poster, made before you need it.

Nobody builds a lost-pet poster calmly. It gets done at nine at night, on a phone, with a photo of the wrong shape and a number typed from memory.

Make it on a good day instead. The profile has the photo and the microchip, the alert fills in the rest, and the poster prints with no signal at all. Then it sits there, finished, until the day you hope never comes.

Join the waitlist at ${SITE}, on a good day.""",
    'car-track': r"""The tracker, before it goes on sale.

There is no price yet, so there is nothing to buy. The waitlist asks for two things: the collar colour you want, and an email to tell you when it launches in March.

No payment and no card details. Delivery details come when the price is set, and live tracking switches on only when you activate the tracker in the app. Your colour and email simply go on the waitlist.

Join the waitlist at ${SITE}/tracker.""",
    'car-claims': r"""Let’s talk insurance.

When your pet is sick, you tap your card, take the slip and go home. Two weeks later the claim comes back declined, and it is not always about your policy. One missing document can be enough.

Save this. Before you pay the vet, ask for:

1. An itemized invoice. Every consultation, injection, scan and tablet, line by line, with the vet’s SAVC registration number.
2. The clinical or SOAP notes, with the exact date the symptoms started. That is how the insurer checks it is not a pre-existing condition.
3. Pre-authorisation for a surgery, an X-ray or a scan, and a script or a dispensing label for take-home medicine.
4. The date your claim window closes. Each insurer sets its own deadline, so check your policy. Miss it and you lose the money.

PetLyfe keeps the checklist in one place: what to ask reception before you pay, what is still missing, how many days are left, and one packet to send.

PetLyfe opens soon. Join the waitlist at ${SITE}. The link is in our bio.""",
}

# ---------------------------------------------------------------- posts block
start = s.index('const posts = [')
end = s.index('const byTrack =', start)
block = s[start:end]

for pid, caption in POST_CAPTIONS.items():
    anchor = f"id: '{pid}',"
    if block.count(anchor) != 1:
        print(f'FAIL post {pid}: anchor count {block.count(anchor)}')
        sys.exit(1)
    idx = block.index(anchor)
    cap_start = block.index('    caption: `', idx)
    content_start = cap_start + len('    caption: `')
    close = block.index('`,', content_start)
    block = block[:content_start] + caption + block[close:]

# Every post now gets alt text built from its fields; remove the old one-line alt fields.
block, removed = re.subn(r"^    alt: '[^\n]*\n", '', block, flags=re.M)
if removed != 55:
    print(f'FAIL post alt removal: expected 55, removed {removed}')
    sys.exit(1)
if block.count("id: '") != 55:
    print(f'FAIL post count after edit: {block.count("id: \'")}')
    sys.exit(1)

s = s[:start] + block + s[end:]

# ------------------------------------------------------------- carousels block
start = s.index('const carousels = [')
end = s.index('const PAD2', start)
block = s[start:end]

for cid, caption in CAROUSEL_CAPTIONS.items():
    anchor = f"id: '{cid}',"
    if block.count(anchor) != 1:
        print(f'FAIL carousel {cid}: anchor count {block.count(anchor)}')
        sys.exit(1)
    idx = block.index(anchor)
    cap_start = block.index('    caption: `', idx)
    content_start = cap_start + len('    caption: `')
    close = block.index('`,', content_start)
    block = block[:content_start] + caption + block[close:]

for cid, note in CAROUSEL_NOTES.items():
    anchor = f"id: '{cid}',"
    idx = block.index(anchor)
    note_start = block.index("    note: '", idx)
    content_start = note_start + len("    note: '")
    close = block.index("',\n", content_start)
    block = block[:content_start] + note + block[close:]

s = s[:start] + block + s[end:]

# ------------------------------------------------------------ helpers and alts
sub(
    "const postNumber = (post) => {\n  const index = byTrack(post.track).indexOf(post)\n  return String(index + 1).padStart(2, '0')\n}\n\nfunction postHtml(post) {",
    r"""const postNumber = (post) => {
  const index = byTrack(post.track).indexOf(post)
  return String(index + 1).padStart(2, '0')
}

const TONE_LABEL = { cream: 'cream', lime: 'lime green', orange: 'orange', rose: 'rose pink' }
const plainText = (value) => String(value).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
const stop = (text) => (/[.!?]$/.test(text) ? '' : '.')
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
  const kind = post.track === 'dyk' ? '“Did you know”' : post.track === 'tellus' ? '“Tell us”' : TRACKS[post.track].title
  let alt = `PetLyfe ${kind} post on ${tone}. Headline: “${head}”${stop(head)}`
  if (body) alt += ` Body copy: “${body}”${stop(body)}`
  if (post.things) alt += ` List: ${post.things.join(', ')}.`
  return alt
}

/** Alt text for a carousel slide. Photo slides get the full copy; the bespoke copy on screen slides stays. */
const slideTone = (slide) => (slide.tone === 'forest' || slide.kind === 'cta' ? ', on forest green' : '')
function slideAlt(car, slide, index) {
  if (!slide.photo) return slide.alt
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

function postHtml(post) {""",
    'insert postAlt and slideAlt helpers',
)

sub(
    " *   teaser  — three cards that run before launch, one brand colour each.\n *   launch  — the nine launch posts. The promise: we care.\n *   tellus  — questions that get people writing in the comments.\n *   dyk     — \"did you know\" facts, saved and shared.",
    " *   intro   — three cards that open the feed and end on the waitlist.\n *   tellus  — questions that get people writing in the comments.\n *   dyk     — \"did you know\" facts, saved and shared.\n *   photo   — real pictures, one short story each.",
    'script header tracks',
)

sub(
    "note: 'One true fact per card, checked against the sources named at the bottom of this page. Made to be saved.',",
    "note: 'One true fact per card, checked against the sources at the bottom of the calendar. Made to be saved.',",
    'dyk track note',
)
sub(
    "note: 'Real pictures, one line each. The image takes the top of the card and the type sits under it, so a photo never crops a headline.',",
    "note: 'Real pictures, one story each. The photo leads and the type sits below it, so a face never ends up under a headline.',",
    'photo track note',
)

sub('    alt: row.post.alt,', '    alt: postAlt(row.post),', 'downloads alt')
sub('_${slide.alt}_`', '_${slideAlt(car, slide, index)}_`', 'captions carousel alt')
sub(
    'alt="${escapeAttr(slide.alt || \'\')}" width="1080" height="1350" loading="lazy"',
    'alt="${escapeAttr(slideAlt(car, slide, index))}" width="1080" height="1350" loading="lazy"',
    'gallery carousel alt',
)
sub(
    '<img src="exports/${post.id}.png" alt="${escapeAttr(post.alt)}" width="1080" height="1350" loading="lazy">',
    '<img src="exports/${post.id}.png" alt="${escapeAttr(postAlt(post))}" width="1080" height="1350" loading="lazy">',
    'gallery post image alt',
)
sub(
    '<p class="alt"><b>Alt text</b> ${post.alt}</p>',
    '<p class="alt"><b>Alt text</b> ${postAlt(post)}</p>',
    'gallery post alt paragraph',
)

# ------------------------------------------------------------- calendar themes
THEMES = {
    'Stories month. Names, quirks and lessons — the posts that get saved and sent to a friend.':
        'Three questions, two facts and three photo stories: why we chose them, how life changed, and what breed they are.',
    'The last fully designed month in the middle of the plan: names, quirks and lessons, with three pictures in different compositions.':
        'Names, quirks and lessons: three questions, three facts and two photo stories, with the camera-roll photo every pet needs.',
    'Autumn, and the fullest month of pictures: the small one, the park crowd, the park hello and the brush, each in a different composition.':
        'Autumn, and the fullest month of pictures: five photo stories, from the small dog to the park crowd, between two facts and one question.',
    'Winter. The cold walk, the strut, the second human and the half hour that belongs to you, around the tracker waitlist and the next date on the card.':
        'Winter. The cold walk, the strut, the second human and the half hour that belongs to you, around the tracker waitlist and the next vaccination date.',
    'Midwinter. The small jobs, the faces and the quiet, with the last ideas to write before spring.':
        'Midwinter. Small jobs, big trust, quiet afternoons and one question, with the last ideas to write before spring.',
    'The last of the pictures: a puppy who outgrew the bowl and two small dogs dressed for the weather.':
        'The last of the pictures: a puppy who outgrew the bowl, one half in, one dressed for the weather, and a seasonal note.',
    'Spring. Four faces, and the questions that come with longer days.':
        'Spring. Four faces, one question and two product notes, as the days get longer.',
}
for old, new in THEMES.items():
    sub(f"theme: '{old}',", f"theme: '{new}',", f'theme: {old[:40]}')

# ------------------------------------------------------------ calendar copy/facts
FACT_SOURCES = r"""const FACT_SOURCES = [
  ['Nose prints', 'Research imaging 60 dogs across 18 breeds found unique, stable nose patterns (PMC8697952); a second study followed ten beagles over ten months (PMC8468693).'],
  ['Taste buds', 'Dogs about 1,700, humans about 9,000 (PetMD; American Kennel Club; Whole Dog Journal).'],
  ['Scent receptors', 'Dogs up to about 300 million, humans about 6 million (Purina; AKC).'],
  ['Everyday dog facts', 'Third eyelid, paw-pad sweat glands, puppies born blind and deaf, dreaming, whiskers and reading human faces: American Kennel Club, PetMD and standard veterinary references.'],
  ['Learning words', 'Most dogs can learn around 165 words: standard behaviour references.'],
]

function calendarMd() {"""
sub('function calendarMd() {', FACT_SOURCES, 'FACT_SOURCES insert')

sub(
    'It is deliberately lopsided: the first five months are finished work, and May through September mix the last of the pictures with the ideas still to write.',
    'It is deliberately lopsided: November to April is finished work, and May through September mixes the last of the pictures with the ideas still to write.',
    'calendarMd lopsided line',
)

OLD_SOURCES = """## Sources for the facts

- **Nose prints:** research imaging 60 dogs across 18 breeds found unique, stable nose patterns (PMC8697952); a second study followed ten beagles over ten months (PMC8468693).
- **Taste buds:** dogs ≈ 1,700, humans ≈ 9,000 (PetMD; American Kennel Club; Whole Dog Journal).
- **Scent receptors:** dogs up to ~300 million, humans ~6 million (Purina; AKC).
- **Third eyelid, paw-pad sweat glands, puppies born blind and deaf, dreaming, independent nostrils, colour vision:** as summarised by the AKC and Countryfile's dog-facts guides.
- **42 teeth, shoulder blades not joined by bone, ~165 words:** standard veterinary and behaviour references."""
NEW_SOURCES = """## Sources for the facts

${FACT_SOURCES.map(([label, note]) => `- **${label}:** ${note}`).join('\\n')}"""
sub(OLD_SOURCES, NEW_SOURCES, 'calendarMd sources')

# ------------------------------------------------------------------ captionsMd
cap_start = s.index('function captionsMd() {')
cap_end = s.index('function galleryHtml() {', cap_start)
NEW_CAPTIONS_MD = r'''function captionsMd() {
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

${builtCount} posts and ${carousels.length} carousels, including the three-card introduction to the waitlist, written for the Instagram and Facebook feed. The designs are in [\`posts/\`](posts/) and [\`carousels/\`](carousels/) (one 1080×1350 page per card), the exported images in [\`exports/\`](exports/), and the eleven-month plan in [\`calendar.md\`](calendar.md). Read everything at once in [\`index.html\`](index.html).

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

_Each carousel is a swipe, not a single image. The three product tours and four numbered walkthroughs open with a cover, show the app itself on three screens and close with an invitation. The six-slide story and the seven-slide claims set use real photos instead. Post the slides in order as one carousel, and let the last one carry the link._

${carouselsMd()}`
}

'''
s = s[:cap_start] + NEW_CAPTIONS_MD + s[cap_end:]

# ------------------------------------------------------------------ galleryHtml
sub(
    """    <h1>${builtCount} posts. Eleven months of calendar.</h1>
    <p>Four tracks that share one design language: the three-card introduction that opens the account, the questions that fill the comments, and the facts people save. Every card is the actual 1080 × 1350 image in <code>exports/</code>, with its caption, hashtags and alt text beside it. Everything is generated by <code>scripts/build-social.mjs</code>.</p>
    <div class="stats">
      <div><b>${builtCount}</b>Designed posts</div>
      <div><b>${plannedCount}</b>Planned slots</div>
      <div><b>${calendarMonths.length}</b>Months</div>
      <div><b>2×</b>Supersampled</div>
    </div>""",
    """    <h1>${builtCount} posts. ${carousels.length} carousels. ${calendarMonths.length} months of calendar.</h1>
    <p>Four tracks and one design language: the three-card introduction that opens the account, the questions that fill the comments, the facts people save and the photo stories that make the feed feel human. Every card is exported at 1080 × 1350, with its caption, hashtags and alt text beside it. Everything is generated by <code>scripts/build-social.mjs</code>.</p>
    <div class="stats">
      <div><b>${builtCount}</b>Designed posts</div>
      <div><b>${carousels.length}</b>Carousels</div>
      <div><b>${carousels.reduce((n, car) => n + car.slides.length, 0)}</b>Carousel slides</div>
      <div><b>${plannedCount}</b>Planned slots</div>
    </div>""",
    'gallery intro and stats',
)

sub(
    "  .pill.done { background: var(--soft); color: var(--acc); }\n  .foot {",
    """  .pill.done { background: var(--soft); color: var(--acc); }
  .sources { margin-top: 30px; padding: 18px 20px; border-radius: 14px; background: var(--card); box-shadow: inset 0 0 0 1px var(--line); }
  .sources h3 { margin: 0 0 8px; font-family: ${BODY_FONT}; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--mute); }
  .sources ul { margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.65; color: var(--mute); }
  .sources li + li { margin-top: 4px; }
  .sources b { color: var(--ink); }
  .foot {""",
    'gallery sources CSS',
)

sub(
    '<p>Two posts a week, Tuesday and Friday. The first five months are the designed set; May through September mix the last of the pictures with the ideas still to write, in <a href="calendar.md">calendar.md</a>. Never two of the same track back to back.</p>',
    '<p>Two posts a week, Tuesday and Friday. November to April is fully designed; May through September mixes the last of the pictures with the ideas still to write, in <a href="calendar.md">calendar.md</a>. Never two of the same track back to back.</p>',
    'gallery calendar intro',
)

sub(
    """${calendarSections}
    </section>
    <p class="foot">Generated by <code>scripts/build-social.mjs</code>. Images in <code>exports/</code>; designs in <code>posts/</code>. Served from disk — double-clicking this page works.</p>""",
    """${calendarSections}
      <div class="sources">
        <h3>Sources for the facts</h3>
        <ul>
${FACT_SOURCES.map(([label, note]) => `          <li><b>${label}:</b> ${note}</li>`).join('\\n')}
        </ul>
      </div>
    </section>
    <p class="foot">Generated by <code>scripts/build-social.mjs</code>. Images in <code>exports/</code>; designs in <code>posts/</code>; carousel slides in <code>carousels/</code>.</p>""",
    'gallery sources and footer',
)

# ----------------------------------------------------------------------- readme
sub(
    '${builtCount} posts across four tracks, plus an eleven-month content calendar.',
    '${builtCount} posts and ${carousels.length} carousels across four tracks, plus an eleven-month content calendar.',
    'readme intro',
)
sub(
    'the finished PNGs, in posting order.',
    'the finished PNGs (1080 × 1350) for every post and every carousel slide.',
    'readme exports bullet',
)
sub(
    'the same copy as plain text, grouped by track.',
    'the same copy as plain text, grouped by track, with carousel captions and alt text.',
    'readme captions bullet',
)
sub(
    'thirty-five cards built on real pictures, one image per card and never the same image twice, with the type kept out of the picture so no headline is ever cropped.',
    'thirty-five photo stories, one image per card and never the same image twice, with the type kept below the picture so a face is never covered.',
    'readme photo track',
)
sub(
    '- **framed** — when a photo arrives smaller than the card',
    '- **framed** (a framing rule for small photos) — when a photo arrives smaller than the card',
    'readme framed note',
)
sub(
    '(Intro, Launch, Tell us, Did you know, Photo), and a footer with the action — “Join the waitlist at petlyfe.co.za”.',
    '(Intro, Tell us, Did you know, Photo), and a footer with the action: join the waitlist, answer in the comments, or start at petlyfe.co.za.',
    'readme pill and footer',
)
sub(
    "Nine swipe sets. Eight are five slides — a cover, three screens of the app itself, and a closing invitation. Three are product tours; four are walkthroughs, where each middle slide is a numbered step with a three-stage rail above the phone, so the set reads as a task being done rather than a feature being admired: the vet's desk, a second pet, the lost-pet poster and the tracker waitlist. One is a six-slide story set on real photos: what PetLyfe is, why it exists, who it is for, what it does, the goal and the waitlist. The ninth is the save-this set on why insurance claims get refused: seven slides, the four documents that fix it, and a closing checklist. The screens are real captures of the app (390 × 844) inside a phone frame, not drawings of it — and the five Launch posts that describe a screen (the profile, the lost-pet alert, the records, the neighbourhood and the tracker waitlist) carry the same capture on the card itself, in the device layout.",
    "Nine swipe sets: seven are five slides (three product tours — the setup, the day it matters and the street — and four numbered walkthroughs with a three-stage rail above the phone: the vet's desk, a second pet, the lost-pet poster and the tracker waitlist). One is a six-slide story set on real photos: what PetLyfe is, why it exists, who it is for, what it does, the goal and the waitlist. One is the seven-slide save-this set on why insurance claims get rejected: the four things insurers ask for and a closing checklist. The screens are real captures of the app (390 × 844) inside a phone frame, not drawings of it.",
    'readme carousels paragraph',
)
sub(
    'the logo, headline, one line of body and the footer',
    'the logo, headline, one or two lines of body and the footer',
    'readme photos body lines',
)

# Final sanity checks before writing.
if "post.alt" in s:
    print('FAIL: a post.alt reference is left')
    sys.exit(1)
for pid in POST_CAPTIONS:
    if f"id: '{pid}'" not in s:
        print(f'FAIL: post {pid} missing after edit')
        sys.exit(1)
if "Eight are five slides" in s:
    print('FAIL: old readme carousel text still present')
    sys.exit(1)

if s == original:
    print('No changes made.')
    sys.exit(1)

TARGET.write_text(s, encoding='utf-8')
print('quality pass applied')
print(f'posts captions: {len(POST_CAPTIONS)}, carousel captions: {len(CAROUSEL_CAPTIONS)}')
print(f'bytes: {len(original)} -> {len(s)}')
