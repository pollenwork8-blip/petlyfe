import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { formatAddress } from '../../lib/address'
import { colourHex, orderStatus, placedOn } from '../../lib/shop'
import { activationFor, holdsTracker } from '../../lib/tracker'
import { usePet } from '../../store/PetStore'
import type { Order } from '../../types'

/**
 * Reservations made before pricing was withdrawn, newest first. Nothing new is
 * added here — the shop joins the waitlist instead — but an existing reservation
 * can still be cancelled, and its tracker activated once it arrives.
 */
export function ShopOrders({ onShop }: { onShop: () => void }) {
  const { state, update } = usePet()
  const { notify } = useToast()

  if (state.orders.length === 0) {
    return (
      <Card>
        <Empty
          icon="shop"
          title="No reservations"
          hint="Reservations made before pricing was set stay here. Nothing new can be reserved until the price is confirmed."
          action={
            <Button type="button" onClick={onShop}>
              Back to the tracker
            </Button>
          }
        />
      </Card>
    )
  }

  const cancel = (id: string) => {
    const order = state.orders.find((entry) => entry.id === id)
    if (!order) return
    // A tracker only exists for tracking while the order that supplied it stands.
    const switchesOff = state.tracker?.order === order.no
    update((draft) => {
      const saved = draft.orders.find((entry) => entry.id === id)
      if (saved) saved.status = 'cancelled'
      if (switchesOff) draft.tracker = null
    })
    notify(switchesOff ? 'Reservation cancelled — tracking switched off' : 'Reservation cancelled')
  }

  const activate = (order: Order) => {
    const activation = activationFor(order)
    if (!activation) return
    update((draft) => {
      draft.tracker = activation
    })
    notify('Tracker activated — live tracking is on')
  }

  return (
    <>
      {state.orders.map((order) => (
        <Card key={order.id}>
          <div className="row">
            <div>
              <div className="k">Reserved {placedOn(order.placed)}</div>
              <div className="v">{order.no}</div>
            </div>
            <Tag warn={order.status === 'cancelled'}>{orderStatus(order)}</Tag>
          </div>
          <div style={{ marginTop: 6 }}>
            {order.lines.map((line) => (
              <div className="order-line" key={line.product + ':' + line.colour}>
                <i style={{ background: colourHex(line.colour) }} aria-hidden="true" />
                <span>
                  {line.qty} × {line.name} · {line.colour}
                </span>
              </div>
            ))}
          </div>
          {formatAddress(order.address) ? (
            <div className="note">{formatAddress(order.address)}</div>
          ) : null}
          <div className="note">
            {[order.contact.name, order.contact.email, order.contact.phone]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {order.note && <Note>Note: {order.note}</Note>}
          {state.tracker?.order === order.no && (
            <Note>
              Tracker activated {placedOn(state.tracker.activated)} · live tracking is on in
              Activity.
            </Note>
          )}
          {order.status === 'reserved' && (
            <div className="cart-actions">
              {holdsTracker(order) && state.tracker?.order !== order.no && (
                <Button type="button" onClick={() => activate(order)}>
                  Activate tracker
                </Button>
              )}
              <Button variant="ghost" type="button" onClick={() => cancel(order.id)}>
                Cancel reservation
              </Button>
            </div>
          )}
        </Card>
      ))}
      <p className="demo">
        Reservations are kept on this device only. No payment has been taken.
      </p>
    </>
  )
}
