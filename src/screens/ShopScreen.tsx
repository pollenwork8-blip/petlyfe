import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Segmented } from '../components/ui/Segmented'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { loadPayments, rand, type Payment } from '../lib/billing'
import { Icon, type IconName } from '../lib/icons'
import { startTracker, trackerInfo, type TrackerInfo } from '../lib/ozow'
import {
  DEFAULT_COLOUR,
  TRACKER,
  TRACKER_WAITLIST_ONLY,
  colourFilter,
  colourHex,
  emailProblem,
} from '../lib/shop'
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
 * The tracker shop is a waitlist: pick a colour, give an email, done. The Ozow
 * payment flow stays in the code, but TRACKER_WAITLIST_ONLY keeps it off.
 */
export function ShopScreen() {
  const { state, update } = usePet()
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
  const [info, setInfo] = useState<TrackerInfo | null>(null)
  const [paying, setPaying] = useState(false)
  const [payNote, setPayNote] = useState('')
  const [checking, setChecking] = useState(false)
  const [paid, setPaid] = useState<Payment | null>(null)
  // Set when Ozow sends the customer back here: /app?tab=shop&ozow=REF.
  const [returnRef] = useState(
    () => new URLSearchParams(window.location.search).get('ozow') ?? '',
  )
  const price =
    !TRACKER_WAITLIST_ONLY && info?.ready && typeof info.price === 'number' && info.price > 0
      ? info.price
      : 0

  useEffect(() => {
    if (TRACKER_WAITLIST_ONLY) return
    void trackerInfo().then(setInfo)
  }, [])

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

  /** Start one tracker payment in the picked colour. */
  const pay = async () => {
    if (paying) return
    setPaying(true)
    setPayNote('')
    const result = await startTracker(colour)
    if (result.state === 'started') {
      window.location.href = result.url
      return
    }
    setPaying(false)
    setPayNote(
      result.state === 'closed'
        ? 'Payment is not open yet.'
        : result.state === 'signed-out'
          ? 'Sign in again to pay.'
          : result.detail
            ? 'Could not start the payment: ' + result.detail
            : 'Could not start the payment. Check your connection and try again.',
    )
  }

  /** Check one payment after Ozow sends the customer back. */
  const check = async (reference: string) => {
    if (checking) return
    setChecking(true)
    setPayNote('')
    const rows = await loadPayments()
    setChecking(false)
    if (rows === null) {
      setPayNote('Could not check the payment. Check your connection and try again.')
      return
    }
    const row = rows.find((entry) => entry.reference === reference)
    if (!row) {
      setPayNote('We could not find that payment yet. Wait a moment and check again.')
      return
    }
    if (row.status === 'Complete') {
      setPaid(row)
      const picked = TRACKER.colours.some((option) => option.name === row.detail)
        ? row.detail
        : colour
      // One reservation per paid reference, saved on this device with the rest
      // of the account's orders.
      update((draft) => {
        if (draft.orders.some((order) => order.no === row.reference)) return
        draft.orders.unshift({
          id: 'order-' + row.reference,
          no: row.reference,
          placed: row.created,
          status: 'reserved',
          lines: [{ product: TRACKER.id, name: TRACKER.name, colour: picked, qty: 1 }],
          address: { ...state.acct.address },
          contact: {
            name: state.acct.owner,
            email: state.acct.email,
            phone: state.acct.phone,
          },
          note: '',
        })
      })
      notify('Payment received — your tracker is reserved')
      return
    }
    if (row.status === 'New' || row.status === 'Pending') {
      setPayNote('Your payment is still being confirmed. Wait a moment and check again.')
      return
    }
    setPayNote('That payment was not completed. You can try again.')
  }

  useEffect(() => {
    if (returnRef) void check(returnRef)
    // Runs once when the screen opens with a payment reference from Ozow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
                <div className="device-price">
                  {price > 0 ? rand(price) : 'Set before launch'}
                </div>
              </div>
              <Tag>{price > 0 ? (info?.test ? 'Test payments' : 'Pay by Ozow') : 'Launching March'}</Tag>
            </div>
            <div className="device-terms">
              {price > 0
                ? 'Pick a colour, then pay through Ozow. After the payment you come back here.'
                : 'We’re still setting the price. Join the waitlist with a colour and an email — nothing is charged today.'}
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

            {price > 0 ? (
              paid ? (
                <>
                  <div className="row" style={{ marginTop: 10 }}>
                    <span className="k">Paid</span>
                    <Tag>{paid.detail || colour}</Tag>
                  </div>
                  <div className="note" style={{ marginTop: 4 }}>
                    Thank you. Your tracker is reserved — open Reservations to see it. Reference{' '}
                    {paid.reference}.
                  </div>
                </>
              ) : (
                <>
                  <div className="cart-actions">
                    <Button type="button" disabled={paying} onClick={() => void pay()}>
                      {paying ? 'Opening Ozow…' : 'Pay ' + rand(price) + ' with Ozow'}
                    </Button>
                  </div>
                  {returnRef !== '' && (
                    <div className="cart-actions">
                      <Button
                        variant="ghost"
                        type="button"
                        disabled={checking}
                        onClick={() => void check(returnRef)}
                      >
                        {checking ? 'Checking…' : 'I have paid — check again'}
                      </Button>
                    </div>
                  )}
                  {payNote && <Note>{payNote}</Note>}
                </>
              )
            ) : joined ? (
              <>
                <div className="row" style={{ marginTop: 10 }}>
                  <span className="k">On the waitlist</span>
                  <Tag>{joined.colour}</Tag>
                </div>
                <div className="note" style={{ marginTop: 4 }}>
                  We’ll email {joined.email} when the tracker launches. Nothing has been charged.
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
                    placeholder="you@example.com"
                  />
                </Field>
                <div className="cart-actions">
                  <Button type="submit">Join the waitlist</Button>
                </div>
              </form>
            )}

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

        </>
      )}
    </>
  )
}
