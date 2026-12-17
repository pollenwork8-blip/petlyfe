import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note, Tag } from '../../components/ui/Tag'
import { rand } from '../../lib/billing'
import { plusInfo, refreshPlan, startPlan, usePlan, type PlusInfo } from '../../lib/plus'

/** What PetLyfe Care adds. Kept in one list so the card and the text agree. */
const PERKS = [
  'Your records saved in the cloud, ready for a new phone',
  'The same account on more than one phone',
  'Photos and documents saved in the cloud',
  'Reminders by email, 7 days before a date is due',
]

/** PetLyfe Care: cloud saving for this account, and the way to start it. */
export function CareCard() {
  const plan = usePlan()
  const [info, setInfo] = useState<PlusInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  // Set when Ozow sends the customer back here.
  const [returning] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('plus'),
  )

  useEffect(() => {
    void plusInfo().then(setInfo)
  }, [])

  const pay = async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    const result = await startPlan()
    if (result.state === 'started') {
      window.location.href = result.url
      return
    }
    setBusy(false)
    setNote(
      result.state === 'closed'
        ? 'Payment is not open yet.'
        : result.state === 'signed-out'
          ? 'Sign in again to pay.'
          : result.detail
            ? 'Could not start the payment: ' + result.detail
            : 'Could not start the payment. Check your connection and try again.',
    )
  }

  const until = plan.until
    ? new Date(plan.until).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : ''

  return (
    <Card>
      <div className="row">
        <b>PetLyfe Care</b>
        <Tag>{plan.active ? 'On' : 'Not on'}</Tag>
      </div>
      <Note>
        {plan.active
          ? 'Care is on until ' + until + '. Your records and files are saved in the cloud.'
          : 'PetLyfe Care keeps your records and files safe in the cloud. Everything works on this phone for free.'}
      </Note>

      {!plan.active && info?.price ? (
        <div className="care-price">
          <b>{rand(info.price)}</b>
          <span>a month</span>
        </div>
      ) : null}

      <div className="care-perks">
        {PERKS.map((perk) => (
          <div className="care-perk" key={perk}>
            <span aria-hidden="true">✓</span>
            {perk}
          </div>
        ))}
      </div>

      {!plan.active && (
        <>
          {info?.ready && info.price ? (
            <Button type="button" disabled={busy} onClick={() => void pay()}>
              {busy ? 'Opening Ozow…' : 'Pay with Ozow'}
            </Button>
          ) : (
            <Note>PetLyfe Care is not open for payment yet.</Note>
          )}
          {returning && (
            <div style={{ marginTop: 8 }}>
              <Button type="button" variant="ghost" onClick={() => void refreshPlan()}>
                I have paid — check again
              </Button>
            </div>
          )}
          {note && <Note>{note}</Note>}
        </>
      )}
    </Card>
  )
}
