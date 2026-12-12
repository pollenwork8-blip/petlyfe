import { useMemo, useState, type FormEvent } from 'react'
import { fmt, timeAgo } from '../lib/format'
import { addEvent, removeEvent, useEvents } from '../lib/events'
import { loadDownloads, type DownloadRow } from '../lib/downloads'
import { closeEnquiry, loadEnquiries, type MarketEnquiry } from '../lib/marketEnquiries'
import { decideListing, loadListingRequests } from '../lib/marketAdmin'
import { loadStore, normalizeUserData, saveStore, type Stored } from '../lib/storage'
import { loadLaunchSignups, type LaunchSignup } from '../lib/waitlist'
import type { MarketListing } from '../types'

const STATUS_LABEL: Record<MarketListing['status'], string> = {
  pending: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Declined',
}

type Filter = 'pending' | 'all' | 'approved' | 'rejected'

type Row = { email: string; listing: MarketListing; businessName: string }

/** Requests are newest first, and anything still waiting sits at the top. */
function order(a: Row, b: Row): number {
  const waiting = Number(b.listing.status === 'pending') - Number(a.listing.status === 'pending')
  return waiting || b.listing.submitted.localeCompare(a.listing.submitted) || b.listing.id - a.listing.id
}

export function AdminConsole() {
  const [store, setStore] = useState<Stored>(loadStore)
  const [filter, setFilter] = useState<Filter>('pending')
  /** Decline reasons being typed, keyed by account and listing. */
  const [reasons, setReasons] = useState<Record<string, string>>({})
  /** The event being published to the Activity screen. */
  const events = useEvents()
  const [eventTitle, setEventTitle] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [eventPlace, setEventPlace] = useState('')
  /** Why the last publish or removal did not reach the database. */
  const [eventError, setEventError] = useState('')
  /** Groomer enquiries from the database. Null means the read was refused. */
  const [enquiries, setEnquiries] = useState<MarketEnquiry[] | null>(null)
  const [enquiryError, setEnquiryError] = useState('')
  const [loadingEnquiries, setLoadingEnquiries] = useState(false)
  /** The ADMIN_KEY from the deployment, held for this tab only. */
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem('petlyfe.admin.key') ?? '')
  /** The shared queue, once the admin key has read it. Null keeps the local preview. */
  const [remoteRows, setRemoteRows] = useState<Row[] | null>(null)
  const [listingsError, setListingsError] = useState('')
  const [loadingListings, setLoadingListings] = useState(false)
  /** Finished installs from every phone and desktop. Null means the read was refused. */
  const [downloads, setDownloads] = useState<DownloadRow[] | null>(null)
  const [downloadsError, setDownloadsError] = useState('')
  const [loadingDownloads, setLoadingDownloads] = useState(false)
  /** Sign-ups from the launch page. Null means the read was refused. */
  const [signups, setSignups] = useState<LaunchSignup[] | null>(null)
  const [signupError, setSignupError] = useState('')
  const [loadingSignups, setLoadingSignups] = useState(false)

  const accounts = useMemo(
    () =>
      store.users.map((user) => ({
        user,
        data: store.data[user.email],
        // Saves hold every pet in `pets`; the first account pet is the one shown.
        pet: store.data[user.email]
          ? normalizeUserData(store.data[user.email]).pet
          : undefined,
      })),
    [store],
  )

  const localRows = useMemo<Row[]>(() => {
    const list: Row[] = []
    for (const [email, data] of Object.entries(store.data)) {
      for (const listing of data.listings ?? []) {
        list.push({ email, listing, businessName: listing.business })
      }
    }
    return list.sort(order)
  }, [store])

  // The shared queue wins once it has been read: it holds requests sent from
  // every phone, not only the accounts saved in this browser.
  const rows = remoteRows ?? localRows

  const suggestions = useMemo(
    () =>
      Object.entries(store.data).flatMap(([email, data]) =>
        (data.market ?? []).map((suggestion) => ({ email, suggestion })),
      ),
    [store],
  )

  const pending = rows.filter((row) => row.listing.status === 'pending').length
  const approved = rows.filter((row) => row.listing.status === 'approved').length
  const visible = filter === 'all' ? rows : rows.filter((row) => row.listing.status === filter)

  const decide = async (
    email: string,
    id: number,
    status: MarketListing['status'],
    reason = '',
  ) => {
    if (remoteRows !== null) {
      if (!adminKey.trim()) {
        setListingsError('Add the admin key to save a decision.')
        return
      }
      const ok = await decideListing(adminKey.trim(), id, status, reason)
      if (!ok) {
        setListingsError('Could not save that decision. Check the key and the connection.')
        return
      }
      setListingsError('')
      setRemoteRows(
        (list) =>
          list?.map((row) =>
            row.listing.id === id
              ? {
                  ...row,
                  listing: {
                    ...row.listing,
                    status,
                    declineReason:
                      status === 'rejected' ? reason.trim() || undefined : undefined,
                  },
                }
              : row,
          ) ?? list,
      )
      setReasons((all) => {
        const next = { ...all }
        delete next[email + '-' + id]
        return next
      })
      return
    }

    const fresh = loadStore()
    const listing = fresh.data[email]?.listings?.find((entry) => entry.id === id)
    if (!listing) return
    listing.status = status
    const note = reason.trim()
    if (status === 'rejected' && note) listing.declineReason = note
    else delete listing.declineReason
    saveStore(fresh)
    setStore(fresh)
    setReasons((all) => {
      const next = { ...all }
      delete next[email + '-' + id]
      return next
    })
  }

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!eventTitle.trim() || !eventDate) return
    const result = await addEvent({ title: eventTitle, date: eventDate, place: eventPlace })
    if (!result.ok) {
      setEventError(result.error)
      return
    }
    setEventError('')
    setEventTitle('')
    setEventDate('')
    setEventPlace('')
  }

  const unpublish = async (id: string) => {
    const result = await removeEvent(id)
    setEventError(result.ok ? '' : result.error)
  }

  const refreshListings = async () => {
    if (!adminKey.trim()) {
      setListingsError('Add the admin key to read the shared queue.')
      return
    }
    setLoadingListings(true)
    const list = await loadListingRequests(adminKey.trim())
    setLoadingListings(false)
    if (!list) {
      setListingsError('Could not read the queue. Check the admin key and the connection.')
      return
    }
    setRemoteRows(
      list
        .map(({ email, listing }) => ({ email, listing, businessName: listing.business }))
        .sort(order),
    )
    setListingsError('')
  }

  const rememberKey = (value: string) => {
    setAdminKey(value)
    try {
      sessionStorage.setItem('petlyfe.admin.key', value)
    } catch {
      /* private mode: the key lasts until this page closes */
    }
  }

  const refreshEnquiries = async () => {
    if (!adminKey.trim()) {
      setEnquiries(null)
      setEnquiryError('Add the admin key to read enquiries.')
      return
    }
    setLoadingEnquiries(true)
    const list = await loadEnquiries(adminKey.trim())
    setLoadingEnquiries(false)
    setEnquiries(list)
    setEnquiryError(
      list === null
        ? 'Could not read enquiries. Check the admin key and the connection, then try again.'
        : '',
    )
  }

  const refreshDownloads = async () => {
    if (!adminKey.trim()) {
      setDownloads(null)
      setDownloadsError('Add the admin key to read the download count.')
      return
    }
    setLoadingDownloads(true)
    const rows = await loadDownloads(adminKey.trim())
    setLoadingDownloads(false)
    setDownloads(rows)
    setDownloadsError(
      rows === null
        ? 'Could not read the download count. Check the admin key and the connection.'
        : '',
    )
  }

  const refreshSignups = async () => {
    if (!adminKey.trim()) {
      setSignups(null)
      setSignupError('Add the admin key to read the launch waitlist.')
      return
    }
    setLoadingSignups(true)
    const list = await loadLaunchSignups(adminKey.trim())
    setLoadingSignups(false)
    setSignups(list)
    setSignupError(
      list === null
        ? 'Could not read the launch waitlist. Check the admin key and the connection.'
        : '',
    )
  }

  const finishEnquiry = async (id: string) => {
    const ok = await closeEnquiry(adminKey.trim(), id)
    if (!ok) {
      setEnquiryError('Could not mark that enquiry done.')
      return
    }
    setEnquiryError('')
    setEnquiries(
      (list) =>
        list?.map((entry) =>
          entry.id === id ? { ...entry, status: 'done' as const } : entry,
        ) ?? list,
    )
  }

  const downloadTotal = downloads?.length ?? 0
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const downloadsThisWeek = (downloads ?? []).filter(
    (row) => new Date(row.created_at).getTime() >= weekAgo,
  ).length
  const onPlatform = (name: string) =>
    (downloads ?? []).filter((row) => row.platform === name).length

  const FILTERS: { id: Filter; label: string }[] = [
    { id: 'pending', label: 'Awaiting approval' },
    { id: 'all', label: 'All requests' },
    { id: 'approved', label: 'Approved' },
    { id: 'rejected', label: 'Declined' },
  ]

  return (
    <div className="admin">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            PL
          </span>
          <div>
            <b>PetLyfe admin</b>
            <span className="sub">Review queue · local preview</span>
          </div>
        </div>
        <button type="button" className="ghost" onClick={() => setStore(loadStore())}>
          Refresh
        </button>
      </header>

      <p className="notice">
        <b>Shared review queue.</b> Add the admin key to read applications sent from any phone.
        Accounts and suggestions below still come from this browser, and admin sign-in is not
        built yet.
      </p>

      <section className="stats">
        <div className="stat">
          <b>{accounts.length}</b>
          <span>Accounts on this device</span>
        </div>
        <div className="stat">
          <b>{pending}</b>
          <span>Listings awaiting approval</span>
        </div>
        <div className="stat">
          <b>{approved}</b>
          <span>Approved listings</span>
        </div>
        <div className="stat">
          <b>{suggestions.length}</b>
          <span>Groomer suggestions</span>
        </div>
      </section>

      <h2>
        Downloads <span className="count">{downloads === null ? '—' : downloadTotal}</span>
      </h2>
      <div className="event-form">
        {!adminKey.trim() && (
          <input
            type="password"
            aria-label="Admin key"
            placeholder="Admin key (ADMIN_KEY in Vercel)"
            value={adminKey}
            onChange={(event) => rememberKey(event.target.value)}
          />
        )}
        <button
          type="button"
          className="ghost"
          disabled={loadingDownloads}
          onClick={() => void refreshDownloads()}
        >
          {loadingDownloads ? 'Loading…' : 'Refresh downloads'}
        </button>
      </div>
      {downloads === null ? (
        <p className="empty">
          {downloadsError ||
            'Add the admin key above, then refresh to read the download count.'}
        </p>
      ) : (
        <section className="stats">
          <div className="stat">
            <b>{downloadTotal}</b>
            <span>Downloads, all time</span>
          </div>
          <div className="stat">
            <b>{downloadsThisWeek}</b>
            <span>Downloads, last 7 days</span>
          </div>
          <div className="stat">
            <b>{onPlatform('ios')}</b>
            <span>On iPhone and iPad</span>
          </div>
          <div className="stat">
            <b>{onPlatform('android')}</b>
            <span>On Android</span>
          </div>
          <div className="stat">
            <b>{onPlatform('desktop')}</b>
            <span>On desktop</span>
          </div>
        </section>
      )}
      {downloads !== null && downloadsError && (
        <p className="declined-reason">{downloadsError}</p>
      )}

      <h2>
        Launch waitlist <span className="count">{signups === null ? '—' : signups.length}</span>
      </h2>
      <div className="event-form">
        <button
          type="button"
          className="ghost"
          disabled={loadingSignups}
          onClick={() => void refreshSignups()}
        >
          {loadingSignups ? 'Loading…' : 'Refresh waitlist'}
        </button>
      </div>
      {signups === null ? (
        <p className="empty">
          {signupError ||
            'The launch page saves sign-ups to the PetLyfe database. Add the admin key above to read them.'}
        </p>
      ) : signups.length === 0 ? (
        <p className="empty">No sign-ups yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="enquiries-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Phone</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {signups.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <a href={'mailto:' + entry.email}>{entry.email}</a>
                  </td>
                  <td>
                    <a href={'tel:' + entry.phone}>{entry.phone}</a>
                  </td>
                  <td>{timeAgo(entry.created)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {signups !== null && signupError && <p className="declined-reason">{signupError}</p>}

      <h2>
        Listing requests <span className="count">{rows.length}</span>
      </h2>
      <div className="event-form">
        <input
          type="password"
          aria-label="Admin key"
          placeholder="Admin key (ADMIN_KEY in Vercel)"
          value={adminKey}
          onChange={(event) => rememberKey(event.target.value)}
        />
        <button
          type="button"
          className="ghost"
          disabled={loadingListings}
          onClick={() => void refreshListings()}
        >
          {loadingListings ? 'Loading…' : 'Refresh requests'}
        </button>
      </div>
      {listingsError ? (
        <p className="declined-reason">
          <b>{listingsError}</b>
        </p>
      ) : (
        <p className="empty">
          {remoteRows === null
            ? 'Showing applications saved in this browser. Add the key to read the shared queue.'
            : 'Shared queue loaded. A decision here reaches every phone.'}
        </p>
      )}
      <div className="filters" role="group" aria-label="Filter listing requests">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={filter === item.id ? 'on' : 'ghost'}
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="empty">
          {rows.length === 0
            ? 'No listing requests yet. Groomers who send the Market form appear here.'
            : 'Nothing in this filter.'}
        </p>
      ) : (
        visible.map(({ email, listing }) => (
          <article className="application" key={email + '-' + listing.id}>
            <div className="application-head">
              <div>
                <h3>{listing.business}</h3>
                <p className="meta">
                  {listing.owner} · <a href={'mailto:' + listing.email}>{listing.email}</a>
                </p>
              </div>
              <span className={'pill ' + listing.status}>{STATUS_LABEL[listing.status]}</span>
            </div>

            <dl className="facts">
              <div>
                <dt>Phone</dt>
                <dd>
                  <a href={'tel:' + listing.phone}>{listing.phone || '—'}</a>
                </dd>
              </div>
              <div>
                <dt>Areas</dt>
                <dd>{listing.areas || '—'}</dd>
              </div>
              <div>
                <dt>Services</dt>
                <dd>{listing.services || '—'}</dd>
              </div>
              <div>
                <dt>Experience</dt>
                <dd>{listing.experience ? listing.experience + ' years' : '—'}</dd>
              </div>
              <div>
                <dt>Insurance</dt>
                <dd>{listing.insurance || '—'}</dd>
              </div>
              <div>
                <dt>Qualification</dt>
                <dd>{listing.qualification || '—'}</dd>
              </div>
              <div>
                <dt>Van and equipment</dt>
                <dd>{listing.vehicle || '—'}</dd>
              </div>
              <div>
                <dt>Sent by</dt>
                <dd>{listing.submittedBy || email}</dd>
              </div>
            </dl>

            {listing.about && <p className="about">{listing.about}</p>}
            {(listing.logo?.data || listing.cover?.data || listing.gallery?.length) && (
              <div className="media">
                {listing.logo?.data && (
                  <a className="media-logo" href={listing.logo.data} download={listing.logo.name}>
                    <img src={listing.logo.data} alt={listing.business + ' logo'} />
                  </a>
                )}
                {listing.cover?.data && (
                  <a
                    className="media-cover"
                    href={listing.cover.data}
                    download={listing.cover.name}
                  >
                    <img src={listing.cover.data} alt={listing.business + ' cover'} />
                  </a>
                )}
                {listing.gallery?.map((photo, index) =>
                  photo?.data ? (
                    <a
                      className="media-thumb"
                      key={index}
                      href={photo.data}
                      download={photo.name}
                    >
                      <img
                        src={photo.data}
                        alt={listing.business + ' photo ' + (index + 1)}
                      />
                    </a>
                  ) : null,
                )}
              </div>
            )}
            {listing.proof &&
              (listing.proof.data ? (
                <a
                  className="proof"
                  href={listing.proof.data}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open proof — {listing.proof.name}
                </a>
              ) : (
                <span className="proof">
                  Proof stored privately: open {listing.proof.name} in Supabase Storage.
                </span>
              ))}

            {listing.status === 'pending' && (
              <input
                className="reason-input"
                maxLength={160}
                aria-label={'Decline reason for ' + listing.business}
                placeholder="Decline reason, shown to the provider (optional)"
                value={reasons[email + '-' + listing.id] ?? ''}
                onChange={(event) =>
                  setReasons((all) => ({
                    ...all,
                    [email + '-' + listing.id]: event.target.value,
                  }))
                }
              />
            )}
            {listing.status === 'rejected' && listing.declineReason && (
              <p className="declined-reason">
                <b>Reason sent to the provider</b>
                {listing.declineReason}
              </p>
            )}

            <footer>
              <span className="sent">Sent {fmt(listing.submitted)}</span>
              {listing.status === 'pending' ? (
                <>
                  <button type="button" onClick={() => void decide(email, listing.id, 'approved')}>
                    Approve listing
                  </button>
                  <button
                    type="button"
                    className="decline"
                    onClick={() =>
                      void decide(
                        email,
                        listing.id,
                        'rejected',
                        reasons[email + '-' + listing.id] ?? '',
                      )
                    }
                  >
                    Decline
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void decide(email, listing.id, 'pending')}
                >
                  Reopen request
                </button>
              )}
            </footer>
          </article>
        ))
      )}

      <h2>
        Events <span className="count">{events.length}</span>
      </h2>
      <form className="event-form" onSubmit={publish}>
        <input
          aria-label="Event title"
          placeholder="Event"
          maxLength={60}
          value={eventTitle}
          onChange={(event) => setEventTitle(event.target.value)}
        />
        <input
          aria-label="Event date"
          type="date"
          value={eventDate}
          onChange={(event) => setEventDate(event.target.value)}
        />
        <input
          aria-label="Event place"
          placeholder="Place (optional)"
          maxLength={60}
          value={eventPlace}
          onChange={(event) => setEventPlace(event.target.value)}
        />
        <button type="submit">Add event</button>
      </form>
      {eventError ? (
        <p className="declined-reason">
          <b>{eventError}</b>
        </p>
      ) : (
        <p className="empty">A published event shows on Friends, under Upcoming events, on every device.</p>
      )}
      {events.length === 0 ? (
        <p className="empty">No events yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Date</th>
                <th>Place</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...events]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((event) => (
                  <tr key={event.id}>
                    <td>{event.title}</td>
                    <td>{fmt(event.date)}</td>
                    <td>{event.place || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="decline"
                        onClick={() => void unpublish(event.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>
        Accounts <span className="count">{accounts.length}</span>
      </h2>
      {accounts.length === 0 ? (
        <p className="empty">No accounts saved in this browser yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Owner</th>
                <th>Email</th>
                <th>Handle</th>
                <th>Phone</th>
                <th>Home</th>
                <th>Pet</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map(({ user, data, pet }) => (
                <tr key={user.email}>
                  <td>{data?.acct.owner || user.name || '—'}</td>
                  <td>
                    <a href={'mailto:' + user.email}>{user.email}</a>
                  </td>
                  <td>{data?.acct.username ? '@' + data.acct.username : '—'}</td>
                  <td>{data?.acct.phone || '—'}</td>
                  <td>
                    {[
                      data?.acct.address.street,
                      data?.acct.address.suburb,
                      data?.acct.address.city,
                    ]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </td>
                  <td>{pet?.name ? pet.name + (pet.breed ? ' · ' + pet.breed : '') : 'No pet yet'}</td>
                  <td>{fmt(user.created)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>
        Groomer enquiries <span className="count">{enquiries?.length ?? 0}</span>
      </h2>
      <div className="event-form">
        <button
          type="button"
          className="ghost"
          disabled={loadingEnquiries}
          onClick={() => void refreshEnquiries()}
        >
          {loadingEnquiries ? 'Loading…' : 'Refresh enquiries'}
        </button>
      </div>
      {enquiries === null ? (
        <p className="empty">
          {enquiryError ||
            'Enquiries are kept in the PetLyfe database. Paste the admin key above to read them.'}
        </p>
      ) : enquiries.length === 0 ? (
        <p className="empty">No enquiries yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="enquiries-table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Type</th>
                <th>From</th>
                <th>Contact</th>
                <th>Suburb</th>
                <th>Message</th>
                <th>Sent</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {enquiries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.business}</td>
                  <td>{entry.kind === 'claim' ? 'Claim' : 'Booking'}</td>
                  <td>{entry.name}</td>
                  <td>{entry.contact}</td>
                  <td>{entry.suburb || '—'}</td>
                  <td>{entry.message || '—'}</td>
                  <td>{timeAgo(entry.created)}</td>
                  <td>
                    {entry.status === 'new' ? (
                      <button
                        type="button"
                        onClick={() => void finishEnquiry(entry.id)}
                      >
                        Mark done
                      </button>
                    ) : (
                      <span>Done</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {enquiries !== null && enquiryError && <p className="declined-reason">{enquiryError}</p>}

      <h2>
        Groomer suggestions <span className="count">{suggestions.length}</span>
      </h2>
      {suggestions.length === 0 ? (
        <p className="empty">No pet owner has suggested a groomer yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Business</th>
                <th>Area</th>
                <th>Contact</th>
                <th>Note</th>
                <th>Suggested by</th>
              </tr>
            </thead>
            <tbody>
              {suggestions.map(({ email, suggestion }) => (
                <tr key={email + '-' + suggestion.id}>
                  <td>{suggestion.name}</td>
                  <td>{suggestion.area || '—'}</td>
                  <td>{suggestion.contact || '—'}</td>
                  <td>{suggestion.note || '—'}</td>
                  <td>{email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
