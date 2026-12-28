import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { PlaceField } from '../components/ui/AddressFields'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input, Textarea } from '../components/ui/Field'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { formText } from '../lib/file'
import { fmt } from '../lib/format'
import { Icon, type IconName } from '../lib/icons'
import { GROOMER_PHOTOS } from '../lib/photos'
import { rand } from '../lib/billing'
import {
  LISTINGS_OPEN,
  listingInfo,
  refreshListing,
  startListing,
  startListingTrial,
  useListing,
  type ListingInfo,
} from '../lib/listing'
import { PhotoSlider } from '../components/ui/PhotoSlider'
import { seedsWithoutListing, type SeedGroomer } from '../lib/groomers'
import { sendClaim } from '../lib/marketEnquiries'
import {
  MARKET_LINK,
  loadApprovedProviders,
  loadMyListing,
  saveListing,
  withdrawListing,
  type MarketProvider,
} from '../lib/market'
import { usePet } from '../store/PetStore'
import type { MarketListing, MarketSuggestion } from '../types'
import { BookingForm } from './market/BookingForm'
import { ProviderListingForm } from './market/ProviderListingForm'

/** The groomer whose booking form is open. */
type BookingTarget = { business: string; phone: string; service: string }

const LISTING_STATUS: Record<MarketListing['status'], string> = {
  pending: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Not approved',
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

/** The cover and the gallery of a listing as one set of slides. */
function listingPhotos(listing: MarketListing): { src: string; alt: string }[] {
  return [
    ...(listing.cover?.data
      ? [{ src: listing.cover.data, alt: 'A photo from ' + listing.business }]
      : []),
    ...(listing.gallery ?? []).flatMap((photo, index) =>
      photo?.data
        ? [{ src: photo.data, alt: listing.business + ' photo ' + (index + 1) }]
        : [],
    ),
  ]
}

/** Everything an approved groomer sent, shown in full rather than as a card summary. */
function ProviderProfile({
  provider,
  onBack,
  onBook,
}: {
  provider: MarketProvider
  onBack: () => void
  onBook: () => void
}) {
  const { listing } = provider
  // The cover and the gallery read as one set of slides at the top of the
  // profile, so the photos are not repeated further down the card.
  const photos = listingPhotos(listing)
  const facts = [
    { label: 'Areas', value: listing.areas },
    { label: 'Services', value: listing.services },
    {
      label: 'Experience',
      value: listing.experience ? listing.experience + ' years grooming' : '',
    },
    { label: 'Insurance', value: listing.insurance },
    { label: 'Qualification', value: listing.qualification },
    { label: 'Van and equipment', value: listing.vehicle },
  ].filter((fact) => fact.value)
  const factIcon: Record<string, IconName> = {
    Areas: 'map',
    Services: 'sparkle',
    Experience: 'clock',
    Insurance: 'shield',
    Qualification: 'star',
    'Van and equipment': 'store',
  }

  return (
    <Card className="market-profile">
      <button type="button" className="link-btn market-back" onClick={onBack}>
        ← All groomers
      </button>
      {photos.length > 0 && (
        <PhotoSlider className="market-profile-photos" label="Photos" photos={photos} />
      )}
      <div className="market-profile-head">
        {listing.logo?.data ? (
          <img
            className="market-avatar logo"
            src={listing.logo.data}
            alt={listing.business + ' logo'}
          />
        ) : (
          <span className="market-avatar" aria-hidden="true">
            {initials(listing.business)}
          </span>
        )}
        <div className="market-profile-id">
          <b className="market-profile-name">{listing.business}</b>
          <span className="market-profile-area">
            <Icon name="map" size={11} />
            {listing.areas || 'Mobile grooming'}
          </span>
        </div>
      </div>
      <button type="button" className="btn market-book" onClick={onBook}>
        <Icon name="comment" size={15} />
        Book on WhatsApp
      </button>
      {facts.length > 0 && (
        <div className="market-profile-facts">
          {facts.map((fact) => (
            <div key={fact.label}>
              <span className="k with-ic">
                <Icon name={factIcon[fact.label] ?? 'clip'} size={12} />
                {fact.label}
              </span>
              <span className="v">{fact.value}</span>
            </div>
          ))}
        </div>
      )}
      {listing.about && <p className="market-profile-about">{listing.about}</p>}
    </Card>
  )
}

export function MarketScreen() {
  const { state, update } = usePet()
  const { notify } = useToast()
  // Browsing and booking stay free. A business listing is its own charge, one
  // month at a time, and it is not part of the PetLyfe Care plan.
  const month = useListing()
  const [charge, setCharge] = useState<ListingInfo | null>(null)
  const [paying, setPaying] = useState(false)
  const [payNote, setPayNote] = useState('')
  const [trialBusy, setTrialBusy] = useState(false)
  const [trialNote, setTrialNote] = useState('')
  const [returning] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('listing'),
  )
  const [providers, setProviders] = useState<MarketProvider[]>([])
  /** The account's own application, read from the shared queue. */
  const [myListing, setMyListing] = useState<MarketListing | null>(
    () => state.listings[0] ?? null,
  )
  /** The provider whose full profile is open, by listing key. */
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [showListing, setShowListing] = useState(false)
  /** The suburb or town this account wants a groomer to travel to. It is kept
   * on the account, so two accounts on one phone do not share a pick. */
  const area = state.acct.marketArea ?? ''

  /** Pick an area and keep it on this account. */
  const chooseArea = (next: string) => {
    update((draft) => {
      draft.acct.marketArea = next
    })
  }
  /** The groomer whose booking form is open, if any. */
  const [booking, setBooking] = useState<BookingTarget | null>(null)
  /** The pick card whose claim form is open. */
  const [claimFor, setClaimFor] = useState<SeedGroomer | null>(null)
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const bookRef = useRef<HTMLDivElement>(null)
  const suggestions = state.market
  const listing = myListing
  const isBusiness = state.acct.kind === 'business'
  const where = [state.acct.address.suburb, state.acct.address.city].filter(Boolean).join(', ')
  const openProvider = providers.find((entry) => entry.key === openKey) ?? null
  // A business with an approved listing keeps that card only, so the Market
  // never shows the same groomer twice.
  const seeds = seedsWithoutListing(providers.map((entry) => entry.listing.business))

  /** The suburb saved on this account, if the customer added one. */
  const ownSuburb = state.acct.address.suburb.trim()

  // The suburbs and towns the groomers say they travel to, plus the customer's
  // own suburb and the area they last picked, so the picker still shows a place
  // that no groomer names.
  const places = (() => {
    const names = new Set<string>()
    for (const areas of [
      ...providers.map((entry) => entry.listing.areas),
      ...seeds.map((entry) => entry.areas),
    ]) {
      for (const part of areas.split(',')) {
        const name = part.trim()
        if (name) names.add(name)
      }
    }
    for (const extra of [ownSuburb, area.trim()]) if (extra) names.add(extra)
    return [...names].sort((a, b) => a.localeCompare(b))
  })()

  // A groomer matches when one of its areas is the picked place, or a longer
  // name that contains it: "Pretoria" finds "Pretoria East".
  const travels = (areas: string) => {
    if (!area) return true
    const pick = area.toLowerCase()
    return areas
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .some((part) => part.includes(pick) || pick.includes(part))
  }
  const shownProviders = providers.filter((entry) => travels(entry.listing.areas))
  const shownSeeds = seeds.filter((entry) => travels(entry.areas))

  // Approved listings and this account's application live in the database, so
  // a decision made in the admin console reaches this phone. Re-read when the
  // screen opens and when the tab comes back into view.
  const refresh = useCallback(async () => {
    const [approved, mine] = await Promise.all([loadApprovedProviders(), loadMyListing()])
    if (approved) setProviders(approved)
    // Undefined means the read failed; keep the copy already on screen.
    if (mine !== undefined) setMyListing(mine)
  }, [])

  useEffect(() => {
    void refresh()
    const sync = () => void refresh()
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [refresh])

  // Opening the suggestion form should bring it into view, not leave it below the fold.
  useEffect(() => {
    void listingInfo().then(setCharge)
  }, [])

  useEffect(() => {
    if (!showForm) return
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    formRef.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [showForm])

  // The booking form sits above the list, so bring it into view when it opens.
  useEffect(() => {
    if (!booking) return
    bookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [booking])

  // A profile replaces the hero, so start it at the top instead of mid-page.
  const openProfile = (key: string) => {
    setOpenKey(key)
    setBooking(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Start one month of the listing charge. */
  const payListing = async () => {
    if (paying) return
    setPaying(true)
    setPayNote('')
    const result = await startListing()
    if (result.state === 'started') {
      window.location.href = result.url
      return
    }
    setPaying(false)
    setPayNote(
      result.state === 'closed'
        ? 'The listing charge is not open for payment yet.'
        : result.state === 'signed-out'
          ? 'Sign in again to pay.'
          : result.detail
            ? 'Could not start the payment: ' + result.detail
            : 'Could not start the payment. Check your connection and try again.',
    )
  }

  /** Start the free first 3 months of the listing. */
  const startTrial = async () => {
    if (trialBusy) return
    setTrialBusy(true)
    setTrialNote('')
    const result = await startListingTrial()
    setTrialBusy(false)
    if (result === 'failed') {
      setTrialNote('Could not start the free months. Check your connection and try again.')
      return
    }
    if (result === 'used') {
      setTrialNote('The free first 3 months have already been used on this account.')
      return
    }
    notify('Your first 3 months are free')
  }

  const suggest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = formText(data, 'name')
    if (!name) {
      notify('Add the business name')
      return
    }
    update((draft) => {
      draft.market.push({
        id: Date.now(),
        name,
        area: where,
        contact: formText(data, 'contact'),
        note: formText(data, 'note'),
      })
    })
    form.reset()
    setShowForm(false)
    notify('Suggestion added')
  }

  const submitClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!claimFor) return
    const form = event.currentTarget
    const data = new FormData(form)
    const name = formText(data, 'name')
    const contact = formText(data, 'contact')
    if (!name) {
      notify('Add your name')
      return
    }
    if (!contact) {
      notify('Add your number or email')
      return
    }
    setSending(true)
    const outcome = await sendClaim({
      business: claimFor.business,
      groomerId: claimFor.id,
      name,
      contact,
      suburb: formText(data, 'suburb'),
      message: formText(data, 'message'),
    })
    setSending(false)
    if (outcome === 'failed') {
      notify('Could not send. Check your connection and try again.')
      return
    }
    form.reset()
    setClaimFor(null)
    notify('Claim sent to PetLyfe')
  }

  const remove = (item: MarketSuggestion) => {
    const index = suggestions.findIndex((entry) => entry.id === item.id)
    update((draft) => {
      draft.market = draft.market.filter((entry) => entry.id !== item.id)
    })
    notify('Suggestion removed', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          if (!draft.market.some((entry) => entry.id === item.id)) {
            draft.market.splice(index, 0, item)
          }
        }),
    })
  }

  const withdraw = async (item: MarketListing) => {
    const ok = await withdrawListing(item.id)
    if (!ok) {
      notify('Could not withdraw the request. Check your connection and try again.')
      return
    }
    setMyListing(null)
    update((draft) => {
      draft.listings = draft.listings.filter((entry) => entry.id !== item.id)
    })
    notify('Listing request withdrawn', {
      label: 'Undo',
      run: () => {
        void saveListing(item).then((saved) => {
          if (!saved) return
          setMyListing(item)
          update((draft) => {
            if (!draft.listings.some((entry) => entry.id === item.id)) {
              draft.listings.unshift(item)
            }
          })
        })
      },
    })
  }

  // A business account lands on the Market, so its listing card comes first.
  // The business listing role is hidden until launch.
  const ownerPanel = !LISTINGS_OPEN ? null : showListing && month.active ? (
      <ProviderListingForm
        place={where}
        previous={listing?.status === 'rejected' ? listing : undefined}
        onCancel={() => setShowListing(false)}
        onSubmitted={() => {
          setShowListing(false)
          void refresh()
        }}
      />
    ) : listing ? (
      <Card className="market-listing">
        <div className="row">
          <div className="k">Your Market listing</div>
          <Tag>{LISTING_STATUS[listing.status]}</Tag>
        </div>
        <b>{listing.business}</b>
        <Note>
          {[listing.areas, listing.insurance].filter(Boolean).join(' · ')} · sent{' '}
          {fmt(listing.submitted)}
        </Note>
        <div className="market-listing-link">
          <Note>
            {listing.status === 'approved'
              ? 'Your card is live. Open it on any phone, or share the link with customers.'
              : 'PetLyfe checks it first. Your card shows once approved.'}
          </Note>
          <a className="btn ghost" href={MARKET_LINK} target="_blank" rel="noopener noreferrer">
            <Icon name="shop" size={14} />
            Open the Market
          </a>
        </div>
        {listing.status === 'pending' && (
          <>
            <Button variant="ghost" type="button" onClick={() => void withdraw(listing)}>
              Withdraw request
            </Button>
          </>
        )}
        {listing.status === 'rejected' && (
          <>
            {listing.declineReason && (
              <div className="market-decline">
                <b>Why PetLyfe declined this</b>
                <span>{listing.declineReason}</span>
              </div>
            )}
            {month.active ? (
              <Button variant="ghost" type="button" onClick={() => setShowListing(true)}>
                Send details again
              </Button>
            ) : (
              <Note>Your listing month has ended. Pay for a month to send details again.</Note>
            )}
          </>
        )}
      </Card>
    ) : isBusiness ? (
      <Card className="market-owner market-start">
        <div className="market-start-head">
          <span className="market-start-icon" aria-hidden="true">
            <Icon name="store" size={21} />
          </span>
          <div className="market-start-copy">
            <div className="k">Your grooming business</div>
            <b className="market-start-title">Get listed in the Market</b>
          </div>
        </div>
        <p className="market-start-lede">
          Owners find mobile groomers here and message them on WhatsApp.
        </p>
        <ol className="market-start-steps" aria-label="Listing steps">
          {[
            month.trialAvailable || (month.active && month.source === 'trial')
              ? ['Start your 3 free months', 'Free for your first 3 months.']
              : ['Pick a listing month', 'Pay for one month.'],
            ['Add your details', 'Share your areas, services and photos.'],
            ['PetLyfe reviews it', 'Your card shows once approved.'],
          ].map(([title, detail], index) => {
            const number = index + 1
            const current = month.active ? 2 : 1
            const done = number < current
            const on = number === current
            return (
              <li key={title} className={done ? 'done' : on ? 'on' : undefined}>
                <span className="market-start-no" aria-hidden="true">
                  {done ? '✓' : number}
                </span>
                <span className="market-start-step-copy">
                  <b>{title}</b>
                  <small>{detail}</small>
                </span>
              </li>
            )
          })}
        </ol>
        {month.active ? (
          <>
            <Note>
              {month.source === 'trial' ? 'Free listing on' : 'Listing month on'}
              {month.until ? ' until ' + fmt(month.until.slice(0, 10)) : ''}.
            </Note>
            <Button type="button" onClick={() => setShowListing(true)}>
              Add your business details
            </Button>
          </>
        ) : month.trialAvailable ? (
          <>
            <Button type="button" disabled={trialBusy} onClick={() => void startTrial()}>
              {trialBusy ? 'Starting…' : 'Start 3 free months'}
            </Button>
            <Note>
              Your first 3 months are free
              {charge?.ready && charge.price
                ? ', then ' + rand(charge.price) + ' a month.'
                : '.'}{' '}
              Browsing and booking are free.
            </Note>
            {trialNote && <Note>{trialNote}</Note>}
          </>
        ) : (
          <>
            {charge?.ready && charge.price ? (
              <Button type="button" disabled={paying} onClick={() => void payListing()}>
                {paying ? 'Opening Ozow…' : 'Pay ' + rand(charge.price) + ' for one month'}
              </Button>
            ) : (
              <Note>The listing charge is not open for payment yet.</Note>
            )}
            {returning && (
              <Button variant="ghost" type="button" onClick={() => void refreshListing()}>
                I have paid — check again
              </Button>
            )}
            {payNote && <Note>{payNote}</Note>}
            <Note>Listing is a separate monthly charge. Browsing and booking are free.</Note>
          </>
        )}
      </Card>
    ) : (
      <Card className="market-owner">
        <div className="row">
          <div className="k with-ic">
            <Icon name="shop" size={12} />
            Are you a mobile groomer?
          </div>
          <Tag>Business</Tag>
        </div>
        {month.active ? (
          <>
            <Note>
              {month.source === 'trial' ? 'Free listing on' : 'Listing month on'}
              {month.until ? ' until ' + fmt(month.until.slice(0, 10)) : ''}.
            </Note>
            <Button variant="ghost" type="button" onClick={() => setShowListing(true)}>
              Ask to be listed
            </Button>
          </>
        ) : month.trialAvailable ? (
          <>
            <Note>Your first 3 months are free. Browsing and booking are free.</Note>
            <Button type="button" disabled={trialBusy} onClick={() => void startTrial()}>
              {trialBusy ? 'Starting…' : 'Start 3 free months'}
            </Button>
            {trialNote && <Note>{trialNote}</Note>}
          </>
        ) : (
          <>
            <Note>Listing is a separate monthly charge. Browsing and booking are free.</Note>
            {charge?.ready && charge.price ? (
              <Button type="button" disabled={paying} onClick={() => void payListing()}>
                {paying ? 'Opening Ozow…' : 'Pay ' + rand(charge.price) + ' for one month'}
              </Button>
            ) : (
              <Note>The listing charge is not open for payment yet.</Note>
            )}
            {returning && (
              <Button variant="ghost" type="button" onClick={() => void refreshListing()}>
                I have paid — check again
              </Button>
            )}
            {payNote && <Note>{payNote}</Note>}
          </>
        )}
      </Card>
    )

  return (
    <div className="market-page">
      {isBusiness && !openProvider && ownerPanel}
      {!openProvider && !isBusiness && (
      <Card className="market-cover">
        <img
          className="market-hero"
          src="/home/pet-groomer.png"
          alt="A mobile groomer brushing a dog beside the grooming van"
          width={960}
          height={702}
        />
        <div className="market-cover-body">
          <div className="market-eyebrow-row">
            <span className="market-eyebrow">Market</span>
            {where && (
              <span className="market-where">
                <Icon name="map" size={11} />
                {where}
              </span>
            )}
          </div>
          <b className="market-headline">Mobile groomers, near you</b>
          <div className="market-stat-row">
            <span className="market-stat">
              <span className="market-stat-ic" aria-hidden="true">
                <Icon name="store" size={12} />
              </span>
              <b>{providers.length + seeds.length}</b> groomers
            </span>
            <span className="market-stat">
              <span className="market-stat-ic" aria-hidden="true">
                <Icon name="comment" size={12} />
              </span>
              WhatsApp
            </span>
          </div>
          <Button className="market-cta" type="button" onClick={() => setShowForm(true)}>
            <Icon name="sparkle" size={14} />
            Suggest a groomer
          </Button>
        </div>
      </Card>
      )}

      {openProvider && (
        <ProviderProfile
          provider={openProvider}
          onBack={() => setOpenKey(null)}
          onBook={() =>
            setBooking({
              business: openProvider.listing.business,
              phone: openProvider.listing.phone,
              service: openProvider.listing.services,
            })
          }
        />
      )}

      {booking && (
        <div ref={bookRef}>
          <BookingForm
            business={booking.business}
            phone={booking.phone}
            service={booking.service}
            onClose={() => setBooking(null)}
          />
        </div>
      )}

      {!openProvider && (
        <Card className="market-list">
          <div className="row">
            <div className="k with-ic">
              <Icon name="users" size={12} />
              Groomers
            </div>
            {(shownProviders.length > 0 || shownSeeds.length > 0) && (
              <Tag>{shownProviders.length + shownSeeds.length}</Tag>
            )}
          </div>

          {(places.length > 1 || ownSuburb) && (
            <div className="market-filter">
              {places.length > 1 && (
                <label className="market-filter-pick">
                  <span className="k with-ic">
                    <Icon name="map" size={12} />
                    Area
                  </span>
                  <select value={area} onChange={(event) => chooseArea(event.target.value)}>
                    <option value="">All suburbs</option>
                    {places.map((place) => (
                      <option key={place} value={place}>
                        {place}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {ownSuburb && (
                <button
                  type="button"
                  className={area === ownSuburb ? 'market-area-chip on' : 'market-area-chip'}
                  aria-pressed={area === ownSuburb}
                  onClick={() => chooseArea(area === ownSuburb ? '' : ownSuburb)}
                >
                  <Icon name="map" size={11} /> My suburb: {ownSuburb}
                </button>
              )}
            </div>
          )}

          {shownProviders.length === 0 && shownSeeds.length === 0 ? (
            <div className="market-empty">
              {area ? (
                <>
                  <Empty
                    icon="map"
                    title={'No groomers in ' + area + ' yet'}
                    hint="Pick another area, or suggest a groomer."
                  />
                  <Button variant="ghost" type="button" onClick={() => chooseArea('')}>
                    Show all suburbs
                  </Button>
                  <Button variant="ghost" type="button" onClick={() => setShowForm(true)}>
                    Suggest a groomer
                  </Button>
                </>
              ) : (
                <>
                  <Empty
                    icon="users"
                    title="No groomers listed yet"
                    hint="Know a groomer nearby? Suggest them."
                  />
                  <Button variant="ghost" type="button" onClick={() => setShowForm(true)}>
                    Suggest a groomer
                  </Button>
                </>
              )}
            </div>
          ) : (
            <>
            {shownSeeds.length > 0 && (
              <div className="market-picks-ribbon">
                <span className="market-picks-icon" aria-hidden="true">
                  <Icon name="sparkle" size={13} />
                </span>
                <span className="market-picks-text">
                  <b>PetLyfe picks</b>
                  Message on WhatsApp. PetLyfe checks each one.
                </span>
              </div>
            )}
            {shownSeeds.map((groomer, index) => (
              <div className="market-provider-card is-pick" key={groomer.id}>
                <div className="market-provider-open">
                  {GROOMER_PHOTOS[groomer.id]?.length > 0 ? (
                    <PhotoSlider
                      overlay
                      className="market-card-slider"
                      label={groomer.business}
                      photos={GROOMER_PHOTOS[groomer.id].map((src, index) => ({
                        src,
                        alt: groomer.business + ' photo ' + (index + 1),
                      }))}
                    />
                  ) : (
                    <span className="market-provider-cover fallback" aria-hidden="true">
                      <Icon name="shop" size={26} />
                    </span>
                  )}
                  <span className="market-provider-badge pick">
                    <Icon name="check" size={10} />
                    PetLyfe pick
                  </span>
                  <span className="market-provider-rank" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>

                <div className="market-provider-head">
                  <span className="market-avatar" aria-hidden="true">
                    {initials(groomer.business)}
                  </span>
                  <span className="market-provider-title">
                    <b>{groomer.business}</b>
                    <span className="market-provider-sub">
                      <Icon name="map" size={10} />
                      {groomer.areas}
                    </span>
                  </span>
                </div>

                {groomer.services && (
                  <div className="market-facts-line">
                    <Tag>
                      <Icon name="sparkle" size={11} />
                      {groomer.services}
                    </Tag>
                  </div>
                )}

                {LISTINGS_OPEN && claimFor?.id === groomer.id ? (
                  <form className="market-enquiry" onSubmit={submitClaim}>
                    <div className="market-enquiry-head">
                      <b>{'Claim ' + groomer.business}</b>
                      <button
                        type="button"
                        className="market-close"
                        aria-label="Close the claim form"
                        onClick={() => setClaimFor(null)}
                      >
                        ✕
                      </button>
                    </div>
                    <Note>PetLyfe checks the business, then hands the profile to you.</Note>
                    <Field label="Your name">
                      <Input name="name" defaultValue={state.acct.owner} autoComplete="name" />
                    </Field>
                    <Field label="Your number or email">
                      <Input
                        name="contact"
                        defaultValue={state.acct.phone || state.acct.email}
                        placeholder="Phone or email"
                      />
                    </Field>
                    <PlaceField
                      name="suburb"
                      label="Your suburb"
                      defaultValue={state.acct.address.suburb}
                      placeholder="Your suburb"
                    />
                    <Field label="Anything else">
                      <Input name="message" placeholder="Your role at the business" />
                    </Field>
                    <div className="cart-actions">
                      <Button variant="ghost" type="button" onClick={() => setClaimFor(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={sending}>
                        {sending ? 'Sending…' : 'Send claim'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="market-provider-actions">
                    <button
                      type="button"
                      className="btn market-provider-book"
                      aria-label={'Send ' + groomer.business + ' a WhatsApp message'}
                      onClick={() =>
                        setBooking({
                          business: groomer.business,
                          phone: groomer.phone,
                          service: groomer.services,
                        })
                      }
                    >
                      <Icon name="comment" size={14} />
                      WhatsApp
                    </button>
                  </div>
                )}
                {LISTINGS_OPEN && claimFor?.id !== groomer.id && (
                  <button
                    type="button"
                    className="link-btn market-claim"
                    onClick={() => setClaimFor(groomer)}
                  >
                    Own this business? Claim it
                  </button>
                )}
              </div>
            ))}

            {shownProviders.map(({ key, listing: groomer }) => (
              <div className="market-provider-card" key={key}>
                <div className="market-provider-open">
                  {listingPhotos(groomer).length > 0 ? (
                    <PhotoSlider
                      overlay
                      className="market-card-slider"
                      label={groomer.business}
                      photos={listingPhotos(groomer)}
                    />
                  ) : (
                    <span className="market-provider-cover fallback" aria-hidden="true">
                      <Icon name="shop" size={26} />
                    </span>
                  )}
                  <span className="market-provider-badge">
                    <Icon name="check" size={10} />
                    Checked by PetLyfe
                  </span>
                </div>

                <div className="market-provider-head">
                  {groomer.logo?.data ? (
                    <img
                      className="market-avatar logo"
                      src={groomer.logo.data}
                      alt={groomer.business + ' logo'}
                    />
                  ) : (
                    <span className="market-avatar" aria-hidden="true">
                      {initials(groomer.business)}
                    </span>
                  )}
                  <span className="market-provider-title">
                    <b>{groomer.business}</b>
                    <span className="market-provider-sub">
                      <Icon name="map" size={10} />
                      {groomer.areas || 'Mobile grooming'}
                    </span>
                  </span>
                </div>

                {groomer.services && (
                  <div className="market-facts-line">
                    <Tag>
                      <Icon name="sparkle" size={11} />
                      {groomer.services}
                    </Tag>
                  </div>
                )}

                <div className="market-provider-actions">
                  <Button variant="ghost" type="button" onClick={() => openProfile(key)}>
                    View profile
                  </Button>
                  <button
                    type="button"
                    className="btn market-provider-book"
                    aria-label={'Message ' + groomer.business + ' on WhatsApp'}
                    onClick={() =>
                      setBooking({
                        business: groomer.business,
                        phone: groomer.phone,
                        service: groomer.services,
                      })
                    }
                  >
                    <Icon name="comment" size={14} />
                    WhatsApp
                  </button>
                </div>
              </div>
            ))}
            </>
          )}
        </Card>
      )}

      {showForm && (
        <div ref={formRef}>
          <Card className="market-suggest">
            <div className="row">
              <div className="k with-ic">
                <Icon name="sparkle" size={12} />
                Suggest a groomer
              </div>
              <button
                type="button"
                className="market-close"
                aria-label="Close the suggestion form"
                onClick={() => setShowForm(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={suggest}>
              <Field label="Business name">
                <Input name="name" placeholder="e.g. Paws on Wheels" />
              </Field>
              <Field label="Contact (phone or email)">
                <Input name="contact" placeholder="So PetLyfe can follow up" />
              </Field>
              <Field label="Why you recommend them">
                <Textarea name="note" rows={2} placeholder="Optional — what makes them good?" />
              </Field>
              <div className="cart-actions">
                <Button variant="ghost" type="button" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit">Add suggestion</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      <Card className="market-list">
        <div className="row">
          <div className="k with-ic">
            <Icon name="paw" size={12} />
            Your suggestions
          </div>
          {suggestions.length > 0 && <Tag>{suggestions.length}</Tag>}
        </div>
        {suggestions.length === 0 ? (
          <Note>No suggestions yet.</Note>
        ) : (
          suggestions.map((item) => (
            <div className="market-item" key={item.id}>
              <span className="market-avatar" aria-hidden="true">
                {initials(item.name)}
              </span>
              <div className="market-item-body">
                <div className="market-item-head">
                  <b>{item.name}</b>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={'Remove ' + item.name}
                    onClick={() => remove(item)}
                  >
                    <Icon name="trash" size={15} />
                  </Button>
                </div>
                <Note>
                  {[item.area, item.contact].filter(Boolean).join(' · ')}
                  {item.note ? ' — ' + item.note : ''}
                </Note>
              </div>
            </div>
          ))
        )}
      </Card>

      {!isBusiness && ownerPanel}
    </div>
  )
}
