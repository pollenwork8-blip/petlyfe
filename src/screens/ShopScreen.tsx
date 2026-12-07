import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Segmented } from '../components/ui/Segmented'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { Icon, type IconName } from '../lib/icons'
import { DEFAULT_COLOUR, TRACKER, colourFilter, colourHex, emailProblem } from '../lib/shop'
import { joinWaitlist, readWaitlist, type WaitlistEntry } from '../lib/waitlist'
import { usePet } from '../store/PetStore'
import { ShopOrders } from './shop/ShopOrders'

const TRACKER_SHOT = '/home/tracker.webp'

const SHOTS = [
  {
    src: TRACKER_SHOT,
    alt: 'The PetLyfe 4G GPS tracker with its charging cable',
  },
  {
    src: '/home/device-dog.webp',
    alt: 'The tracker fitted to a lime collar on a dog',
  },
  {
    src: '/home/device-colours.webp',
    alt: 'The tracker in six collar colours',
  },
]

// Planned capabilities only — public marketing copy, no specifications.
const PLANNED: { icon: IconName; label: string; text: string }[] = [
  {
    icon: 'pin',
    label: 'Live location',
    text: 'Where they are now, beside their records in this app.',
  },
  {
    icon: 'shield',
    label: 'Safe-zone alerts',
    text: 'A nudge when they wander out of the areas you set.',
  },
  {
    icon: 'clock',
    label: 'Location history',
    text: 'Re-trace a walk, or the last hour that matters.',
  },
  {
    icon: 'battery',
    label: 'Battery status',
    text: 'Check the collar charge before it runs low.',
  },
]

const SLIDES = SHOTS.length

type View = 'shop' | 'orders'

/**
 * The shop is a waitlist while the tracker has no price: pick a colour, give an
 * email, done. A reservation made before pricing was withdrawn still lives in
 * Reservations, and its tracker can still be activated from there.
 */
export function ShopScreen() {
  const { state } = usePet()
  const { notify } = useToast()
  const track = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>('shop')
  const [shot, setShot] = useState(0)
  const [colour, setColour] = useState(DEFAULT_COLOUR)
  const [email, setEmail] = useState(state.acct.email)
  // An email already on the list opens the card as joined, so a reload does not
  // ask for details that are already saved.
  const [joined, setJoined] = useState<WaitlistEntry | null>(() => {
    const mine = state.acct.email.trim().toLowerCase()
    return mine ? readWaitlist().find((entry) => entry.email === mine) ?? null : null
  })

  const show = (index: number) => {
    const gallery = track.current
    if (!gallery) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    gallery.scrollTo({ left: index * gallery.clientWidth, behavior: calm ? 'auto' : 'smooth' })
  }

  // Picking a colour brings the device photo back into view so the swatch and the
  // chosen colour line can be seen together even if the gallery was scrolled to.
  const pickColour = (name: string) => {
    setColour(name)
    show(0)
    // Someone who has joined can still change their mind; the list keeps one
    // entry per email, so this replaces the colour rather than adding a second.
    if (joined) setJoined(joinWaitlist(joined.email, name))
  }

  const join = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const problem = emailProblem(email)
    if (problem) {
      notify(problem)
      return
    }
    setJoined(joinWaitlist(email, colour))
    notify('You’re on the waitlist')
  }

  return (
    <>
      <SectionTitle>Shop</SectionTitle>

      {state.orders.length > 0 && (
        <Segmented
          options={[
            { value: 'shop', label: 'Tracker' },
            { value: 'orders', label: 'Reservations (' + state.orders.length + ')' },
          ]}
          value={view}
          onChange={(next) => setView(next)}
        />
      )}

      {view === 'orders' ? (
        <ShopOrders onShop={() => setView('shop')} />
      ) : (
        <>
          <Card>
            <div className="gallery">
              <div
                ref={track}
                className="gallery-track"
                onScroll={(event) => {
                  const gallery = event.currentTarget
                  setShot(Math.round(gallery.scrollLeft / gallery.clientWidth))
                }}
              >
                {SHOTS.map((item, index) => (
                  <img
                    key={item.src}
                    src={item.src}
                    alt={item.alt}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    // The product shot follows the picked colourway.
                    style={item.src === TRACKER_SHOT ? { filter: colourFilter(colour) } : undefined}
                  />
                ))}
              </div>
              <Tag>In development</Tag>
              <div className="gallery-dots">
                {Array.from({ length: SLIDES }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    aria-label={'Show image ' + (index + 1) + ' of ' + SLIDES}
                    aria-current={index === shot ? 'true' : undefined}
                    onClick={() => show(index)}
                  />
                ))}
              </div>
            </div>
            <div className="device-name">{TRACKER.name}</div>
            <div className="device-sub">{TRACKER.sub}</div>
            <div className="device-picked">
              <i style={{ background: colourHex(colour) }} aria-hidden="true" />
              <span aria-live="polite">{colour}</span>
            </div>
            <div className="device-offer">
              <div>
                <div className="k">Price</div>
                <div className="device-price">Set before launch</div>
              </div>
              <Tag>Launching March</Tag>
            </div>
            <div className="device-terms">
              We’re still setting the price. Join the waitlist with a colour and an email — nothing
              is charged today.
            </div>

            <div className="k" id="device-colour" style={{ marginTop: 8 }}>
              Device colour
            </div>
            <div className="colour-pick" role="group" aria-labelledby="device-colour">
              {TRACKER.colours.map((option) => (
                <button
                  key={option.name}
                  type="button"
                  aria-pressed={colour === option.name}
                  onClick={() => pickColour(option.name)}
                >
                  <i style={{ background: option.hex }} aria-hidden="true" />
                  {option.name}
                </button>
              ))}
            </div>

            {joined ? (
              <>
                <div className="row" style={{ marginTop: 10 }}>
                  <span className="k">On the waitlist</span>
                  <Tag>{joined.colour}</Tag>
                </div>
                <div className="note" style={{ marginTop: 4 }}>
                  We’ll email {joined.email} when the tracker launches in March. Nothing has been
                  charged, and delivery details come when pricing is set.
                </div>
                <div className="cart-actions">
                  <Button variant="ghost" type="button" onClick={() => setJoined(null)}>
                    Use another email
                  </Button>
                </div>
              </>
            ) : (
              <form onSubmit={join}>
                <Field label="Email">
                  <Input
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                  />
                </Field>
                <div className="note" style={{ marginTop: 6 }}>
                  A colour and an email is all the waitlist asks for. Delivery details come when
                  pricing is set.
                </div>
                <div className="cart-actions">
                  <Button type="submit">Join the waitlist</Button>
                </div>
              </form>
            )}

            <Note>
              Live tracking switches on in the app once you activate the tracker — not before.
            </Note>

            <div className="device-list">
              {PLANNED.map((feature) => (
                <div className="device-row" key={feature.label}>
                  <span className="device-ic">
                    <Icon name={feature.icon} size={14} />
                  </span>
                  <span className="device-text">
                    <b>{feature.label}</b>
                    <span>{feature.text}</span>
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <p className="demo">
            Waitlist only — your colour and email stay on this device, and no payment is taken.
          </p>
        </>
      )}
    </>
  )
}
