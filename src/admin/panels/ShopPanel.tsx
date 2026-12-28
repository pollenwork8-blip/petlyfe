import { useEffect, useRef, useState, type FormEvent } from 'react'
import { rand } from '../../lib/billing'
import {
  loadShopAdmin,
  removeShopProduct,
  saveShopProduct,
  updateShopOrder,
  uploadShopPhoto,
  type AdminOrder,
  type AdminProduct,
} from '../adminApi'

const EMPTY_FORM = {
  id: '',
  name: '',
  price: '',
  category: '',
  description: '',
  photo: '',
  stock: '',
  sort: '0',
  active: true,
}

type Draft = typeof EMPTY_FORM

/** Read a chosen photo and shrink it to under 1000px as a JPEG for upload. */
async function photoDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image failed'))
    image.src = raw
  })
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return raw
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)
  return canvas.toDataURL('image/jpeg', 0.84)
}

const addressLine = (value: Record<string, string> | null | undefined): string => {
  if (!value || typeof value !== 'object') return ''
  return [value.street, value.suburb, value.city, value.province, value.postal]
    .filter(Boolean)
    .join(', ')
}

const when = (iso: string): string => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

const PAY_WORD: Record<AdminOrder['status'], string> = {
  pending: 'Waiting for payment',
  paid: 'Paid',
  cancelled: 'Cancelled',
}

/**
 * The shop tab in the admin console: add and edit products, upload their
 * photos, and move paid orders along. The Shop tab in the app stays hidden
 * until SHOP_ENABLED in src/lib/shop.ts is turned on.
 */
