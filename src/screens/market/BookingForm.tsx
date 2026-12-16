import { useState, type FormEvent } from 'react'
import { PlaceField } from '../../components/ui/AddressFields'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, Select } from '../../components/ui/Field'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { today } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { bookingWhatsApp } from '../../lib/market'
import { usePet } from '../../store/PetStore'

/**
 * Asks for the pet, the suburb, the day and the service before the WhatsApp
 * chat opens, so the groomer has the booking in the first message.
 */
export function BookingForm({
  business,
  phone,
  service,
  onClose,
}: {
  business: string
  phone: string
  /** The service named on the listing, shown as the first answer. */
  service?: string
  onClose: () => void
}) {
  const { state } = usePet()
  const { notify } = useToast()
  const [pet, setPet] = useState(state.pet.name)
  const [suburb, setSuburb] = useState(state.acct.address.suburb)
  const [day, setDay] = useState('')
  const offered = (service ?? '').split(',').map((item) => item.trim()).filter(Boolean)
  const [groom, setGroom] = useState(offered[0] ?? service ?? '')

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!pet.trim()) {
      notify('Add the pet’s name')
      return
    }
    if (!day) {
      notify('Choose a day')
      return
    }
    const href = bookingWhatsApp(business, phone, { pet, suburb, day, service: groom })
    window.open(href, '_blank', 'noopener,noreferrer')
    onClose()
  }

  return (
    <Card className="market-suggest">
      <div className="row">
        <div className="k with-ic">
          <Icon name="comment" size={12} />
          Book with {business}
        </div>
        <button
          type="button"
          className="market-close"
          aria-label="Close the booking form"
          onClick={onClose}
        >
          ✕
        </button>
      </div>
      <Note>These details go in your first WhatsApp message. You can change them in the chat.</Note>
      <form onSubmit={send}>
        <Field label="Pet’s name">
          <Input
            name="pet"
            value={pet}
            onChange={(event) => setPet(event.target.value)}
            placeholder="e.g. Luna"
          />
        </Field>
        <PlaceField
          name="suburb"
          label="Suburb"
          value={suburb}
          onChange={setSuburb}
          placeholder="Where the groom happens"
        />
        <Field label="Day you want">
          <Input
            name="day"
            type="date"
            min={today()}
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </Field>
        <Field label="Service">
          {offered.length > 1 ? (
            <Select
              name="service"
              options={offered}
              value={groom}
              onChange={(event) => setGroom(event.target.value)}
            />
          ) : (
            <Input
              name="service"
              value={groom}
              onChange={(event) => setGroom(event.target.value)}
              placeholder="e.g. bath, trim and nails"
            />
          )}
        </Field>
        <div className="cart-actions">
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Open WhatsApp</Button>
        </div>
      </form>
    </Card>
  )
}
