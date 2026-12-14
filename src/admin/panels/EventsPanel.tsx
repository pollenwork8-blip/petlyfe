import { useEffect, useState, type FormEvent } from 'react'
import { fmt } from '../../lib/format'
import {
  addAdminEvent,
  loadAdminEvents,
  removeAdminEvent,
  type AdminEvent,
} from '../adminApi'

/** Events show on Friends, under Upcoming events, on every device. */
export function EventsPanel({ adminKey }: { adminKey: string }) {
  const [list, setList] = useState<AdminEvent[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [place, setPlace] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    const next = await loadAdminEvents(adminKey)
    setLoading(false)
    setList(next)
    if (!next) setError('Could not read the events. Check the key and the connection.')
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim() || !date) return
    setSaving(true)
    const result = await addAdminEvent(adminKey, {
      title: title.trim(),
      date,
      place: place.trim(),
    })
    setSaving(false)
    if (!result?.ok) {
      setError('The event did not save.')
      return
    }
    setError('')
    setTitle('')
    setDate('')
    setPlace('')
    void load()
  }

  const remove = async (id: string) => {
    const result = await removeAdminEvent(adminKey, id)
    if (!result?.ok) {
      setError('The event did not come off the list.')
      return
    }
    setError('')
    setList((rows) => rows?.filter((row) => row.id !== id) ?? rows)
  }

  return (
    <>
      <div className="panel-head">
        <h2>
          Events <span className="count">{list?.length ?? 0}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <form className="event-form" onSubmit={publish}>
        <input
          aria-label="Event title"
          placeholder="Event"
          maxLength={80}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <input
          aria-label="Event date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <input
          aria-label="Event place"
          placeholder="Place (optional)"
          maxLength={80}
          value={place}
          onChange={(event) => setPlace(event.target.value)}
        />
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Add event'}
        </button>
      </form>

      {error && (
        <p className="declined-reason">
          <b>Events</b>
          {error}
        </p>
      )}

      {list === null ? (
        <p className="empty">{loading ? 'Reading events…' : 'No answer from the database.'}</p>
      ) : list.length === 0 ? (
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
              {list.map((event) => (
                <tr key={event.id}>
                  <td>{event.title}</td>
                  <td>{fmt(event.date)}</td>
                  <td>{event.place || '—'}</td>
                  <td>
                    <button type="button" className="decline" onClick={() => void remove(event.id)}>
                      Remove
                    </button>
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
