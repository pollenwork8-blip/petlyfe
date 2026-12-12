import { supabase } from './supabase'

/** One payment the signed-in account started through Ozow. */
export type Payment = {
  reference: string
  amount: number
  /** What was bought, e.g. the collar colour. */
  detail: string
  status: string
  test: boolean
  created: string
}

type Row = {
  reference: string
  amount: number | string
  detail: string
  status: string
  is_test: boolean
  created_at: string
}

const LABELS: Record<string, string> = {
  New: 'Started',
  Pending: 'Pending',
  Complete: 'Paid',
  Error: 'Failed',
  Cancelled: 'Cancelled',
  Abandoned: 'Not paid',
}

/** The words a customer reads, not Ozow's status names. */
export const paymentStatus = (status: string): string => LABELS[status] ?? status

/** Rand, with two decimals and a comma before the cents, as in R49,99. */
export const rand = (amount: number): string =>
  'R' + (Number.isFinite(amount) ? amount : 0).toFixed(2).replace('.', ',')

/**
 * This account's payments, newest first. The table has a policy that shows a
 * signed-in person only their own rows, so the browser never sees anyone
 * else's. Null means the read failed; an empty list means there are none.
 */
export async function loadPayments(): Promise<Payment[] | null> {
  try {
    const { data: session } = await supabase.auth.getSession()
    if (!session.session) return []
    const { data, error } = await supabase
      .from('ozow_payments')
      .select('reference,amount,detail,status,is_test,created_at')
      .order('created_at', { ascending: false })
      .limit(25)
    if (error || !data) return null
    return (data as Row[]).map((row) => ({
      reference: row.reference,
      amount: Number(row.amount) || 0,
      detail: row.detail || '',
      status: row.status,
      test: Boolean(row.is_test),
      created: row.created_at,
    }))
  } catch {
    return null
  }
}
