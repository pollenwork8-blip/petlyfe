import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AddressFields } from '../components/ui/AddressFields'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input, Textarea } from '../components/ui/Field'
import { Segmented } from '../components/ui/Segmented'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { formatAddress } from '../lib/address'
import { rand } from '../lib/billing'
import { Icon } from '../lib/icons'
import {
  loadMyShopOrders,
  loadShopProducts,
  placeShopOrder,
  placedOn,
  startShopPay,
  type ShopItem,
  type ShopOrder,
  type ShopPayResult,
} from '../lib/shop'
import { usePet } from '../store/PetStore'
import type { Address } from '../types'

type Page = 'store' | 'product' | 'cart' | 'checkout' | 'orders'
type ShopView = 'store' | 'cart' | 'orders'

const maxQty = (product: ShopItem): number =>
  product.stock === null ? 20 : Math.min(20, Math.max(0, product.stock))

/** One sentence for why Ozow did not open. `saved` says the order is kept. */
const payProblem = (pay: ShopPayResult, saved: boolean): string => {
  const tail = saved ? ' Your order is saved in Orders.' : ''
  if (pay.state === 'closed') return 'Online payment is not open yet.' + tail
  if (pay.state === 'signed-out') return 'Sign in again to pay.' + tail
  const detail = pay.state === 'failed' ? pay.detail : ''
  return (
    (detail
      ? 'Could not start the payment: ' + detail
      : 'Could not start the payment. Check your connection and try again.') + tail
  )
}

/**
 * The PetLyfe Shop: products the owner added in the admin console, a cart, a
 * checkout that pays through Ozow, and this account's orders. The Shop tab stays
 * hidden until SHOP_ENABLED in src/lib/shop.ts is turned on.
 */
