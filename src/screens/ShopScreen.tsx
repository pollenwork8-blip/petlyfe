import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input, Textarea } from '../components/ui/Field'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { Icon, type IconName } from '../lib/icons'
import { sendSellerSignup } from '../lib/sellers'
import { usePet } from '../store/PetStore'

const SHOP_PREVIEW: { icon: IconName; label: string; text: string }[] = [
  {
    icon: 'shop',
    label: 'Food and treats',
    text: 'Everyday food, treats and chews for dogs and cats.',
  },
  {
    icon: 'paw',
    label: 'Toys and accessories',
    text: 'Collars, leads, beds, bowls and more.',
  },
  {
    icon: 'shield',
    label: 'Care and grooming',
    text: 'Grooming, health and home care from local sellers.',
  },
]

/**
 * The Shop opens soon. Pet owners see what is coming; sellers can sign up now
 * to get listed. Signups go to the enquiry list the admin console already reads.
 */
export function ShopScreen() {
  const { state } = usePet()
  const { notify } = useToast()
  const [business, setBusiness] = useState('')
  const [name, setName] = useState(state.acct.owner)
  const [contact, setContact] = useState(state.acct.email || state.acct.phone)
  const [area, setArea] = useState(
    [state.acct.address.suburb, state.acct.address.city].filter(Boolean).join(', '),
  )
  const [sells, setSells] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (sending) return
    if (!business.trim()) {
      notify('Add your shop or business name')
      return
    }
    if (!name.trim()) {
      notify('Add your name')
      return
    }
    if (!contact.trim()) {
      notify('Add your email or phone number')
      return
    }
    if (!sells.trim()) {
      notify('Tell us what you sell')
      return
    }
    setSending(true)
    setProblem('')
    const result = await sendSellerSignup({ business, name, contact, area, sells })
    setSending(false)
    if (result === 'failed') {
      setProblem('Could not send your signup. Check your connection and try again.')
      return
    }
    setSent(true)
    setBusiness('')
    setSells('')
    notify('Seller signup sent')
  }

  return (
    <>
      <SectionTitle>Shop</SectionTitle>

      <Card className="shop-soon">
        <div className="row">
          <div className="k with-ic">
            <Icon name="shop" size={12} />
            PetLyfe Shop
          </div>
          <Tag>Opening soon</Tag>
        </div>
        <h3 className="shop-soon-title">The PetLyfe Shop opens soon.</h3>
        <p className="note shop-soon-lede">
          Pet food, toys, treats and everyday care from sellers across South Africa — right here
          in PetLyfe.
        </p>
        <div className="shop-soon-list">
          {SHOP_PREVIEW.map((item) => (
            <div className="shop-soon-row" key={item.label}>
              <span className="shop-soon-ic" aria-hidden="true">
                <Icon name={item.icon} size={14} />
              </span>
              <span className="shop-soon-copy">
                <b>{item.label}</b>
                <span>{item.text}</span>
              </span>
            </div>
          ))}
        </div>
        <Note>Shopping is not open yet. Check back soon.</Note>
      </Card>

      <Card className="shop-seller">
        <div className="row">
          <div className="k with-ic">
            <Icon name="store" size={12} />
            For sellers
          </div>
          <Tag>Sign up</Tag>
        </div>
        <h3 className="shop-soon-title">Sell in the PetLyfe Shop</h3>
        <p className="note shop-soon-lede">
          Are you a pet seller? Sign up to get listed when the Shop opens. PetLyfe will contact
          you with the next steps.
        </p>

        {sent ? (
          <div className="shop-sent" role="status">
            <b>Thank you — you are on the seller list.</b>
            <p className="note">PetLyfe will contact you when seller places open.</p>
            <Button variant="ghost" type="button" onClick={() => setSent(false)}>
              Send another signup
            </Button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <Field label="Shop or business name">
              <Input
                value={business}
                onChange={(event) => setBusiness(event.target.value)}
                placeholder="e.g. Paws & Claws Pet Shop"
                autoComplete="organization"
              />
            </Field>
            <Field label="Your name">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
              />
            </Field>
            <Field label="Email or phone">
              <Input
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                placeholder="you@example.com or 082 123 4567"
              />
            </Field>
            <Field label="Town or city (optional)">
              <Input
                value={area}
                onChange={(event) => setArea(event.target.value)}
                placeholder="e.g. Johannesburg"
              />
            </Field>
            <Field label="What do you sell?">
              <Textarea
                value={sells}
                onChange={(event) => setSells(event.target.value)}
                rows={3}
                placeholder="Pet food, toys, beds, grooming products…"
              />
            </Field>
            {problem && <p className="auth-error">{problem}</p>}
            <div className="cart-actions">
              <Button type="submit" disabled={sending}>
                {sending ? 'Sending…' : 'Sign up to get listed'}
              </Button>
            </div>
            <Note>PetLyfe will only use these details to contact you about selling in the Shop.</Note>
          </form>
        )}
      </Card>
    </>
  )
}
