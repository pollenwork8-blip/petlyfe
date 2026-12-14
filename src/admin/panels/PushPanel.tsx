import { useEffect, useState } from 'react'
import { loadPushInfo, sendBroadcast, type PushInfo } from '../adminApi'

/** The push phones, and one message to all of them. */
export function PushPanel({ adminKey }: { adminKey: string }) {
  const [info, setInfo] = useState<PushInfo | null>(null)
  const [failed, setFailed] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    const next = await loadPushInfo(adminKey)
    setInfo(next)
    setFailed(next === null)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const send = async () => {
    if (!title.trim() || !message.trim() || !confirm) return
    setSending(true)
    setError('')
    setResult('')
    const answer = await sendBroadcast(adminKey, title.trim(), message.trim())
    setSending(false)
    if (!answer) {
      setError('The message did not go. Check the key and the connection.')
      return
    }
    setResult(
      'Sent to ' + answer.sent + ' phone' + (answer.sent === 1 ? '' : 's') +
        (answer.failed ? ' · ' + answer.failed + ' failed' : '') +
        (answer.dropped ? ' · ' + answer.dropped + ' old address removed' : '') +
        '.',
    )
    setTitle('')
    setMessage('')
    setConfirm(false)
    void load()
  }

  return (
    <>
      <div className="panel-head">
        <h2>Push</h2>
        <button type="button" className="ghost" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {failed && (
        <p className="declined-reason">
          <b>Push phones</b>
          Could not read the phone count. Check the key and the connection.
        </p>
      )}

      <section className="stats">
        <div className="stat">
          <b>{info ? info.phones : '…'}</b>
          <span>Phones with push on</span>
        </div>
        <div className="stat">
          <b>{info ? info.accounts : '…'}</b>
          <span>Accounts with a phone</span>
        </div>
        <div className="stat">
          <b>{info ? (info.ready ? 'Ready' : 'No keys') : '…'}</b>
          <span>Push keys on the server</span>
        </div>
      </section>

      <h2>Send one message to every phone</h2>
      <p className="note">
        This goes to every owner who turned push on. It cannot be taken back. Check the words
        before you send. The daily care message and the pet day message send themselves.
      </p>
      <div className="form-stack">
        <input
          aria-label="Message title"
          placeholder="Title"
          maxLength={60}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <textarea
          aria-label="Message body"
          placeholder="Message"
          maxLength={160}
          rows={3}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={confirm}
            onChange={(event) => setConfirm(event.target.checked)}
          />
          <span>
            I want to send this to all {info?.phones ?? 0} phone
            {info?.phones === 1 ? '' : 's'} now.
          </span>
        </label>
        {error && <p className="declined-reason">{error}</p>}
        {result && <p className="notice">{result}</p>}
        <div>
          <button
            type="button"
            disabled={sending || !confirm || !title.trim() || !message.trim() || info?.ready === false}
            onClick={() => void send()}
          >
            {sending ? 'Sending…' : 'Send to every phone'}
          </button>
        </div>
      </div>
    </>
  )
}
