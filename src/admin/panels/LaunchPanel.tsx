import { useEffect, useState } from 'react'
import { loadLaunch, sendLaunch, type LaunchInfo } from '../adminApi'

/**
 * The launch list: how many names still wait for the mail, and the send.
 * A long list goes out in bites, so one call may leave names for the next.
 */
export function LaunchPanel({ adminKey }: { adminKey: string }) {
  const [info, setInfo] = useState<LaunchInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    const next = await loadLaunch(adminKey)
    setLoading(false)
    setInfo(next)
    if (!next) setError('Could not read the launch list. Check the key and the connection.')
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const send = async () => {
    setSending(true)
    setError('')
    setResult('')
    const answer = await sendLaunch(adminKey)
    setSending(false)
    if (!answer) {
      setError('The send did not run. Check the key and the connection.')
      return
    }
    setResult(
      'Mailed ' + answer.mailed + ' · pushed ' + answer.pushed + ' · ' +
        (answer.mailsLeft + answer.phonesLeft) + ' still to go.',
    )
    void load()
  }

  return (
    <>
      <div className="panel-head">
        <h2>Launch list</h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <p className="declined-reason">
          <b>Launch</b>
          {error}
        </p>
      )}

      <section className="stats">
        <div className="stat">
          <b>{info ? info.emails : '…'}</b>
          <span>Names not mailed</span>
        </div>
        <div className="stat">
          <b>{info ? info.phones : '…'}</b>
          <span>Phones not pushed</span>
        </div>
        <div className="stat">
          <b>{info ? (info.pushReady ? 'Ready' : 'No keys') : '…'}</b>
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
    </>
  )
}
