import { useEffect, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { Note, Tag } from '../../components/ui/Tag'
import { loadPayments, paymentStatus, rand, type Payment } from '../../lib/billing'
import { placedOn } from '../../lib/shop'
import { usePet } from '../../store/PetStore'

/** What this account has paid PetLyfe, read from the payment table. */
export function BillingCard() {
  const { session } = usePet()
  const [payments, setPayments] = useState<Payment[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let live = true
    setState('loading')
    void loadPayments().then((rows) => {
      if (!live) return
      if (rows === null) {
        setState('error')
        return
      }
      setPayments(rows)
      setState('ready')
    })
    return () => {
      live = false
    }
  }, [session])

  return (
    <Card style={{ paddingTop: 4 }}>
      {state === 'loading' && <Note>Loading your purchases…</Note>}
      {state === 'error' && (
        <Note>Could not load your purchases. Check your connection and try again.</Note>
      )}
      {state === 'ready' && payments.length === 0 && (
        <Note>No purchases yet. Anything you buy from PetLyfe will show here.</Note>
      )}
      {state === 'ready' && payments.length > 0 && (
        <div className="bill-list">
          {payments.map((payment) => (
            <div className="bill-row" key={payment.reference}>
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
          ))}
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        <Note>Payments go through Ozow. PetLyfe never sees or stores your bank details.</Note>
      </div>
    </Card>
  )
}
