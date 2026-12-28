import { useEffect, useState, type FormEvent } from 'react'
import { Button, LinkButton } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { PlaceField } from '../components/ui/AddressFields'
import { Field, Input, Select } from '../components/ui/Field'
import { FormActions, FormCard } from '../components/ui/FormCard'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { TipGuide } from '../components/ui/TipGuide'
import { useToast } from '../components/ui/Toast'
import { formText } from '../lib/file'
import { wa } from '../lib/format'
import { Icon } from '../lib/icons'
import { lostText } from '../lib/records'
import { downloadLostPoster } from '../lib/lostPoster'
import { hasPetProfile } from '../lib/pet'
import { TIP_GUIDE } from '../lib/tips'
import { usePet } from '../store/PetStore'
import { CareDirectory, InsuranceReadiness } from './safety/VetCare'

const PLACE_TYPES = ['Off-leash park', 'Pet-friendly café', '24h emergency vet', 'Hazard alert']

const JUMP = [
  { id: 'safety-alert', label: 'Alert' },
  { id: 'safety-contacts', label: 'Contacts' },
  { id: 'safety-places', label: 'Places' },
  { id: 'safety-insurance', label: 'Insurance' },
]

function jumpTo(id: string) {
  const target = document.getElementById(id)
  if (!target) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
}

type SafetyScreenProps = {
  onOpenProfile: () => void
  /** Section to scroll to when another screen opens Safety. */
  target?: string | null
  onTargetDone?: () => void
  /** Show the tip guide above Insurance readiness. */
  guide?: boolean
  /** Close the tip guide. */
  onGuideClose?: () => void
}