export function ShopScreen() {
  const { state, session, update } = usePet()
  const { notify } = useToast()
  const [returned] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      return params.has('ozow') || params.has('order')
    } catch {
      return false
    }
  })
  const [page, setPage] = useState<Page>(() => (returned ? 'orders' : 'store'))
  const [products, setProducts] = useState<ShopItem[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [productId, setProductId] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  const [orders, setOrders] = useState<ShopOrder[] | null>(null)
  const [ordersError, setOrdersError] = useState(false)
  const [busy, setBusy] = useState('')
  const [payNote, setPayNote] = useState('')
  const [details, setDetails] = useState({
    name: state.acct.owner,
    email: state.acct.email || session || '',
    phone: state.acct.phone,
    note: '',
  })
  const [address, setAddress] = useState<Address>(state.acct.address)

  const loadProducts = useCallback(async () => {
    setLoadError(false)
    const list = await loadShopProducts()
    if (list === null) {
      setLoadError(true)
      return
    }
    setProducts(list)
  }, [])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  // A cart line whose product was removed or hidden leaves the cart.
  useEffect(() => {
    if (!products) return
    const known = new Set(products.map((item) => item.id))
    if (state.cart.some((line) => !known.has(line.productId))) {
      update((draft) => {
        draft.cart = draft.cart.filter((line) => known.has(line.productId))
      })
    }
  }, [products, state.cart, update])

  const loadOrders = useCallback(async () => {
    setOrdersError(false)
    const list = await loadMyShopOrders()
    if (list === null) {
      setOrdersError(true)
      return
    }
    setOrders(list)
  }, [])

  const hasPending = (orders ?? []).some((order) => order.status === 'pending')

  // Orders read on arrival, then check again every few seconds while one is
  // still waiting for Ozow, so a finished payment shows without a reload.
  useEffect(() => {
    if (page !== 'orders') return
    void loadOrders()
    if (!hasPending) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadOrders()
    }, 5000)
    return () => window.clearInterval(timer)
  }, [page, loadOrders, hasPending])

  const cartLines =
    products === null
      ? []
      : state.cart.flatMap((line) => {
          const product = products.find((item) => item.id === line.productId)
          return product ? [{ product, qty: line.qty }] : []
        })
  const cartCount = cartLines.reduce((total, line) => total + line.qty, 0)
  const cartTotal = cartLines.reduce((total, line) => total + line.product.price * line.qty, 0)
  const product = page === 'product' && productId ? products?.find((item) => item.id === productId) : undefined

  const go = (next: Page) => {
    setPage(next)
    window.scrollTo(0, 0)
  }
  const view: ShopView = page === 'product' ? 'store' : page === 'checkout' ? 'cart' : page
  const changeView = (next: ShopView) => {
    setPayNote('')
    go(next)
  }

  const addToCart = (item: ShopItem, count: number) => {
    const max = maxQty(item)
    if (max < 1) {
      notify('This product is sold out')
      return
    }
    update((draft) => {
      const line = draft.cart.find((entry) => entry.productId === item.id)
      if (line) line.qty = Math.min(max, line.qty + count)
      else draft.cart.push({ productId: item.id, qty: Math.min(max, count) })
    })
    notify(item.name + ' added to your cart')
    go('cart')
  }

  const setLineQty = (item: ShopItem, next: number) => {
    const max = maxQty(item)
    const value = Math.max(1, Math.min(Math.max(1, max), next))
    update((draft) => {
      const line = draft.cart.find((entry) => entry.productId === item.id)
      if (line) line.qty = value
    })
  }

  const removeLine = (id: string) => {
    update((draft) => {
      draft.cart = draft.cart.filter((line) => line.productId !== id)
    })
  }

  const payOrder = async (order: ShopOrder) => {
    if (busy) return
    setBusy(order.id)
    setPayNote('')
    const pay = await startShopPay(order.id)
    if (pay.state === 'started') {
      window.location.href = pay.url
      return
    }
    setBusy('')
    setPayNote(payProblem(pay, false))
    void loadOrders()
  }

  const checkoutSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (cartLines.length === 0) {
      notify('Your cart is empty')
      setPage('store')
      return
    }
    const name = details.name.trim()
    const email = details.email.trim()
    const phone = details.phone.trim()
    const clean: Address = {
      street: address.street.trim(),
      suburb: address.suburb.trim(),
      city: address.city.trim(),
      province: address.province.trim(),
      postal: address.postal.trim(),
    }
    if (!name) {
      notify('Add your name')
      return
    }
    if (!phone) {
      notify('Add a phone number for the delivery')
      return
    }
    if (!clean.street || !clean.suburb || !clean.city || !clean.province) {
      notify('Add your delivery address')
      return
    }

    setBusy('order')
    setPayNote('')
    const placed = await placeShopOrder({
      items: cartLines.map((line) => ({ id: line.product.id, qty: line.qty })),
      name,
      email,
      phone,
      address: clean,
      note: details.note.trim(),
    })
    if (!placed.ok) {
      setBusy('')
      if (placed.error === 'stock' && placed.name) {
        notify(placed.name + ' does not have enough stock')
      } else if (placed.error === 'unavailable') {
        notify('One of the products is no longer available. Check your cart.')
        void loadProducts()
      } else if (placed.error === 'details') {
        notify('Add your name and a phone number')
      } else {
        notify('Could not place your order. Check your connection and try again.')
      }
      return
    }

    // The order is saved. Empty the cart, then open Ozow for the order total.
    update((draft) => {
      draft.cart = []
    })
    setBusy('pay')
    const pay = await startShopPay(placed.id)
    if (pay.state === 'started') {
      window.location.href = pay.url
      return
    }
    setBusy('')
    setPayNote(payProblem(pay, true))
    go('orders')
  }

  const storeView = (
    <>
      {products === null && loadError ? (
        <Card>
          <Note>Could not load the shop. Check your connection and try again.</Note>
          <div style={{ marginTop: 10 }}>
            <Button type="button" onClick={() => void loadProducts()}>
              Try again
            </Button>
          </div>
        </Card>
      ) : products === null ? (
        <Card>
          <Note>Loading the shop…</Note>
        </Card>
      ) : products.length === 0 ? (
        <Card>
          <Empty
            icon="shop"
            title="The PetLyfe Shop opens soon"
            hint="Products will show here as soon as they are added."
          />
        </Card>
      ) : (
        <>
          <div className="shop-grid">
            {products.map((item) => {
              const soldOut = item.stock !== null && item.stock <= 0
              return (
                <button
                  type="button"
                  key={item.id}
                  className={soldOut ? 'shop-card sold-out' : 'shop-card'}
                  onClick={() => {
                    setProductId(item.id)
                    setQty(1)
                    go('product')
                  }}
                  aria-label={'Open ' + item.name}
                >
                  <span className="shop-card-photo">
                    {item.photo ? (
                      <img src={item.photo} alt="" loading="lazy" />
                    ) : (
                      <Icon name="paw" size={26} />
                    )}
                  </span>
                  <span className="shop-card-body">
                    {item.category && <em>{item.category}</em>}
                    <b>{item.name}</b>
                    <span className="shop-card-foot">
                      <strong>{rand(item.price)}</strong>
                      {soldOut && <i>Sold out</i>}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          <Note>Prices in rand. Payment goes through Ozow.</Note>
        </>
      )}
    </>
  )

  const emptyCart = (
    <Card>
      <Empty
        icon="shop"
        title="Your cart is empty"
        hint="Add something from the shop."
        action={
          <Button type="button" onClick={() => changeView('store')}>
            Back to Shop
          </Button>
        }
      />
    </Card>
  )

  return (
    <>
      <SectionTitle>Shop</SectionTitle>
      <Segmented<ShopView>
        options={[
          { value: 'store', label: 'Shop' },
          { value: 'cart', label: cartCount ? 'Cart (' + cartCount + ')' : 'Cart' },
          { value: 'orders', label: 'Orders' },
        ]}
        value={view}
        onChange={changeView}
      />

      {(view === 'store' && page === 'store') || (page === 'product' && !product) ? storeView : null}

      {page === 'product' && product && (
        <>
          <div className="shop-crumb">
            <Button type="button" variant="ghost" className="shop-back" onClick={() => go('store')}>
              <Icon name="arrowLeft" size={14} />
              Back to Shop
            </Button>
          </div>
          <Card className="shop-product">
            <div className="shop-product-photo">
              {product.photo ? <img src={product.photo} alt={product.name} /> : <Icon name="paw" size={40} />}
            </div>
            {product.category && <Tag>{product.category}</Tag>}
            <h3 className="shop-product-name">{product.name}</h3>
            <div className="shop-product-price">{rand(product.price)}</div>
            {product.description && <p className="note shop-product-desc">{product.description}</p>}
            {product.stock !== null && product.stock > 0 && product.stock <= 5 && (
              <Note>Only {product.stock} left.</Note>
            )}
            {product.stock !== null && product.stock <= 0 ? (
              <div className="cart-actions">
                <Button type="button" disabled>
                  Sold out
                </Button>
              </div>
            ) : (
              <>
                <div className="shop-qty shop-product-qty" role="group" aria-label="Amount">
                  <button
                    type="button"
                    onClick={() => setQty((value) => Math.max(1, value - 1))}
                    disabled={qty <= 1}
                    aria-label="One less"
                  >
                    −
                  </button>
                  <span>{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((value) => Math.min(maxQty(product), value + 1))}
                    disabled={qty >= maxQty(product)}
                    aria-label="One more"
                  >
                    +
                  </button>
                </div>
                <div className="cart-actions">
                  <Button type="button" onClick={() => addToCart(product, qty)}>
                    Add to cart
                  </Button>
                </div>
              </>
            )}
          </Card>
        </>
      )}

      {view === 'cart' && page === 'cart' && (
        cartLines.length === 0 ? (
          emptyCart
        ) : (
          <Card className="shop-cart">
            {cartLines.map(({ product: item, qty: count }) => (
              <div className="shop-line" key={item.id}>
                <span className="shop-line-photo">
                  {item.photo ? <img src={item.photo} alt="" /> : <Icon name="paw" size={18} />}
                </span>
                <div className="shop-line-info">
                  <b>{item.name}</b>
                  <span>{rand(item.price)} each</span>
                  <div className="shop-qty" role="group" aria-label={'Amount of ' + item.name}>
                    <button
                      type="button"
                      onClick={() => setLineQty(item, count - 1)}
                      disabled={count <= 1}
                      aria-label={'One less ' + item.name}
                    >
                      −
                    </button>
                    <span>{count}</span>
                    <button
                      type="button"
                      onClick={() => setLineQty(item, count + 1)}
                      disabled={count >= maxQty(item)}
                      aria-label={'One more ' + item.name}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="shop-line-end">
                  <b>{rand(item.price * count)}</b>
                  <button
                    type="button"
                    className="shop-line-remove"
                    onClick={() => removeLine(item.id)}
                    aria-label={'Remove ' + item.name}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </div>
            ))}
            <div className="shop-total">
              <span>Total</span>
              <b>{rand(cartTotal)}</b>
            </div>
            <div className="cart-actions">
              <Button type="button" onClick={() => go('checkout')}>
                Go to checkout
              </Button>
              <Button type="button" variant="ghost" onClick={() => changeView('store')}>
                Keep shopping
              </Button>
            </div>
            <Note>Payment goes through Ozow. PetLyfe never sees or stores your bank details.</Note>
          </Card>
        )
      )}

      {page === 'checkout' && (
        cartLines.length === 0 ? (
          emptyCart
        ) : (
          <Card>
            <form onSubmit={checkoutSubmit}>
              <div className="row">
                <b>Delivery details</b>
                <Button type="button" variant="ghost" onClick={() => go('cart')}>
                  Back to cart
                </Button>
              </div>
              <Field label="Your name">
                <Input
                  value={details.name}
                  onChange={(event) => setDetails({ ...details, name: event.target.value })}
                  autoComplete="name"
                  maxLength={80}
                />
              </Field>
              <Field label="Phone">
                <Input
                  value={details.phone}
                  onChange={(event) => setDetails({ ...details, phone: event.target.value })}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={40}
                />
              </Field>
              <Field label="Email (optional)">
                <Input
                  value={details.email}
                  onChange={(event) => setDetails({ ...details, email: event.target.value })}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={120}
                />
              </Field>
              <AddressFields value={address} onChange={setAddress} />
              <Field label="Note for PetLyfe (optional)">
                <Textarea
                  rows={2}
                  maxLength={400}
                  value={details.note}
                  onChange={(event) => setDetails({ ...details, note: event.target.value })}
                  placeholder="Delivery notes, gate code…"
                />
              </Field>
              <div className="shop-checkout-sum">
                {cartLines.map(({ product: item, qty: count }) => (
                  <div key={item.id}>
                    <span>
                      {count} × {item.name}
                    </span>
                    <span>{rand(item.price * count)}</span>
                  </div>
                ))}
                <div className="shop-total">
                  <span>Total</span>
                  <b>{rand(cartTotal)}</b>
                </div>
              </div>
              <div className="cart-actions">
                <Button type="submit" disabled={Boolean(busy)}>
                  {busy === 'order' ? 'Placing order…' : busy === 'pay' ? 'Opening Ozow…' : 'Pay with Ozow'}
                </Button>
              </div>
              <Note>
                You pay {rand(cartTotal)} through Ozow. PetLyfe never sees or stores your bank details.
              </Note>
            </form>
          </Card>
        )
      )}

      {page === 'orders' && (
        <>
          {returned && (
            <Note>If you finished paying, your order updates here in a moment.</Note>
          )}
          {payNote && (
            <p className="auth-error" role="alert">
              {payNote}
            </p>
          )}
          {orders === null && ordersError ? (
            <Card>
              <Note>Could not load your orders. Check your connection and try again.</Note>
              <div style={{ marginTop: 10 }}>
                <Button type="button" onClick={() => void loadOrders()}>
                  Try again
                </Button>
              </div>
            </Card>
          ) : orders === null ? (
            <Card>
              <Note>Loading your orders…</Note>
            </Card>
          ) : orders.length === 0 ? (
            <Card>
              <Empty
                icon="shop"
                title="No orders yet"
                hint="When you pay for an order, it shows here."
                action={
                  <Button type="button" onClick={() => changeView('store')}>
                    Back to Shop
                  </Button>
                }
              />
            </Card>
          ) : (
            orders.map((order) => (
              <Card className="shop-order" key={order.id}>
                <div className="row">
                  <div>
                    <div className="k">Order {order.order_no}</div>
                    <div className="v">{placedOn(order.created_at)}</div>
                  </div>
                  <Tag warn={order.status !== 'paid'}>
                    {order.status === 'paid'
                      ? 'Paid'
                      : order.status === 'cancelled'
                        ? 'Cancelled'
                        : 'Waiting for payment'}
                  </Tag>
                </div>
                <div className="shop-order-lines">
                  {order.items.map((item, index) => (
                    <div key={item.id + ':' + index}>
                      <span>
                        {item.qty} × {item.name}
                      </span>
                      <span>{rand(item.price * item.qty)}</span>
                    </div>
                  ))}
                  <div className="shop-total">
                    <span>Total</span>
                    <b>{rand(order.total)}</b>
                  </div>
                </div>
                {formatAddress(order.address) && (
                  <div className="note">{formatAddress(order.address)}</div>
                )}
                {order.status === 'paid' && (
                  <Note>
                    {order.fulfilment === 'done'
                      ? 'Delivered.'
                      : order.fulfilment === 'sent'
                        ? 'On its way.'
                        : order.fulfilment === 'packed'
                          ? 'Packed and ready to send.'
                          : 'Paid. PetLyfe is getting your order ready.'}
                  </Note>
                )}
                {order.status === 'pending' && (
                  <>
                    <Note>Your order is saved. Pay now to finish it, or come back later.</Note>
                    <div className="cart-actions">
                      <Button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void payOrder(order)}
                      >
                        {busy === order.id ? 'Opening Ozow…' : 'Pay now'}
                      </Button>
                    </div>
                  </>
                )}
                {order.status === 'cancelled' && (
                  <Note>This order was cancelled. You were not charged for it here.</Note>
                )}
              </Card>
            ))
          )}
        </>
      )}
    </>
  )
}
