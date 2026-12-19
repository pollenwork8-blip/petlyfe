/** One seller who wants a place in the PetLyfe Shop when it opens. */
export type SellerSignup = {
  business: string
  name: string
  contact: string
  area: string
  sells: string
}

/**
 * The answer from the signup route. "sent" means the row is on the enquiry
 * list; mailed says whether the seller's confirmation email went out.
 */
export type SellerSignupResult =
  | { status: 'sent'; mailed: boolean }
  | { status: 'failed' }

/**
 * Sends a seller signup to /api/seller-signup. The server route saves it to
 * the PetLyfe enquiry list and sends the confirmation emails, so the page
 * holds no database URL, key or insert.
 */
export async function sendSellerSignup(draft: SellerSignup): Promise<SellerSignupResult> {
  try {
    const response = await fetch('/api/seller-signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    })
    if (!response.ok) return { status: 'failed' }
    const body = (await response.json().catch(() => null)) as { mailed?: unknown } | null
    return { status: 'sent', mailed: body?.mailed === true }
  } catch {
    return { status: 'failed' }
  }
}
