/** One seller who wants a place in the PetLyfe Shop when it opens. */
export type SellerSignup = {
  business: string
  name: string
  contact: string
  area: string
  sells: string
}

/**
 * Sends a seller signup to /api/seller-signup. The server route saves it to
 * the PetLyfe enquiry list, so the page holds no database URL, key or insert.
 */
export async function sendSellerSignup(draft: SellerSignup): Promise<'sent' | 'failed'> {
  try {
    const response = await fetch('/api/seller-signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    })
    return response.ok ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
