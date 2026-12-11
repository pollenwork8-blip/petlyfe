import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input } from '../components/ui/Field'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { formText } from '../lib/file'
import { fmt, wa } from '../lib/format'
import { Icon } from '../lib/icons'
import { seedsWithoutListing, type SeedGroomer } from '../lib/groomers'
import { sendEnquiry } from '../lib/marketEnquiries'
import { approvedProviders, providerWhatsApp, type MarketProvider } from '../lib/market'
import { usePet } from '../store/PetStore'
import type { MarketListing, MarketSuggestion } from '../types'
import { ProviderListingForm } from './market/ProviderListingForm'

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

/** Everything an approved groomer sent, shown in full rather than as a card summary. */
function ProviderProfile({ provider, onBack }: { provider: MarketProvider; onBack: () => void }) {
  const { listing } = provider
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

  return (
    <Card className="market-profile">
      <button type="button" className="link-btn market-back" onClick={onBack}>
        ← All groomers
      </button>
      {listing.cover?.data && (
        <img
          className="market-profile-cover"
          src={listing.cover.data}
          alt={'A photo from ' + listing.business}
        />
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
      <a
        className="btn market-book"
        href={providerWhatsApp(listing)}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Icon name="comment" size={15} />
        Book on WhatsApp
      </a>
      {facts.length > 0 && (
        <div className="market-profile-facts">
          {facts.map((fact) => (
            <div key={fact.label}>
              <span className="k">{fact.label}</span>
              <span className="v">{fact.value}</span>
            </div>
          ))}
        </div>
      )}
      {listing.about && <p className="market-profile-about">{listing.about}</p>}
      {!!listing.gallery?.length && (
        <div className="market-profile-gallery">
          {listing.gallery.map((photo, index) =>
            photo?.data ? (
              <img
                key={index}
                src={photo.data}
                alt={listing.business + ' photo ' + (index + 1)}
              />
            ) : null,
          )}
        </div>
      )}
    </Card>
  )
}

export function MarketScreen() {
  const { state, session, update } = usePet()
  const { notify } = useToast()
  const [providers, setProviders] = useState(() => approvedProviders(session))
  /** The provider whose full profile is open, by listing key. */
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [showListing, setShowListing] = useState(false)
  /** The pick card whose enquiry form is open, and what it asks for. */
  const [enquiry, setEnquiry] = useState<{ groomer: SeedGroomer; kind: 'enquiry' | 'claim' } | null>(
    null,
  )
  const [sending, setSending] = useState(false)
  const [headerHeight, setHeaderHeight] = useState(0)
  const formRef = useRef<HTMLDivElement>(null)
  const suggestions = state.market
  const listing = state.listings[0]
  const where = [state.acct.address.suburb, state.acct.address.city].filter(Boolean).join(', ')
  const openProvider = providers.find((entry) => entry.key === openKey) ?? null
  // A business with an approved listing keeps that card only, so the Market
  // never shows the same groomer twice.
  const seeds = seedsWithoutListing(providers.map((entry) => entry.listing.business))

  // A decision made in the admin console in another tab lands in the store, so
  // re-read the approved listings when this tab comes back into view.
  useEffect(() => {
    const sync = () => setProviders(approvedProviders(session))
    window.addEventListener('storage', sync)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [session])

  // The cover runs up behind the sticky app bar, so it needs the bar's height.
  useLayoutEffect(() => {
    const header = document.querySelector('header')
    if (!header) return
    const sync = () => setHeaderHeight(header.getBoundingClientRect().height)
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(header)
    return () => observer.disconnect()
  }, [])

  // Opening the suggestion form should bring it into view, not leave it below the fold.
  useEffect(() => {
    if (!showForm) return
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    formRef.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [showForm])

  // A profile replaces the hero, so start it at the top instead of mid-page.
  const openProfile = (key: string) => {
    setOpenKey(key)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const share = (text: string) =>
    window.open(wa(text), '_blank', 'noopener,noreferrer')

  const invite = () => {
    const place = where || 'your area'
    share(
      `Hi! I’m using PetLyfe, a market built for independent mobile groomers. We list mobile grooming only, so every groom happens at the pet’s home. Would you like your business listed in ${place}? In the app, open Market → “Are you a mobile groomer? Ask to be listed” and send your details. PetLyfe checks every listing before it goes live.`,
    )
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

  const sendToPetLyfe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!enquiry) return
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
    const claim = enquiry.kind === 'claim'
    setSending(true)
    const outcome = await sendEnquiry({
      business: enquiry.groomer.business,
      groomerId: enquiry.groomer.id,
      kind: enquiry.kind,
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
    setEnquiry(null)
    notify(claim ? 'Claim sent to PetLyfe' : 'Enquiry sent to PetLyfe')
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

  const withdraw = (item: MarketListing) => {
    update((draft) => {
      draft.listings = draft.listings.filter((entry) => entry.id !== item.id)
    })
    notify('Listing request withdrawn', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          if (!draft.listings.some((entry) => entry.id === item.id)) {
            draft.listings.unshift(item)
          }
        }),
    })
  }

  return (
    <>
      {!openProvider && (
      <Card
        className="market-cover"
        style={headerHeight ? ({ '--market-head': `${headerHeight}px` } as CSSProperties) : undefined}
      >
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
          <b className="market-headline">Mobile grooming, from independent groomers</b>
          <Button className="market-cta" type="button" onClick={() => setShowForm(true)}>
            <Icon name="sparkle" size={14} />
            Suggest a groomer
          </Button>
        </div>
      </Card>
      )}

      {openProvider && (
        <ProviderProfile provider={openProvider} onBack={() => setOpenKey(null)} />
      )}

      {!openProvider && (
        <Card className="market-list">
          <div className="row">
            <div className="k with-ic">
              <Icon name="users" size={12} />
              Groomers in the Market
            </div>
            {(providers.length > 0 || seeds.length > 0) && (
              <Tag>{providers.length + seeds.length}</Tag>
            )}
          </div>

          {providers.length === 0 && seeds.length === 0 ? (
            <div className="market-empty">
              <Empty
                icon="users"
                title="No groomers listed yet"
                hint="Know a groomer nearby? Suggest them."
              />
              <Button variant="ghost" type="button" onClick={() => setShowForm(true)}>
                Suggest a groomer
              </Button>
            </div>
          ) : (
            <>
            {seeds.length > 0 && (
              <Note>
                PetLyfe picks. Book through PetLyfe and we pass your enquiry to the groomer.
              </Note>
            )}
            {seeds.map((groomer) => (
              <div className="market-provider-card" key={groomer.id}>
                <div className="market-provider-open">
                  <img
                    className="market-provider-cover"
                    src={groomer.photo}
                    alt={'A photo from ' + groomer.business}
                    loading="lazy"
                  />
                  <span className="market-provider-badge pick">
                    <Icon name="check" size={10} />
                    PetLyfe pick
                  </span>
                  <span className="market-provider-id">
                    <span className="market-avatar" aria-hidden="true">
                      {initials(groomer.business)}
                    </span>
                    <b>{groomer.business}</b>
                  </span>
                </div>

                <div className="market-facts-line">
                  <Tag>
                    <Icon name="map" size={10} />
                    {groomer.areas}
                  </Tag>
                  <Tag>{groomer.services}</Tag>
                </div>

                {enquiry?.groomer.id === groomer.id ? (
                  <form className="market-enquiry" onSubmit={sendToPetLyfe}>
                    <div className="market-enquiry-head">
                      <b>
                        {enquiry.kind === 'claim'
                          ? 'Claim ' + groomer.business
                          : 'Ask PetLyfe to book ' + groomer.business}
                      </b>
                      <button
                        type="button"
                        className="market-close"
                        aria-label="Close the enquiry form"
                        onClick={() => setEnquiry(null)}
                      >
                        ✕
                      </button>
                    </div>
                    <Note>
                      {enquiry.kind === 'claim'
                        ? 'PetLyfe checks the business, then hands the profile to you.'
                        : 'PetLyfe receives this and passes it to the groomer.'}
                    </Note>
                    <Field label="Your name">
                      <Input name="name" defaultValue={state.acct.owner} />
                    </Field>
                    <Field label="Your number or email">
                      <Input
                        name="contact"
                        defaultValue={state.acct.phone || state.acct.email}
                      />
                    </Field>
                    <Field label="Your suburb">
                      <Input name="suburb" defaultValue={state.acct.address.suburb} />
                    </Field>
                    <Field label={enquiry.kind === 'claim' ? 'Anything else' : 'About your pet'}>
                      <Input
                        name="message"
                        placeholder={
                          enquiry.kind === 'claim'
                            ? 'Your role at the business'
                            : 'Breed, size and what you need'
                        }
                      />
                    </Field>
                    <div className="cart-actions">
                      <Button variant="ghost" type="button" onClick={() => setEnquiry(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={sending}>
                        {sending ? 'Sending…' : enquiry.kind === 'claim' ? 'Send claim' : 'Send enquiry'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="market-provider-actions">
                    <Button
                      type="button"
                      onClick={() => setEnquiry({ groomer, kind: 'enquiry' })}
                    >
                      <Icon name="comment" size={14} />
                      Enquire through PetLyfe
                    </Button>
                  </div>
                )}
                {enquiry?.groomer.id !== groomer.id && (
                  <button
                    type="button"
                    className="link-btn market-claim"
                    onClick={() => setEnquiry({ groomer, kind: 'claim' })}
                  >
                    Is this your business? Claim this profile
                  </button>
                )}
              </div>
            ))}

            {providers.map(({ key, listing: groomer }) => (
              <div className="market-provider-card" key={key}>
                <button
                  type="button"
                  className="market-provider-open"
                  onClick={() => openProfile(key)}
                  aria-label={'Open ' + groomer.business + ' profile'}
                >
                  {groomer.cover?.data ? (
                    <img
                      className="market-provider-cover"
                      src={groomer.cover.data}
                      alt={'A photo from ' + groomer.business}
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
                  <span className="market-provider-id">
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
                    <b>{groomer.business}</b>
                  </span>
                </button>

                {(groomer.areas || groomer.services) && (
                  <div className="market-facts-line">
                    {groomer.areas && (
                      <Tag>
                        <Icon name="map" size={10} />
                        {groomer.areas}
                      </Tag>
                    )}
                    {groomer.services && <Tag>{groomer.services}</Tag>}
                  </div>
                )}

                <div className="market-provider-actions">
                  <Button variant="ghost" type="button" onClick={() => openProfile(key)}>
                    View profile
                  </Button>
                  <a
                    className="btn market-provider-book"
                    href={providerWhatsApp(groomer)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={'Message ' + groomer.business + ' on WhatsApp'}
                  >
                    <Icon name="comment" size={14} />
                    WhatsApp
                  </a>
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
                <Input name="note" placeholder="Optional" />
              </Field>
              <div className="cart-actions">
                <Button variant="ghost" type="button" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit">Add suggestion</Button>
              </div>
              <button type="button" className="link-btn market-wa" onClick={invite}>
                Send the invite on WhatsApp instead
              </button>
            </form>
          </Card>
        </div>
      )}

      <Card className="market-list">
        <div className="row">
          <div className="k with-ic">
            <Icon name="paw" size={12} />
            Groomers you suggested
          </div>
          {suggestions.length > 0 && <Tag>{suggestions.length}</Tag>}
        </div>
        {suggestions.length === 0 ? (
          <Note>Nothing suggested yet.</Note>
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

      {showListing ? (
        <ProviderListingForm
          place={where}
          previous={listing?.status === 'rejected' ? listing : undefined}
          onCancel={() => setShowListing(false)}
          onSubmitted={() => setShowListing(false)}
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
          {listing.status === 'pending' && (
            <>
              <Button variant="ghost" type="button" onClick={() => withdraw(listing)}>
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
              <Button variant="ghost" type="button" onClick={() => setShowListing(true)}>
                Send details again
              </Button>
            </>
          )}
        </Card>
      ) : (
        <Card className="market-owner">
          <div className="k with-ic">
            <Icon name="shop" size={12} />
            Are you a mobile groomer?
          </div>
          <Button variant="ghost" type="button" onClick={() => setShowListing(true)}>
            Ask to be listed
          </Button>
        </Card>
      )}
    </>
  )
}
