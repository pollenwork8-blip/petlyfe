import { useEffect, useMemo, useState } from 'react'
import { timeAgo } from '../../lib/format'
import {
  loadLaunch,
  loadShopWaitlist,
  loadWaitlist,
  sendLaunch,
  type LaunchInfo,
  type ShopWaitlistRow,
  type WaitlistRow,
} from '../adminApi'

/**
 * The launch tab: the send, and every waitlist sign-up. The launch page list
 * and the shop tracker list sit here too, so one refresh shows what the send
 * did to each name. The send goes out in bites, so one press may leave names
 * for the next.
 */
export function LaunchPanel({ adminKey }: { adminKey: string }) {
  const [info, setInfo] = useState<LaunchInfo | null>(null)
  const [list, setList] = useState<WaitlistRow[] | null>(null)
  const [shop, setShop] = useState<ShopWaitlistRow[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [listError, setListError] = useState('')
  const [shopError, setShopError] = useState('')
  const [result, setResult] = useState('')
  const [query, setQuery] = useState('')

  const load = async () => {
    setLoading(true)
    const [nextInfo, nextList, nextShop] = await Promise.all([
      loadLaunch(adminKey),
      loadWaitlist(adminKey),
      loadShopWaitlist(adminKey),
    ])
    setLoading(false)
    setInfo(nextInfo)
    setList(nextList)
    setShop(nextShop)
    setSendError(
      nextInfo === null ? 'Could not read the launch counts. Check the key and the connection.' : '',
    )
    setListError(
      nextList === null ? 'Could not read the launch waitlist. Check the key and the connection.' : '',
    )
    setShopError(
      nextShop === null
        ? 'Could not read the shop waitlist. Check the key, table access and connection.'
        : '',
    )
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const send = async () => {
    setSending(true)
    setSendError('')
    setResult('')
    const answer = await sendLaunch(adminKey)
    if (!answer) {
      setSending(false)
      setSendError('The send did not run. Check the key and the connection.')
      return
    }
    setResult(
      'Mailed ' + answer.mailed + ' · pushed ' + answer.pushed + ' · ' +
        (answer.mailsLeft + answer.phonesLeft) + ' still to go.',
    )
    await load()
    setSending(false)
  }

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
  const show = (value: number | undefined) =>
    loading && value === undefined ? '…' : value === undefined ? '—' : value

  return (
    <>
      <div className="panel-head">
        <h2>Launch</h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {sendError && (
        <p className="declined-reason">
          <b>Launch</b>
          {sendError}
        </p>
      )}

      <section className="stats">
        <div className="stat">
          <b>{show(info?.emails)}</b>
          <span>Names not mailed</span>
        </div>
        <div className="stat">
          <b>{show(info?.phones)}</b>
          <span>Phones not pushed</span>
        </div>
        <div className="stat">
          <b>{loading && !info ? '…' : info ? (info.pushReady ? 'Ready' : 'No keys') : '—'}</b>
          <span>Push keys on the server</span>
        </div>
      </section>

      <p className="note">
        This mails the launch message to every name on the list, and pushes the launch alert to
        every phone that asked. It marks each row as it goes, so a second press does not send the
        same mail twice. A long list needs more than one press.
      </p>

      {result && <p className="notice">{result}</p>}

      <div>
        <button
          type="button"
          className="ghost"
          disabled={sending || (info?.done ?? false)}
          onClick={() => void send()}
        >
          {sending ? 'Sending…' : info?.done ? 'All sent' : 'Send the next batch'}
        </button>
      </div>

      <h2>
        Waitlist <span className="count">{ready ? total : '—'}</span>
      </h2>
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
      {listError ? (
        <p className="declined-reason">
          <b>Launch page</b>
          {listError}
        </p>
      ) : list === null ? (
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
      {shopError ? (
        <p className="declined-reason">
          <b>Shop tracker</b>
          {shopError}
        </p>
      ) : shop === null ? (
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
        Launch page sign-ups come from petlyfe.co.za. Shop tracker sign-ups picked a collar colour
        in the app’s Shop. The launch mail goes out from this tab and marks each name as it sends.
      </p>
    </>
  )
}
