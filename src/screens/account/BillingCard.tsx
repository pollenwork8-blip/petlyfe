import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Note, Tag } from '../../components/ui/Tag'
import { loadPayments, paymentStatus, rand, type Payment } from '../../lib/billing'
import { refreshPlan, usePlan } from '../../lib/plus'
import { placedOn } from '../../lib/shop'
import { usePet } from '../../store/PetStore'

type BillingCardProps = {
  /** Short form for the pet profile: plan, latest payment and a link to Account. */
  compact?: boolean
  onManage?: () => void
}

function PaymentRow({ payment }: { payment: Payment }) {
  return (
    <div className="bill-row">
      <div className="bill-what">
        <b>{payment.detail || 'PetLyfe purchase'}</b>
        <Note>
          {placedOn(payment.created)}
          {payment.test ? ' · Test payment' : ''} · {payment.reference}
        </Note>
      </div>
      <div className="bill-money">
        <b>{rand(payment.amount)}</b>
        <Tag warn={payment.status === 'Error'}>{paymentStatus(payment.status)}</Tag>
      </div>
    </div>
  )
}

/** What this account pays PetLyfe: the Care plan and its payment history. */
export function BillingCard({ compact = false, onManage }: BillingCardProps) {
  const { session } = usePet()
  const plan = usePlan()
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [checking, setChecking] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    setFailed(false)
    void loadPayments().then((rows) => {
      if (!live) return
      setChecking(false)
      if (rows === null) {
        setFailed(true)
        return
      }
      setPayments(rows)
    })
    return () => {
      live = false
    }
  }, [session, tick])

  const check = async () => {
    if (checking) return
    setChecking(true)
    await refreshPlan()
    setTick((n) => n + 1)
  }

  const until = plan.until
    ? new Date(plan.until).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : ''
  const trial = plan.active && plan.source === 'trial'
  const planText = !plan.ready
    ? 'Checking your plan…'
    : plan.active
      ? (trial ? 'Free trial until ' : 'On until ') + until
      : 'Not on'
  const pending = (payments ?? []).filter(
    (payment) => payment.status === 'New' || payment.status === 'Pending',
  ).length
  const shown = compact ? (payments ?? []).slice(0, 1) : (payments ?? [])

  return (
    <Card className={compact ? 'billing-card compact' : 'billing-card'}>
      <div className="bill-plan">
        <div>
          <div className="k">PetLyfe Care</div>
          <b>{planText}</b>
        </div>
        <Tag>{plan.active ? (trial ? 'Free trial' : 'Active') : 'Inactive'}</Tag>
      </div>

      {failed && (
        <div className="note" style={{ marginTop: 8 }}>
          Could not load your purchases. Check your connection and try again.
        </div>
      )}
      {!failed && payments === null && (
        <div className="note" style={{ marginTop: 8 }}>
          Loading your purchases…
        </div>
      )}
      {!failed && payments !== null && shown.length === 0 && (
        <div className="note" style={{ marginTop: 8 }}>
          {compact
            ? 'No purchases yet. Anything you buy from PetLyfe will show in Billing.'
            : 'No purchases yet. Anything you buy from PetLyfe will show here.'}
        </div>
      )}
      {!failed && payments !== null && shown.length > 0 && (
        <div className="bill-list">
          {shown.map((payment) => (
            <PaymentRow key={payment.reference} payment={payment} />
          ))}
        </div>
      )}
      {!failed && pending > 0 && (
        <div className="bill-pending">
          Ozow is still confirming {pending === 1 ? 'a payment' : pending + ' payments'}. Check again
          in a moment.
        </div>
      )}

      {compact ? (
        <div className="bill-actions">
          <Note>Payments go through Ozow.</Note>
          {onManage && (
            <Button type="button" variant="ghost" onClick={onManage}>
              Manage billing
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="bill-actions">
            <Button type="button" variant="ghost" onClick={() => void check()} disabled={checking}>
              {checking ? 'Checking…' : 'Check payments'}
            </Button>
          </div>
          <div style={{ marginTop: 8 }}>
            <Note>Payments go through Ozow. PetLyfe never sees or stores your bank details.</Note>
          </div>
        </>
      )}
    </Card>
  )
}
