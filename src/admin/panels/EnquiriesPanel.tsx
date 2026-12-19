import { useEffect, useState } from 'react'
import { timeAgo } from '../../lib/format'
import { closeEnquiry, loadEnquiries, type MarketEnquiry } from '../../lib/marketEnquiries'

/** Claims sent from the Market's PetLyfe pick cards. */
export function EnquiriesPanel({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<MarketEnquiry[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    const next = await loadEnquiries(adminKey)
    setLoading(false)
    setList(next)
    setError(next === null ? 'Could not read enquiries. Check the key and the connection.' : '')
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const finish = async (id: string) => {
    const ok = await closeEnquiry(adminKey, id)
    if (!ok) {
      setError('Could not mark that enquiry done.')
      return
    }
    setError('')
    setList(
      (rows) => rows?.map((row) => (row.id === id ? { ...row, status: 'done' as const } : row)) ?? rows,
    )
  }

  const open = list?.filter((row) => row.status === 'new').length ?? 0

  return (
    <>
      <div className="panel-head">
        <h2>
          Enquiries <span className="count">{list?.length ?? 0}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <p className="empty">{open} still new. A done enquiry stays on the list.</p>
      {error && (
        <p className="declined-reason">
          <b>Enquiries</b>
          {error}
        </p>
      )}

      {list === null ? (
        <p className="empty">{loading ? 'Reading enquiries…' : 'No answer from the database.'}</p>
      ) : list.length === 0 ? (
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
              {list.map((entry) => (
                <tr key={entry.id} className={entry.status === 'done' ? 'done' : undefined}>
                  <td>{entry.business}</td>
                  <td>
                    {entry.kind === 'claim' ? 'Claim' : entry.kind === 'seller' ? 'Shop seller' : 'Enquiry'}
                  </td>
                  <td>{entry.name}</td>
                  <td>{entry.contact}</td>
                  <td>{entry.suburb || '—'}</td>
                  <td>{entry.message || '—'}</td>
                  <td>{timeAgo(entry.created)}</td>
                  <td>
                    {entry.status === 'new' ? (
                      <button type="button" onClick={() => void finish(entry.id)}>
                        Mark done
                      </button>
                    ) : (
                      <span className="muted">Done</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
