import { useEffect, useState } from 'react'
import { fmt } from '../../lib/format'
import { loadPayments, type PaymentRow } from '../adminApi'

/** The Ozow rows: plan months and Market listing months. */
export function PaymentsPanel({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<PaymentRow[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = async () => {
    setLoading(true)
    const next = await loadPayments(adminKey)
    setList(next)
    setFailed(next === null)
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const paid = (list ?? []).filter((row) => row.status === 'Complete')
  const total = paid.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)

  return (
    <>
      <div className="panel-head">
        <h2>
          Payments <span className="count">{list?.length ?? 0}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {failed && (
        <p className="declined-reason">
          <b>Payments</b>
          Could not read the payment rows. Check the key and the connection.
        </p>
      )}

      <section className="stats">
        <div className="stat">
          <b>{loading ? '…' : list?.length ?? '—'}</b>
          <span>Payments started</span>
        </div>
        <div className="stat">
          <b>{loading ? '…' : paid.length}</b>
          <span>Payments complete</span>
        </div>
        <div className="stat">
          <b>{loading ? '…' : 'R' + total.toFixed(2)}</b>
          <span>Taken on completed rows</span>
        </div>
      </section>

      {list === null ? (
        <p className="empty">{loading ? 'Reading payments…' : 'No answer from the database.'}</p>
      ) : list.length === 0 ? (
        <p className="empty">No payment has started yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>What</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Started</th>
                <th>Changed</th>
              </tr>
            </thead>
            <tbody>
              {list.map((row) => (
                <tr key={row.reference}>
                  <td className="mono">{row.reference}</td>
                  <td>
                    {row.detail || '—'}
                    {row.is_test && <span className="cell-sub">Test row</span>}
                  </td>
                  <td>R{Number(row.amount ?? 0).toFixed(2)}</td>
                  <td>
                    <span className={'badge ' + (row.status === 'Complete' ? 'ok' : '')}>
                      {row.status}
                    </span>
                  </td>
                  <td>{fmt(String(row.created_at ?? '').slice(0, 10))}</td>
                  <td>{fmt(String(row.updated_at ?? '').slice(0, 10))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="note">
        The amounts come from each payment row. A row marked New never reached Ozow, and a row
        marked Complete is the only one that adds time.
      </p>
    </>
  )
}
