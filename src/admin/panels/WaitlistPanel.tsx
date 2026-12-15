import { useEffect, useMemo, useState } from 'react'
import { timeAgo } from '../../lib/format'
import {
  loadShopWaitlist,
  loadWaitlist,
  type ShopWaitlistRow,
  type WaitlistRow,
} from '../adminApi'

/**
 * Every waitlist sign-up: the launch page (email and phone) and the shop's
 * tracker list (email and colour). Both read through the admin key only.
 */
export function WaitlistPanel({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<WaitlistRow[] | null>(null)
  const [shop, setShop] = useState<ShopWaitlistRow[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [shopError, setShopError] = useState('')
  const [query, setQuery] = useState('')

  const load = async () => {
    setLoading(true)
    const [next, nextShop] = await Promise.all([
      loadWaitlist(adminKey),
      loadShopWaitlist(adminKey),
    ])
    setLoading(false)
    setList(next)
    setShop(nextShop)
    setError(next === null ? 'Could not read the launch waitlist. Check the key and the connection.' : '')
    setShopError(
      nextShop === null ? 'Could not read the shop waitlist. Check the key, table access and connection.' : '',
    )
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const needle = query.trim().toLowerCase()

  const visible = useMemo(() => {
    if (!needle) return list ?? []
    return (list ?? []).filter((row) =>
      [row.email, row.phone].join(' ').toLowerCase().includes(needle),
    )
  }, [list, needle])

  const visibleShop = useMemo(() => {
    if (!needle) return shop ?? []
    return (shop ?? []).filter((row) =>
      [row.email, row.colour].join(' ').toLowerCase().includes(needle),
    )
  }, [shop, needle])

  const sent = (list ?? []).filter((row) => row.mailed_at).length
  const total = (list?.length ?? 0) + (shop?.length ?? 0)
  const ready = list !== null || shop !== null

  return (
    <>
      <div className="panel-head">
        <h2>
          Waitlist <span className="count">{ready ? total : '—'}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <input
        className="search"
        type="search"
        aria-label="Search the waitlists"
        placeholder="Search an email, phone or colour"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <h2>
        Launch page <span className="count">{list?.length ?? '—'}</span>
      </h2>
      {error && (
        <p className="declined-reason">
          <b>Launch page</b>
          {error}
        </p>
      )}
      {list === null ? (
        <p className="empty">
          {loading ? 'Reading the launch waitlist…' : 'No answer from the database.'}
        </p>
      ) : list.length === 0 ? (
        <p className="empty">No one has joined the launch waitlist yet.</p>
      ) : visible.length === 0 ? (
        <p className="empty">No sign-up matches that search.</p>
      ) : (
        <>
          <p className="empty">
            {list.length} on the launch list. The launch mail has gone to {sent}.
          </p>
          <div className="table-wrap">
            <table className="enquiries-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Joined</th>
                  <th>Launch mail</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <a href={'mailto:' + row.email}>{row.email}</a>
                    </td>
                    <td>{row.phone ? <a href={'tel:' + row.phone}>{row.phone}</a> : '—'}</td>
                    <td>{timeAgo(row.created_at)}</td>
                    <td>
                      <span className={row.mailed_at ? 'badge ok' : 'badge'}>
                        {row.mailed_at ? 'Sent' : 'Not sent'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2>
        Shop tracker <span className="count">{shop?.length ?? '—'}</span>
      </h2>
      {shopError && (
        <p className="declined-reason">
          <b>Shop tracker</b>
          {shopError}
        </p>
      )}
      {shop === null ? (
        <p className="empty">
          {loading ? 'Reading the shop waitlist…' : 'No answer from the database.'}
        </p>
      ) : shop.length === 0 ? (
        <p className="empty">No one has joined the shop waitlist yet.</p>
      ) : visibleShop.length === 0 ? (
        <p className="empty">No sign-up matches that search.</p>
      ) : (
        <div className="table-wrap">
          <table className="enquiries-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Colour</th>
              </tr>
            </thead>
            <tbody>
              {visibleShop.map((row) => (
                <tr key={row.email + '|' + row.colour}>
                  <td>
                    <a href={'mailto:' + row.email}>{row.email}</a>
                  </td>
                  <td>
                    <span className="badge">{row.colour || '—'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="note">
        Launch page sign-ups come from petlyfe.co.za. The Launch tab sends the opening mail to the
        names marked “Not sent”. Shop tracker sign-ups picked a collar colour in the app’s Shop.
      </p>
    </>
  )
}
