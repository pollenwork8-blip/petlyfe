import { useEffect, useState } from 'react'
import { loadDownloads, type DownloadRow } from '../../lib/downloads'

/** Finished installs, by platform and by week. */
export function DownloadsPanel({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<DownloadRow[] | null>(null)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    const next = await loadDownloads(adminKey)
    setLoading(false)
    setList(next)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const thisWeek = (list ?? []).filter((row) => new Date(row.created_at).getTime() >= weekAgo).length
  const on = (name: string) => (list ?? []).filter((row) => row.platform === name).length

  return (
    <>
      <div className="panel-head">
        <h2>
          Downloads <span className="count">{list?.length ?? 0}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {list === null ? (
        <p className="empty">
          {loading
            ? 'Reading the install count…'
            : 'Could not read the install count. Check the key and the connection.'}
        </p>
      ) : (
        <>
          <section className="stats">
            <div className="stat">
              <b>{list.length}</b>
              <span>Installs, all time</span>
            </div>
            <div className="stat">
              <b>{thisWeek}</b>
              <span>Installs, last 7 days</span>
            </div>
            <div className="stat">
              <b>{on('ios')}</b>
              <span>On iPhone and iPad</span>
            </div>
            <div className="stat">
              <b>{on('android')}</b>
              <span>On Android</span>
            </div>
            <div className="stat">
              <b>{on('desktop')}</b>
              <span>On desktop</span>
            </div>
          </section>

          {list.length === 0 ? (
            <p className="empty">No install has finished yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Platform</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((row, index) => (
                    <tr key={index}>
                      <td>{new Date(row.created_at).toLocaleString()}</td>
                      <td>{row.platform}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
