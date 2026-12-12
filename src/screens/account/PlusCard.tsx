import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note, Tag } from '../../components/ui/Tag'
import { rand } from '../../lib/billing'
import { plusInfo, refreshPlan, startPlan, usePlan, type PlusInfo } from '../../lib/plus'

/** What the plan adds. Kept in one list so the card, the locks and the text agree. */
const PERKS = [
  'Reminders by email, 7 days before a date is due',
  'Pet files: insurance, pedigree and vet papers',
  'More than one pet on the same account',
  'A Market listing for a grooming business',
]

/** The one paid plan, and the way to start it. */
export function PlusCard() {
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
        ? 'The plan is not open for payment yet.'
        : result.state === 'signed-out'
          ? 'Sign in again to pay.'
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
    <div id="plus">
      <Card>
        <div className="row">
          <b>PetLyfe Plus</b>
          <Tag>{plan.active ? 'On' : 'Not on'}</Tag>
        </div>
        <Note>
          {plan.active
            ? 'Your plan is on until ' + until + '.'
            : 'The daily care dates, the push message and the safety tools stay free. Plus adds the rest.'}
        </Note>
        <div className="plus-perks">
          {PERKS.map((perk) => (
            <div className="plus-perk" key={perk}>
              <span aria-hidden="true">✓</span>
              {perk}
            </div>
          ))}
        </div>

        {!plan.active && (
          <>
            {info?.ready && info.price ? (
              <Button type="button" disabled={busy} onClick={() => void pay()}>
                {busy ? 'Opening Ozow…' : 'Pay ' + rand(info.price) + ' a month'}
              </Button>
            ) : (
              <Note>The plan is not open for payment yet.</Note>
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
    </div>
  )
}
