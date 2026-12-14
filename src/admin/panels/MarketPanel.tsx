import { useEffect, useState } from 'react'
import { fmt } from '../../lib/format'
import { decideListing, loadListingRequests, type ListingRequest } from '../../lib/marketAdmin'
import type { MarketListing } from '../../types'

const STATUS_LABEL: Record<MarketListing['status'], string> = {
  pending: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Declined',
}

type Filter = 'pending' | 'all' | 'approved' | 'rejected'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Awaiting approval' },
  { id: 'all', label: 'All' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Declined' },
]

/** Requests are newest first, and anything still waiting sits at the top. */
function order(a: ListingRequest, b: ListingRequest): number {
  const waiting = Number(b.listing.status === 'pending') - Number(a.listing.status === 'pending')
  return waiting || b.listing.submitted.localeCompare(a.listing.submitted) || b.listing.id - a.listing.id
}

/** The Market review queue. */
export function MarketPanel({ adminKey }: { adminKey: string }) {
  const [rows, setRows] = useState<ListingRequest[] | null>(null)
  const [filter, setFilter] = useState<Filter>('pending')
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    const list = await loadListingRequests(adminKey)
    setLoading(false)
    if (!list) {
      setRows(null)
      setError('Could not read the queue. Check the admin key and the connection.')
      return
    }
    setRows([...list].sort(order))
    setError('')
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const decide = async (row: ListingRequest, status: MarketListing['status'], reason = '') => {
    const id = row.listing.id
    const ok = await decideListing(adminKey, id, status, reason)
    if (!ok) {
      setError('Could not save that decision. Check the key and the connection.')
      return
    }
    setError('')
    setRows(
      (list) =>
        list?.map((entry) =>
          entry.listing.id === id
            ? {
                ...entry,
                listing: {
                  ...entry.listing,
                  status,
                  declineReason: status === 'rejected' ? reason.trim() || undefined : undefined,
                },
              }
            : entry,
        ) ?? list,
    )
    setReasons((all) => {
      const next = { ...all }
      delete next[id]
      return next
    })
  }

  const pending = rows?.filter((row) => row.listing.status === 'pending').length ?? 0
  const visible = (rows ?? []).filter((row) => filter === 'all' || row.listing.status === filter)

  return (
    <>
      <div className="panel-head">
        <h2>
          Market listings <span className="count">{rows?.length ?? 0}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <p className="empty">
        {pending} waiting for a decision. An approval or a decline reaches every phone.
      </p>
      {error && (
        <p className="declined-reason">
          <b>Listing queue</b>
          {error}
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

      {rows === null ? (
        <p className="empty">{loading ? 'Reading the queue…' : 'No answer from the database.'}</p>
      ) : visible.length === 0 ? (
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
                    <a className="media-thumb" key={index} href={photo.data} download={photo.name}>
                      <img src={photo.data} alt={listing.business + ' photo ' + (index + 1)} />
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
                value={reasons[listing.id] ?? ''}
                onChange={(event) =>
                  setReasons((all) => ({ ...all, [listing.id]: event.target.value }))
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
                  <button type="button" onClick={() => void decide({ email, listing }, 'approved')}>
                    Approve listing
                  </button>
                  <button
                    type="button"
                    className="decline"
                    onClick={() =>
                      void decide({ email, listing }, 'rejected', reasons[listing.id] ?? '')
                    }
                  >
                    Decline
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void decide({ email, listing }, 'pending')}
                >
                  Reopen request
                </button>
              )}
            </footer>
          </article>
        ))
      )}
    </>
  )
}