export function ShopPanel({ adminKey }: { adminKey: string }) {
  const [products, setProducts] = useState<AdminProduct[] | null>(null)
  const [orders, setOrders] = useState<AdminOrder[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState<Draft>(EMPTY_FORM)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [confirmRemove, setConfirmRemove] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    setLoading(true)
    const data = await loadShopAdmin(adminKey)
    setLoading(false)
    if (!data) {
      setError('Could not read the shop. Check the key and the connection.')
      return
    }
    setError('')
    setProducts(data.products)
    setOrders(data.orders)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey])

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview)
    setPhotoFile(null)
    setPhotoPreview('')
    if (fileRef.current) fileRef.current.value = ''
  }

  const resetForm = () => {
    clearPhoto()
    setForm(EMPTY_FORM)
  }

  const edit = (product: AdminProduct) => {
    clearPhoto()
    setForm({
      id: product.id,
      name: product.name,
      price: String(product.price),
      category: product.category || '',
      description: product.description || '',
      photo: product.photo || '',
      stock: product.stock === null || product.stock === undefined ? '' : String(product.stock),
      sort: String(product.sort ?? 0),
      active: product.active !== false,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const pickPhoto = (file: File | null) => {
    clearPhoto()
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    if (!form.name.trim()) {
      setError('Add a product name.')
      return
    }
    const price = Number(form.price)
    if (!Number.isFinite(price) || price <= 0) {
      setError('Add a price above zero, for example 149.99.')
      return
    }
    const stockText = form.stock.trim()
    const stock = stockText === '' ? null : Number(stockText)
    if (stock !== null && (!Number.isFinite(stock) || stock < 0)) {
      setError('Stock must be zero or more. Leave it blank for no limit.')
      return
    }
    setSaving(true)
    setError('')
    let photo = form.photo
    if (photoFile) {
      const data = await photoDataUrl(photoFile).catch(() => '')
      if (!data) {
        setSaving(false)
        setError('Could not read that photo. Try another one.')
        return
      }
      const uploaded = await uploadShopPhoto(adminKey, data)
      if (!uploaded?.url) {
        setSaving(false)
        setError('Could not upload the photo. Check the size (under 3 MB) and try again.')
        return
      }
      photo = uploaded.url
    }
    const saved = await saveShopProduct(adminKey, {
      id: form.id || undefined,
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      photo,
      price,
      stock,
      sort: Number(form.sort) || 0,
      active: form.active,
    })
    setSaving(false)
    if (!saved?.ok) {
      setError('The product did not save. Check the fields and try again.')
      return
    }
    resetForm()
    void load()
  }

  const remove = async (id: string) => {
    if (confirmRemove !== id) {
      setConfirmRemove(id)
      return
    }
    setBusyId(id)
    const result = await removeShopProduct(adminKey, id)
    setBusyId('')
    setConfirmRemove('')
    if (!result?.ok) {
      setError('The product did not come off the list.')
      return
    }
    setError('')
    setProducts((rows) => rows?.filter((row) => row.id !== id) ?? rows)
    if (form.id === id) resetForm()
  }

  const changeOrder = async (id: string, change: { fulfilment?: string; cancel?: boolean }) => {
    setBusyId(id)
    const result = await updateShopOrder(adminKey, id, change)
    setBusyId('')
    if (!result?.ok) {
      setError('The order did not change. Refresh and try again.')
      return
    }
    setError('')
    void load()
  }

  const preview = photoPreview || form.photo

  return (
    <>
      <div className="panel-head">
        <h2>
          Shop <span className="count">{products?.length ?? '—'}</span>
        </h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <p className="note">
        Add and edit products here, with their photos and prices. They show in the app’s Shop tab
        when the shop opens. The Shop tab is hidden for now.
      </p>

      {error && (
        <p className="declined-reason">
          <b>Shop</b>
          {error}
        </p>
      )}

      <form className="shop-admin-form" onSubmit={submit}>
        <h3>{form.id ? 'Edit product' : 'Add a product'}</h3>
        <div className="shop-admin-grid">
          <label>
            Product name
            <input
              value={form.name}
              maxLength={80}
              placeholder="e.g. Calm collar"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label>
            Price (R)
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="149.99"
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
            />
          </label>
          <label>
            Category
            <input
              value={form.category}
              maxLength={40}
              placeholder="e.g. Toys"
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            />
          </label>
          <label>
            Stock
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="Blank = no limit"
              value={form.stock}
              onChange={(event) => setForm({ ...form, stock: event.target.value })}
            />
          </label>
          <label>
            Sort order
            <input
              type="number"
              step="1"
              value={form.sort}
              onChange={(event) => setForm({ ...form, sort: event.target.value })}
            />
          </label>
          <label>
            Photo (JPEG, PNG or WebP)
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => pickPhoto(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <label className="shop-admin-desc">
          Description
          <textarea
            rows={3}
            maxLength={1000}
            placeholder="What it is, what size, and anything a buyer should know."
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
          />
        </label>
        <div className="shop-admin-row">
          <label className="shop-admin-check">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) => setForm({ ...form, active: event.target.checked })}
            />
            Shown in the shop
          </label>
          {preview && (
            <span className="shop-admin-preview">
              <img src={preview} alt="" />
              {form.photo && !photoFile && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setForm({ ...form, photo: '' })}
                >
                  Remove photo
                </button>
              )}
            </span>
          )}
        </div>
        <div className="shop-admin-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : form.id ? 'Save changes' : 'Add product'}
          </button>
          {form.id && (
            <button type="button" className="ghost" onClick={resetForm} disabled={saving}>
              Cancel
            </button>
          )}
        </div>
      </form>

      {products === null ? (
        <p className="empty">{loading ? 'Reading the shop…' : 'No answer from the database.'}</p>
      ) : products.length === 0 ? (
        <p className="empty">No products yet. Add the first one above.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Shown</th>
                <th>Sort</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="shop-admin-product">
                      {product.photo ? (
                        <img src={product.photo} alt="" />
                      ) : (
                        <i className="shop-admin-noimg">No photo</i>
                      )}
                      <div>
                        <b>{product.name}</b>
                        <span>
                          {[product.category, product.description].filter(Boolean).join(' · ') ||
                            'No description'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>{rand(Number(product.price) || 0)}</td>
                  <td>
                    {product.stock === null || product.stock === undefined
                      ? 'No limit'
                      : product.stock === 0
                        ? 'Sold out'
                        : product.stock}
                  </td>
                  <td>{product.active ? 'Yes' : 'Hidden'}</td>
                  <td>{product.sort ?? 0}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" onClick={() => edit(product)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="decline"
                        disabled={busyId === product.id}
                        onClick={() => void remove(product.id)}
                      >
                        {confirmRemove === product.id ? 'Tap again' : 'Remove'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="panel-head shop-admin-orders-head">
        <h2>
          Orders <span className="count">{orders?.length ?? '—'}</span>
        </h2>
      </div>

      {orders === null ? (
        <p className="empty">{loading ? 'Reading orders…' : 'No answer from the database.'}</p>
      ) : orders.length === 0 ? (
        <p className="empty">No orders yet.</p>
      ) : (
        <div className="shop-admin-orders">
          {orders.map((order) => (
            <article className="shop-admin-order" key={order.id}>
              <div className="shop-admin-order-head">
                <div>
                  <b>{order.order_no}</b>
                  <span>{when(order.created_at)}</span>
                </div>
                <span className={'shop-admin-tag ' + order.status}>{PAY_WORD[order.status]}</span>
              </div>
              <ul className="shop-admin-items">
                {(order.items ?? []).map((item, index) => (
                  <li key={item.id + ':' + index}>
                    {item.qty} × {item.name} — {rand(Number(item.price) * item.qty)}
                  </li>
                ))}
              </ul>
              <div className="shop-admin-buyer">
                <b>Total {rand(Number(order.total))}</b>
                <span>{[order.name, order.phone, order.email].filter(Boolean).join(' · ')}</span>
                {addressLine(order.address) && <span>{addressLine(order.address)}</span>}
                {order.note && <span>Note: {order.note}</span>}
              </div>
              <div className="shop-admin-order-actions">
                {order.status === 'paid' && (
                  <label>
                    Order progress
                    <select
                      value={order.fulfilment}
                      disabled={busyId === order.id}
                      onChange={(event) =>
                        void changeOrder(order.id, { fulfilment: event.target.value })
                      }
                    >
                      <option value="new">New</option>
                      <option value="packed">Packed</option>
                      <option value="sent">Sent</option>
                      <option value="done">Done</option>
                    </select>
                  </label>
                )}
                {order.status === 'pending' && (
                  <button
                    type="button"
                    className="decline"
                    disabled={busyId === order.id}
                    onClick={() => void changeOrder(order.id, { cancel: true })}
                  >
                    Cancel order
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
