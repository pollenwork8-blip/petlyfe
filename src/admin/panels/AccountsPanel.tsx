import { useEffect, useMemo, useState } from 'react'
import { fmt, timeAgo } from '../../lib/format'
import { endPlan, grantMonths, loadAccounts, type AccountRow } from '../adminApi'

const date = (iso: string) => (iso ? fmt(iso.slice(0, 10)) : '—')

/** True while a plan's end date is still ahead. */
function planOn(row: AccountRow): boolean {
  return Boolean(row.plusUntil) && new Date(row.plusUntil).getTime() > Date.now()
}

/** Every signed-up account, its pets, its plan and its phones. */
export function AccountsPanel({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<AccountRow[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')

  const load = async () => {
    setLoading(true)
    const next = await loadAccounts(adminKey)
    setLoading(false)
    setList(next)
    setError(next === null ? 'Could not read the accounts. Check the key and the connection.' : '')
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return list ?? []
    return (list ?? []).filter((row) =>
      [row.email, row.owner, row.username, row.place, row.phone, ...row.pets]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [list, query])

  const changePlan = async (row: AccountRow, months: number) => {
    setBusy(row.id)
    const result = months > 0 ? await grantMonths(adminKey, row.id, months) : await endPlan(adminKey, row.id)
    setBusy('')
    if (!result) {
      setError('Could not save the plan for ' + row.email + '.')
      return
    }
    setError('')
    void load()
  }

  return (
    <>
      <div className="panel-head">
        <h2>
          Accounts <span className="count">{list?.length ?? 0}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <input
        className="search"
        type="search"
        aria-label="Search accounts"
        placeholder="Search an email, a name, a pet or a place"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {error && (
        <p className="declined-reason">
          <b>Accounts</b>
          {error}
        </p>
      )}

      {list === null ? (
        <p className="empty">{loading ? 'Reading the accounts…' : 'No answer from the database.'}</p>
      ) : visible.length === 0 ? (
        <p className="empty">No account matches that search.</p>
      ) : (
        <div className="account-grid">
          {visible.map((row) => (
            <article className="account-card" key={row.id}>
              <div className="account-head">
                <div>
                  <b>{row.owner || row.email}</b>
                  <span className="cell-sub">
                    <a href={'mailto:' + row.email}>{row.email}</a>
                  </span>
                  {row.username && <span className="cell-sub">@{row.username}</span>}
                  {row.phone && (
                    <span className="cell-sub">
                      <a href={'tel:' + row.phone}>{row.phone}</a>
                    </span>
                  )}
                </div>
                {planOn(row) ? (
                  <span className="badge ok">Care until {date(row.plusUntil)}</span>
                ) : row.plusUntil ? (
                  <span className="badge">Ended {date(row.plusUntil)}</span>
                ) : (
                  <span className="badge">Free</span>
                )}
              </div>

              <dl className="facts">
                <div>
                  <dt>Pets</dt>
                  <dd>
                    {row.pets.length === 0 ? (
                      <span className="muted">No pet yet</span>
                    ) : (
                      row.pets.join(', ')
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Place</dt>
                  <dd>{row.place || '—'}</dd>
                </div>
                <div>
                  <dt>Phones</dt>
                  <dd>{row.pushPhones}</dd>
                </div>
                <div>
                  <dt>Joined</dt>
                  <dd>{date(row.created)}</dd>
                </div>
                <div>
                  <dt>Last in</dt>
                  <dd>{row.lastSignIn ? timeAgo(row.lastSignIn) : <span className="muted">Never</span>}</dd>
                </div>
                {row.plusSource && (
                  <div>
                    <dt>Plan source</dt>
                    <dd>{row.plusSource}</dd>
                  </div>
                )}
              </dl>

              <div className="row-actions">
                <button type="button" disabled={busy === row.id} onClick={() => void changePlan(row, 1)}>
                  Add 1 month
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={busy === row.id || !planOn(row)}
                  onClick={() => void changePlan(row, 0)}
                >
                  End plan
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="note">
        A plan change writes to the same table the app reads, so the account sees it at its next
        save. A manual month is marked with the source “manual”.
      </p>
    </>
  )
}
