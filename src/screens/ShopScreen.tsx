import { useEffect, useState, type FormEvent } from 'react'
import { Button, LinkButton } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input, Textarea } from '../components/ui/Field'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { Icon } from '../lib/icons'
import { sendSellerSignup } from '../lib/sellers'
import {
  SHOP_SELLERS,
  findSeller,
  sellerEmailLink,
  sellerWhatsApp,
  type ShopSeller,
} from '../lib/shopSellers'
import { usePet } from '../store/PetStore'

/** The seller named in the address bar, e.g. /app?tab=shop&seller=paws-and-claws. */
function sellerFromUrl(): string | null {
  try {
    const id = new URLSearchParams(window.location.search).get('seller') ?? ''
    return findSeller(id) ? id : null
  } catch {
    return null
  }
}

/**
 * The Shop opens soon. Pet owners see what is coming and can open each listed
 * seller's page: its products, area and a contact button. Sellers see an
 * example page and can sign up to get listed; signups go to the admin console.
 */
export function ShopScreen() {
  const { state } = usePet()
  const { notify } = useToast()
  const [sellerId, setSellerId] = useState<string | null>(() => sellerFromUrl())
  const [business, setBusiness] = useState('')
  const [name, setName] = useState(state.acct.owner)
  const [contact, setContact] = useState(state.acct.email || state.acct.phone)
  const [area, setArea] = useState(
    [state.acct.address.suburb, state.acct.address.city].filter(Boolean).join(', '),
  )
  const [sells, setSells] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<{ mailed: boolean } | null>(null)
  const [problem, setProblem] = useState('')

  // The phone's back button steps out of a seller page, because opening one
  // adds an address to the browser's history.
  useEffect(() => {
    const sync = () => setSellerId(sellerFromUrl())
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const seller = sellerId ? findSeller(sellerId) : undefined

  const openSeller = (id: string) => {
    if (!findSeller(id)) return
    setSellerId(id)
    window.scrollTo(0, 0)
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', 'shop')
      url.searchParams.set('seller', id)
      window.history.pushState({ seller: id }, '', url.pathname + url.search)
    } catch {
      /* the page still opens without an address bar */
    }
  }

  const closeSeller = () => {
    // A page opened from the Shop steps back in history, so the phone's back
    // button and this button agree. A shared link has nothing to step back to.
    const opened = (window.history.state as { seller?: string } | null)?.seller
    if (opened) {
      window.history.back()
      return
    }
    setSellerId(null)
    try {
      const url = new URL(window.location.href)
      url.searchParams.delete('seller')
      window.history.replaceState(null, '', url.pathname + url.search)
    } catch {
      /* the Shop still opens */
    }
  }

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
    if (result.status === 'failed') {
      setProblem('Could not send your signup. Check your connection and try again.')
      return
    }
    setSent({ mailed: result.mailed })
    setBusiness('')
    setSells('')
    notify('Seller signup sent')
  }

  if (seller) {
    return (
      <>
        <SectionTitle>Shop</SectionTitle>
        <div className="shop-crumb">
          <Button type="button" variant="ghost" className="shop-back" onClick={closeSeller}>
            <Icon name="arrowLeft" size={14} />
            Back to Shop
          </Button>
        </div>

        <Card className="shop-page">
          <SellerPage seller={seller} />
          <div className="shop-page-contact">
            <div className="k with-ic">
              <Icon name="comment" size={12} />
              Contact
            </div>
            <div className="shop-page-actions">
              {seller.whatsapp ? (
                <LinkButton href={sellerWhatsApp(seller)}>
                  <Icon name="comment" size={15} />
                  WhatsApp {seller.business}
                </LinkButton>
              ) : null}
              {seller.email ? (
                <LinkButton
                  href={sellerEmailLink(seller)}
                  className={seller.whatsapp ? 'btn ghost' : 'btn'}
                >
                  <Icon name="comment" size={15} />
                  {seller.example ? 'Email PetLyfe about this shop' : 'Email ' + seller.business}
                </LinkButton>
              ) : null}
            </div>
            <p className="note shop-page-note">
              {seller.example
                ? 'This is an example shop page. Real sellers get their own page, with a WhatsApp button, when the Shop opens.'
                : 'Message ' + seller.business + ' about stock, prices and delivery.'}
            </p>
          </div>
        </Card>
      </>
    )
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
          Pet food, toys, treats and everyday care from sellers across South Africa.
        </p>
      </Card>

      {SHOP_SELLERS.map((item) => (
        <Card className="shop-mock-card" key={item.id}>
          <div className="row">
            <div className="k with-ic">
              <Icon name="store" size={12} />
              {item.example ? 'Example shop page' : 'Shop page'}
            </div>
            <Tag>{item.example ? 'Example' : 'Listed'}</Tag>
          </div>
          <h3 className="shop-soon-title">
            {item.example ? 'How your shop page will look.' : item.business}
          </h3>

          <SellerPage seller={item} onOpen={openSeller} />

          <p className="note shop-mock-note">
            {item.example
              ? 'Tap a product to open the example shop page. Real sellers add their own logo, photos and products when the Shop opens.'
              : 'Tap a product to open the shop page.'}
          </p>
          <div className="shop-mock-open">
            <Button type="button" onClick={() => openSeller(item.id)}>
              Open the shop page
              <Icon name="arrowRight" size={14} />
            </Button>
          </div>
        </Card>
      ))}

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
          Are you a pet seller? Sign up to get listed when the Shop opens. We will contact you
          about the next steps.
        </p>

        {sent ? (
          <div className="shop-sent" role="status">
            <b>Thank you — you are on the seller list.</b>
            <p className="note">
              {sent.mailed ? 'We sent a confirmation to your email. ' : ''}
              PetLyfe will contact you when seller places open.
            </p>
            <Button variant="ghost" type="button" onClick={() => setSent(null)}>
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

/**
 * The seller page picture: cover, logo, name, area, bio and products. On the
 * Shop tab the product tiles open the page; on the page itself they are plain
 * cards.
 */
function SellerPage({
  seller,
  onOpen,
}: {
  seller: ShopSeller
  onOpen?: (id: string) => void
}) {
  const coverAlt = seller.example
    ? 'Example feature image: shelves of pet food, toys and beds in a pet shop'
    : seller.business + ' feature image'
  return (
    <div
      className="shop-mock"
      role="group"
      aria-label={seller.example ? 'Example seller shop page' : seller.business + ' shop page'}
    >
      <div className="shop-mock-cover">
        <img src={seller.cover} alt={coverAlt} loading="lazy" />
        <span className="shop-mock-flag">{seller.example ? 'Example shop' : seller.trade}</span>
      </div>
      <div className="shop-mock-body">
        <div className="shop-mock-id">
          <img className="shop-mock-logo" src={seller.logo} alt={seller.business + ' logo'} />
          <div className="shop-mock-name">
            <b>{seller.business}</b>
            <span>
              {seller.trade} · {seller.area}
            </span>
          </div>
        </div>
        <p className="shop-mock-bio">{seller.bio}</p>
        <div className="shop-mock-grid">
          {seller.products.map((product) =>
            onOpen ? (
              <button
                key={product.name}
                type="button"
                className="shop-mock-item"
                onClick={() => onOpen(seller.id)}
                aria-label={'Open the ' + seller.business + ' shop page'}
              >
                <span className="shop-mock-thumb">
                  <img src={product.img} alt="" loading="lazy" />
                </span>
                <b>{product.name}</b>
              </button>
            ) : (
              <div className="shop-mock-item" key={product.name}>
                <div className="shop-mock-thumb">
                  <img src={product.img} alt="" loading="lazy" />
                </div>
                <b>{product.name}</b>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  )
}