export function SafetyScreen({
  onOpenProfile,
  target,
  onTargetDone,
  guide = false,
  onGuideClose,
}: SafetyScreenProps) {
  const { state, update } = usePet()
  const ready = hasPetProfile(state.pet)
  const { notify } = useToast()
  // The screen mounts fresh, so scrolling here runs after its section exists.
  useEffect(() => {
    if (!target) return
    jumpTo(target)
    onTargetDone?.()
  }, [target, onTargetDone])
  const [geoMessage, setGeoMessage] = useState<string | null>(null)
  const [posterBusy, setPosterBusy] = useState(false)
  const [editingCard, setEditingCard] = useState(false)
  const [addingPlace, setAddingPlace] = useState(false)
  const text = lostText(state)

  const poster = async () => {
    if (posterBusy) return
    setPosterBusy(true)
    try {
      await downloadLostPoster(state)
      notify('Poster saved — ready to print')
    } catch {
      notify('Could not make the poster')
    } finally {
      setPosterBusy(false)
    }
  }

  const updateCard = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    update((draft) => {
      draft.lost = {
        ...draft.lost,
        last: formText(data, 'last'),
        reward: formText(data, 'reward'),
        phone: formText(data, 'phone'),
      }
    })
    setEditingCard(false)
    notify('Lost-pet card updated')
  }

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setGeoMessage('Location unavailable')
      return
    }
    setGeoMessage(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        update((draft) => {
          draft.lost.pin =
            position.coords.latitude.toFixed(5) + ',' + position.coords.longitude.toFixed(5)
        })
        notify('Location pinned')
      },
      () => setGeoMessage('Location unavailable'),
    )
  }

  const addPlace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = formText(data, 'name')
    if (!name) return
    update((draft) => {
      draft.places.push({ id: Date.now(), name, type: formText(data, 'type'), note: formText(data, 'note') })
    })
    form.reset()
    setAddingPlace(false)
  }

  return (
    <>
      <div className="jump" role="group" aria-label="Jump to a section">
        {JUMP.map((item) => (
          <button key={item.id} type="button" className="jump-chip" onClick={() => jumpTo(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      <div id="safety-alert" className="jump-target">
        <SectionTitle>Lost-pet alert</SectionTitle>
        {!ready ? (
          <Card>
            <Empty
              icon="paw"
              title="Add your pet first"
              action={
                <Button type="button" onClick={onOpenProfile}>
                  Add your pet
                </Button>
              }
            />
          </Card>
        ) : (
        <FormCard
          title="Alert details"
          action="Edit"
          open={editingCard}
          onOpen={() => setEditingCard(true)}
          summary={
            <>
              <div className="v" style={{ fontSize: 14 }}>
                {state.lost.last || 'Last seen not set'}
              </div>
              <Note>
                {[
                  state.lost.reward ? 'Reward R' + state.lost.reward : 'No reward',
                  state.lost.phone || state.acct.phone,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Note>
            </>
          }
          detail={
            <>
              <details className="msg-preview">
                <summary>Preview the message</summary>
                <pre>{text}</pre>
              </details>
              <div className="row" style={{ marginTop: 8 }}>
                <LinkButton href={wa(text)}>Share on WhatsApp</LinkButton>
                <Button type="button" onClick={poster} disabled={posterBusy}>
                  {posterBusy ? 'Making poster…' : 'Poster PDF'}
                </Button>
              </div>
              <Note>Poster prints on this device.</Note>
            </>
          }
        >
          <form onSubmit={updateCard}>
            <PlaceField
              name="last"
              label="Last seen (street / area)"
              defaultValue={state.lost.last ?? ''}
              placeholder="e.g. Bryanston, Main Road"
              autoComplete="off"
            />
            <div className="grid">
              <Field label="Reward (R)">
                <Input
                  name="reward"
                  type="number"
                  min="0"
                  inputMode="decimal"
                  defaultValue={state.lost.reward ?? ''}
                  placeholder="0"
                />
              </Field>
              <Field label="Contact phone">
                <Input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  defaultValue={state.lost.phone ?? state.acct.phone}
                  placeholder="082 000 0000"
                />
              </Field>
            </div>
            <div style={{ marginTop: 8 }}>
              <Button variant="ghost" type="button" onClick={locate}>
                <Icon name="pin" size={16} /> {state.lost.pin ? 'Pin set' : 'Use my location'}
              </Button>
            </div>
            <FormActions onCancel={() => setEditingCard(false)}>
              <Button type="submit">Update card</Button>
            </FormActions>
            {geoMessage && <Note>{geoMessage}</Note>}
          </form>
        </FormCard>
        )}
      </div>

      <div id="safety-contacts" className="jump-target">
        <CareDirectory />
      </div>

      <div id="safety-places" className="jump-target">
        <SectionTitle>Safe places &amp; hazards</SectionTitle>
        {state.places.length === 0 && !addingPlace && (
          <Card>
            <Empty
              icon="pin"
              title="No places saved"
              hint="Save a park, café or hazard so it is ready when you need it."
              action={
                <Button type="button" onClick={() => setAddingPlace(true)}>
                  Add a safe place
                </Button>
              }
            />
          </Card>
        )}
        <FormCard
          title="Add a safe place or hazard"
          action="Add"
          open={addingPlace}
          onOpen={() => setAddingPlace(true)}
        >
          <form onSubmit={addPlace}>
            <Field label="Place or alert">
              <Input name="name" placeholder="e.g. Riverbend dog park" />
            </Field>
            <div className="grid">
              <Field label="Type">
                <Select name="type" options={PLACE_TYPES} />
              </Field>
              <Field label="Note">
                <Input name="note" placeholder="e.g. Busy after 5pm" />
              </Field>
            </div>
            <FormActions onCancel={() => setAddingPlace(false)}>
              <Button type="submit">Add to my map list</Button>
            </FormActions>
          </form>
        </FormCard>

        {state.places.map((place) => (
          <Card key={place.id}>
            <div className="row">
              <b>{place.name}</b>
              <Tag warn={place.type === 'Hazard alert'}>{place.type}</Tag>
            </div>
            <div className="row">
              <Note>{place.note}</Note>
              <Button
                variant="ghost"
                aria-label="Delete"
                onClick={() =>
                  update((draft) => {
                    draft.places = draft.places.filter((item) => item.id !== place.id)
                  })
                }
              >
                <Icon name="trash" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <div id="safety-insurance" className="jump-target">
        {guide && (
          <TipGuide
            icon="shield"
            title={TIP_GUIDE.insurance.title}
            note={TIP_GUIDE.insurance.note}
            onClose={() => onGuideClose?.()}
          />
        )}
        <InsuranceReadiness onOpenProfile={onOpenProfile} highlight={guide} />
      </div>
    </>
  )
}
