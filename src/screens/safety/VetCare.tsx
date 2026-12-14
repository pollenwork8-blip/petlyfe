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

const SYMPTOMS: [string, number][] = [
  ['Trouble breathing', 3],
  ['Collapse or seizure', 3],
  ['Suspected poisoning', 3],
  ['Swollen, hard belly', 3],
  ['Pale or blue gums, dark urine', 3],
  ['Cannot urinate', 3],
  ['Vomiting for over 24 hours', 2],
  ['Bloody diarrhoea', 2],
  ['Not eating for 24 hours or more', 2],
  ['Lethargy after a tick bite', 2],
  ['Limping', 2],
  ['Itching or mild cough', 1],
]

// Worst first: the list reads from urgency down, and the matching entry is the
// advice shown above it.
const LEVELS = [
  {
    severity: 3,
    label: 'Emergency — act now',
    advice: 'Urgent: go to a vet or 24-hour animal hospital now.',
    next: 'Call ahead so they can prepare for your arrival.',
  },
  {
    severity: 2,
    label: 'See a vet today',
    advice: 'See a vet today.',
    next: 'Call ahead and describe what you are seeing.',
  },
  {
    severity: 1,
    label: 'Watch & monitor',
    advice: 'Monitor, and book a vet if it lasts more than 2 days.',
    next: 'Note any changes over the next 48 hours.',
  },
]

const CONTACT_TYPES = ['Vet', 'Groomer', 'Sitter', 'Kennel']

export function SymptomChecker() {
  const { state, update } = usePet()
  const level = Math.max(0, ...state.sym.map((index) => SYMPTOMS[index][1]))
  const triage = LEVELS.find((entry) => entry.severity === level)
  const vet = state.dir.find((contact) => contact.phone)
  const vetHref =
    vet && triage
      ? 'https://wa.me/' +
        waNum(vet.phone) +
        '?text=' +
        encodeURIComponent(
          'Hi ' + vet.name + ', I’m worried about ' + petName(state.pet) + '. ' + triage.advice,
        )
      : undefined

  const toggleSymptom = (index: number) => {
    update((draft) => {
      draft.sym = draft.sym.includes(index)
        ? draft.sym.filter((item) => item !== index)
        : [...draft.sym, index]
    })
  }

  return (
    <>
      <SectionTitle>Symptom checker</SectionTitle>
      <Card>
        <div className="vet-warning" role="note">
          <b>PetLyfe is not a vet.</b>
          <span>
            This checker is a general guide. It is not a diagnosis or a treatment. If you are
            worried, call your vet or an emergency animal hospital now.
          </span>
        </div>
        <div className="row">
          <div className="k">{state.sym.length ? state.sym.length + ' selected' : 'Tap what you notice'}</div>
          {state.sym.length > 0 && (
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                update((draft) => {
                  draft.sym = []
                })
              }
            >
              Clear
            </button>
          )}
        </div>

        {triage && (
          <div className={'triage result t' + triage.severity} role="status">
            <i />
            <div className="triage-body">
              <b>{triage.advice}</b>
              <span className="note">{triage.next}</span>
              {triage.severity > 1 && vetHref && (
                <LinkButton href={vetHref}>Message {vet?.name}</LinkButton>
              )}
            </div>
          </div>
        )}

        {LEVELS.map((section) => (
          <div className="sym-group" key={section.severity}>
            <div className={'sym-head l' + section.severity}>
              <i />
              {section.label}
            </div>
            <div className="sym-grid">
              {SYMPTOMS.map(([label, severity], index) =>
                severity === section.severity ? (
                  <button
                    key={label}
                    type="button"
                    className={state.sym.includes(index) ? 'sym on' : 'sym'}
                    aria-pressed={state.sym.includes(index)}
                    onClick={() => toggleSymptom(index)}
                  >
                    {label}
                  </button>
                ) : null,
              )}
            </div>
          </div>
        ))}

        <div style={{ marginTop: 8 }}>
          <Note>A guide only, not a diagnosis. If you’re worried, call a vet.</Note>
        </div>
      </Card>
    </>
  )
}

export function CareDirectory() {
  const { state, update } = usePet()
  const [adding, setAdding] = useState(false)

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
        title="Save a vet, groomer or sitter"
        action="Add"
        open={adding}
        onOpen={() => setAdding(true)}
      >
        <form onSubmit={addContact}>
          <Field label="Name">
            <Input name="name" />
          </Field>
          <div className="grid">
            <Field label="Type">
              <Select name="type" options={CONTACT_TYPES} />
            </Field>
            <Field label="WhatsApp number">
              <Input name="phone" type="tel" />
            </Field>
          </div>
          <FormActions onCancel={() => setAdding(false)}>
            <Button type="submit">Save to directory</Button>
          </FormActions>
        </form>
      </FormCard>

      {state.dir.length === 0 && (
        <Card>
          <Empty
            icon="users"
            title="No contacts saved"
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

export function InsuranceReadiness() {
  const { state } = usePet()
  const current = today()
  const yearAgo = ymd(new Date(Date.now() - 365 * 864e5))
  const records = allRecords(state)

  const checks: [string, boolean][] = [
    [
      'Rabies up to date',
      records.some(
        (record) =>
          /rabies/i.test(record.type) &&
          ((record.next && record.next >= current) || (record.date && record.date >= yearAgo)),
      ),
    ],
    ['No overdue vaccinations', !records.some((record) => record.next && record.next < current)],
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
          />
        </Card>
      </>
    )
  }

  return (
    <>
      <SectionTitle>Insurance readiness: {score}/100</SectionTitle>
      <Card>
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
