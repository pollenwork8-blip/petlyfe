import { useState, type FormEvent } from 'react'
import { Button, LinkButton } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { Field, Input, Select } from '../../components/ui/Field'
import { FormActions, FormCard } from '../../components/ui/FormCard'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { formText } from '../../lib/file'
import { today, waNum, ymd } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { hasPetProfile, petName } from '../../lib/pet'
import { allRecords } from '../../lib/records'
import { usePet } from '../../store/PetStore'

const CONTACT_TYPES = ['Vet', 'Groomer', 'Sitter', 'Kennel']

export function CareDirectory() {
  const { state, update } = usePet()
  const [adding, setAdding] = useState(false)

  const openAdd = () => {
    setAdding(true)
    document.getElementById('add-contact')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const addContact = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = formText(data, 'name')
    if (!name) return
    update((draft) => {
      draft.dir.push({ id: Date.now(), name, type: formText(data, 'type'), phone: formText(data, 'phone') })
    })
    form.reset()
    setAdding(false)
  }

  return (
    <>
      <SectionTitle>Vets, groomers &amp; sitters</SectionTitle>
      <FormCard
        id="add-contact"
        title="Save a vet, groomer or sitter"
        action="Add"
        open={adding}
        onOpen={() => setAdding(true)}
      >
        <form onSubmit={addContact}>
          <Field label="Name">
            <Input name="name" placeholder="Dr Nkosi, Sunridge Vet" autoComplete="off" />
          </Field>
          <div className="grid">
            <Field label="Type">
              <Select name="type" options={CONTACT_TYPES} />
            </Field>
            <Field label="WhatsApp number">
              <Input name="phone" type="tel" inputMode="tel" placeholder="082 000 0000" autoComplete="tel" />
            </Field>
          </div>
          <FormActions onCancel={() => setAdding(false)}>
            <Button type="submit">Save to directory</Button>
          </FormActions>
        </form>
      </FormCard>

      {state.dir.length === 0 && !adding && (
        <Card>
          <Empty
            icon="users"
            title="No contacts saved"
            hint="Save your vet, groomer or sitter so you can message them fast."
            action={
              <Button type="button" onClick={openAdd}>
                Add a contact
              </Button>
            }
          />
        </Card>
      )}

      {state.dir.map((contact) => (
        <Card key={contact.id}>
          <div className="row">
            <b>{contact.name}</b>
            <Tag>{contact.type}</Tag>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            {contact.phone ? (
              <LinkButton
                href={
                  'https://wa.me/' +
                  waNum(contact.phone) +
                  '?text=' +
                  encodeURIComponent(
                    'Hi, I’d like to request a booking for ' + petName(state.pet) + '.',
                  )
                }
              >
                Request booking
              </LinkButton>
            ) : (
              <span />
            )}
            <Button
              variant="ghost"
              aria-label="Delete"
              onClick={() =>
                update((draft) => {
                  draft.dir = draft.dir.filter((item) => item.id !== contact.id)
                })
              }
            >
              <Icon name="trash" />
            </Button>
          </div>
        </Card>
      ))}
    </>
  )
}

export function InsuranceReadiness({
  onOpenProfile,
  highlight = false,
}: {
  onOpenProfile: () => void
  /** Ring the score card while its tip guide is open. */
  highlight?: boolean
}) {
  const { state } = usePet()
  const current = today()
  const yearAgo = ymd(new Date(Date.now() - 365 * 864e5))
  // Appointments are not vaccinations or treatments, so they leave these checks alone.
  const records = allRecords(state).filter(
    (record) => record.kind !== 'appt' && record.kind !== 'rem',
  )

  const checks: [string, boolean][] = [
    [
      'Rabies up to date',
      records.some(
        (record) =>
          /rabies/i.test(record.type) &&
          (Boolean(state.done?.[record.key]) ||
            (record.next && record.next >= current) ||
            (record.date && record.date >= yearAgo)),
      ),
    ],
    [
      'No overdue vaccinations',
      !records.some(
        (record) => record.next && record.next < current && !state.done?.[record.key],
      ),
    ],
    // A saved doctor visit is a vet record too, so the score matches the profile.
    [
      'Vet record in the last year',
      records.some((record) => record.date && record.date >= yearAgo) ||
        state.visits.some((visit) => visit.date && visit.date >= yearAgo),
    ],
    ['Microchip number saved', Boolean(state.pet.microchip)],
  ]
  const score = checks.filter((check) => check[1]).length * 25

  if (!hasPetProfile(state.pet)) {
    return (
      <>
        <SectionTitle>Insurance readiness</SectionTitle>
        <Card>
          <Empty
            icon="shield"
            title="Nothing to score yet"
            hint="Add your pet to see your insurance readiness."
            action={
              <Button type="button" onClick={onOpenProfile}>
                Add your pet
              </Button>
            }
          />
        </Card>
      </>
    )
  }

  return (
    <>
      <SectionTitle>Insurance readiness: {score}/100</SectionTitle>
      <Card className={highlight ? 'tip-target' : undefined}>
        {checks.map(([label, done]) => (
          <div className="row" style={{ padding: '3px 0' }} key={label}>
            <span>{label}</span>
            <span>{done ? <b className="ok">{<Icon name="check" />}</b> : <Icon name="circle" />}</span>
          </div>
        ))}
        <div style={{ marginTop: 8 }}>
          <Note>Quotes need an underwriting partner — not available yet.</Note>
        </div>
      </Card>
    </>
  )
}
