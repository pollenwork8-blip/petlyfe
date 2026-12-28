import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { rand } from '../../lib/billing'
import { plusInfo, refreshPlan, startCareTrial, startPlan, usePlan, type PlusInfo } from '../../lib/plus'

/** What PetLyfe Care adds. Kept in one list so the card and the text agree. */
const PERKS = [
  'Your records saved in the cloud, ready for a new phone',
  'The same account on more than one phone',
  'Photos and documents saved in the cloud',
  'Reminders by email, 7 days before a date is due',
  'Friends posts, groups, comments and likes',
  'Sitter links and notifications on your phone',
]

/** PetLyfe Care: every cloud feature for this account, and the way to start it. */
export function CareCard() {
  const plan = usePlan()
  const { notify } = useToast()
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

  const startTrial = async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    const result = await startCareTrial()
    setBusy(false)
    if (result === 'started') {
      notify('Your first 3 months are free')
      return
    }
    setNote(
      result === 'used'
        ? 'The free first 3 months have already been used on this account.'
        : 'Could not start the free months. Check your connection and try again.',
    )
  }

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
  const trial = plan.source === 'trial'

  return (
    <Card>
      <div className="row">
        <b>PetLyfe Care</b>
        <Tag>{plan.active ? (trial ? 'Free trial' : 'On') : 'Not on'}</Tag>
      </div>
      <Note>
        {plan.active
          ? trial
            ? 'Your free 3 months are on until ' + until + '. Every cloud feature is included.'
            : 'Care is on until ' + until + '. Every cloud feature is included.'
          : 'PetLyfe Care keeps all your cloud features in one plan: cloud records and files, email reminders, Friends, sitter links and notifications. Everything that stays on this phone is free.'}
      </Note>

      {!plan.active && !plan.trialAvailable && info?.price ? (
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
          {plan.trialAvailable ? (
            <>
              <Button type="button" disabled={busy} onClick={() => void startTrial()}>
                {busy ? 'Starting…' : 'Start 3 free months'}
              </Button>
              <Note>
                {info?.price
                  ? 'Your first 3 months are free, then ' + rand(info.price) + ' a month.'
                  : 'Your first 3 months are free.'}
              </Note>
            </>
          ) : info?.ready && info.price ? (
            <Button type="button" disabled={busy} onClick={() => void pay()}>
              {busy ? 'Opening Ozow…' : 'Pay with Ozow'}
            </Button>
          ) : (
            <Note>PetLyfe Care is not open for payment yet.</Note>
          )}
          {returning && !plan.trialAvailable && (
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
