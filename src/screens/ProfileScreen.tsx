import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { BreedPicker } from '../components/ui/BreedPicker'
import { IdCard } from '../components/ui/IdCard'
import { Note } from '../components/ui/Tag'
import { TipGuide } from '../components/ui/TipGuide'
import { PetAvatar } from '../components/ui/PetAvatar'
import { PetIcon } from '../components/ui/PetIcon'
import { PET_TYPES, petTypeOf } from '../lib/petTypes'
import { breedGroups, isKnownBreed } from '../lib/breeds'
import { useToast } from '../components/ui/Toast'
import { Icon, type IconName } from '../lib/icons'
import { age, bdayIn, fmt, today } from '../lib/format'
import { formText, readImage } from '../lib/file'
import { formatAddress } from '../lib/address'
import { hasPetProfile, petName } from '../lib/pet'
import type { FlatRecord } from '../lib/records'
import { loadPet } from '../lib/storage'
import { TIP_GUIDE, useDismissedTips, type TipId } from '../lib/tips'
import { usePet } from '../store/PetStore'
import type { FileData, ProfileStepName, Tab } from '../types'
import { BillingCard } from './account/BillingCard'
import { SitterLinkPanel } from './SitterLinkPanel'
import { TodayCard } from './TodayCard'
import { HomeTip } from './profile/HomeTip'
import { PassportBadges } from './profile/PassportBadges'

const GENDERS = ['Female', 'Male']

type ProfileScreenProps = {
  onOpenLostAlert: () => void
  onOpenTab: (tab: Tab) => void
  /** Open the screen for a home tip, with the tip shown there as a guide. */
  onOpenTip: (id: TipId) => void
  /** Open the full Billing section in Account. */
  onOpenBilling: () => void
  /** Open the PetLyfe Care card in Account. */
  onOpenCare?: () => void
  /** Open the screen for a due row on the Today card. */
  onOpenRecord: (record: FlatRecord) => void
}

export function ProfileScreen({
  onOpenLostAlert,
  onOpenTab,
  onOpenTip,
  onOpenBilling,
  onOpenCare,
  onOpenRecord,
}: ProfileScreenProps) {
  const { state, update, addPet, session } = usePet()
  const { notify } = useToast()
  const pet = state.pet
  const address = formatAddress(state.acct.address)
  const ready = hasPetProfile(pet)
  const [editing, setEditing] = useState(false)
  const [sitterOpen, setSitterOpen] = useState(false)
  const [sitterGuide, setSitterGuide] = useState(false)
  const [dismissed, dismissTip] = useDismissedTips(session)
  const [moreOpen, setMoreOpen] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [photo, setPhoto] = useState<FileData>(pet.photo ?? null)
  const [type, setType] = useState(() => petTypeOf(pet.emoji))
  const photoInput = useRef<HTMLInputElement>(null)

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file)
    if (!image) return
    setPhoto(image)
    if (!editing) {
      update((draft) => {
        draft.pet.photo = image
      })
      notify('Photo updated')
    }
  }

  const openSitter = (guide = false) => {
    setSitterGuide(guide)
    setSitterOpen(true)
    window.setTimeout(() => {
      document
        .getElementById('sitter-link-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  const closeSitter = () => {
    setSitterOpen(false)
    setSitterGuide(false)
  }

  // A made or found link finishes the sitter tip, so the guide and the home tip go.
  useEffect(() => {
    if (sitterGuide && state.pet.sitterLinkMade) {
      setSitterGuide(false)
      dismissTip('sitter')
    }
  }, [dismissTip, sitterGuide, state.pet.sitterLinkMade])

  const startEditing = () => {
    setPhoto(pet.photo ?? null)
    setType(petTypeOf(pet.emoji))
    setEditing(true)
  }

  const cancelEditing = () => {
    setPhoto(pet.photo ?? null)
    setType(petTypeOf(pet.emoji))
    setEditing(false)
  }

  const fileInput = (
    <input ref={photoInput} type="file" accept="image/*" hidden onChange={choosePhoto} />
  )

  // Deleting takes the pet's history with it, so it asks twice. The removed pet
  // rides in the toast so a mistaken second tap can be put back.
  const remove = () => {
    const index = state.pets.findIndex((slot) => slot.id === state.active)
    const removed = state.pets[index]
    if (!removed || state.pets.length < 2) return
    update((draft) => {
      draft.pets.splice(index, 1)
      loadPet(draft, draft.pets[0].id)
    })
    notify('Pet deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          // A pet added during the toast's few seconds may already hold this id.
          if (draft.pets.some((slot) => slot.id === removed.id)) return
          draft.pets.splice(Math.min(index, draft.pets.length), 0, removed)
          loadPet(draft, removed.id)
        }),
    })
  }

  // A household always keeps at least one pet, so the control is absent for the only one.
  const deletePet =
    state.pets.length > 1 ? (
      <Button
        type="button"
        variant="ghost"
        style={{ color: 'var(--danger)' }}
        onClick={() => {
          if (!confirmingDelete) {
            setConfirmingDelete(true)
            return
          }
          remove()
        }}
      >
        {confirmingDelete ? 'Tap again to delete' : 'Delete pet'}
      </Button>
    ) : null

  if (editing) {
    // A saved breed that predates the list (free text, or a mix) stays selectable
    // under "Saved", so editing a profile never quietly drops it.
    const savedBreed = (pet.breed ?? '').trim()
    const choices = breedGroups(type)
    const breedChoices =
      !choices.length
        ? []
        : savedBreed && !isKnownBreed(savedBreed)
          ? [{ label: 'Saved', breeds: [savedBreed] }, ...choices]
          : choices

    const save = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      update((draft) => {
        draft.pet = {
          ...draft.pet,
          name: formText(data, 'name') || 'Pet',
          emoji: type,
          gender: formText(data, 'gender'),
          breed: formText(data, 'breed').trim(),
          microchip: formText(data, 'microchip').trim(),
          birthday: formText(data, 'birthday') || draft.pet.birthday,
          photo,
        }
      })
      setEditing(false)
      notify('Profile saved')
    }

    return (
      <Card>
        <h2 style={{ margin: '0 2px 8px', fontSize: 18 }}>
          {ready ? 'Edit profile' : 'Add your pet'}
        </h2>
        <form onSubmit={save}>
          <div className="photo-pick">
            <PetAvatar pet={{ ...pet, photo }} />
            <div className="actions">
              <label className="file-btn">
                {photo ? 'Replace photo' : 'Upload photo'}
                <input type="file" accept="image/*" hidden onChange={choosePhoto} />
              </label>
              {photo && (
                <Button type="button" variant="ghost" onClick={() => setPhoto(null)}>
                  Remove
                </Button>
              )}
            </div>
          </div>
          <Field label="Name">
            <Input name="name" defaultValue={pet.name} />
          </Field>
          <div style={{ marginTop: 7 }}>
            <span className="pet-type-label">Pet type</span>
            <div className="pet-types" role="group" aria-label="Pet type">
              {PET_TYPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={type === option.value}
                  onClick={() => setType(option.value)}
                >
                  <PetIcon type={option.value} size={20} />
                  {option.label}
                </button>
              ))}
            </div>
            {!PET_TYPES.some((option) => option.value === type) && (
              <Note>
                Saved as {type.charAt(0).toUpperCase() + type.slice(1)}. Pick Dog or Cat to update
                this profile.
              </Note>
            )}
          </div>
          <Field label="Gender">
            <select name="gender" defaultValue={pet.gender}>
              <option value="">Not set</option>
              {GENDERS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Breed">
            {breedChoices.length ? (
              <BreedPicker key={type} name="breed" defaultValue={savedBreed} groups={breedChoices} />
            ) : (
              <Input name="breed" defaultValue={savedBreed} placeholder="Breed" />
            )}
          </Field>
          <Field label="Microchip no.">
            <Input
              name="microchip"
              defaultValue={pet.microchip ?? ''}
              placeholder="985113000123456"
              inputMode="numeric"
              autoComplete="off"
            />
          </Field>
          <Field label="Birthday">
            <Input type="date" name="birthday" max={today()} defaultValue={pet.birthday} />
          </Field>
          <div className="row" style={{ marginTop: 8 }}>
            <Button variant="ghost" type="button" onClick={cancelEditing}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
        {fileInput}
      </Card>
    )
  }

  const days = pet.birthday ? bdayIn(pet.birthday) : null

  if (!ready) {
    return (
      <>
        <Card className="big">
          {pet.name.trim() && <PetAvatar pet={pet} />}
          <h2 style={{ margin: 0, fontSize: 22 }}>No pet yet</h2>
          <p className="note" style={{ margin: '6px 0 12px' }}>
            Add your pet’s name, type and birthday.
          </p>
          <Button onClick={startEditing}>Add your pet</Button>
          {deletePet && <div style={{ marginTop: 8 }}>{deletePet}</div>}
        </Card>
        {fileInput}
      </>
    )
  }

  const name = petName(pet)
  const skipped = pet.skipped ?? []
  const steps: {
    id: ProfileStepName
    done: boolean
    icon: IconName
    title: string
    note: string
    action: string
    run: () => void
    /** Label for the option that says the pet does not have this. */
    none?: string
    /** Spoken label for that option. */
    noneAria?: string
  }[] = [
    {
      id: 'photo',
      done: Boolean(pet.photo?.data),
      icon: 'camera',
      title: 'Add ' + name + '’s photo',
      note: 'Shows on the ID card and lost-pet poster.',
      action: 'Add photo',
      run: () => photoInput.current?.click(),
    },
    {
      id: 'birthday',
      done: Boolean(pet.birthday),
      icon: 'cake',
      title: 'Add ' + name + '’s birthday',
      note: 'Sets ' + name + '’s age and birthday countdown.',
      action: 'Add birthday',
      run: startEditing,
      none: 'Birthday unknown',
      noneAria: 'Mark ' + name + '’s birthday as unknown',
    },
    {
      id: 'microchip',
      done: Boolean(pet.microchip?.trim()),
      icon: 'chip',
      title: 'Add ' + name + '’s microchip number',
      note: 'Goes on the ID card. Helps if ' + name + ' gets lost.',
      action: 'Add microchip',
      run: startEditing,
      none: 'No microchip',
      noneAria: 'Mark that ' + name + ' has no microchip',
    },
    {
      id: 'vax',
      done: state.vax.length > 0,
      icon: 'syringe',
      title: 'Add ' + name + '’s first vaccine',
      note: 'Keep each shot and the next due date.',
      action: 'Add vaccine',
      run: () => onOpenTab('vax'),
      none: 'No vaccines yet',
      noneAria: 'Mark that ' + name + ' has no vaccines yet',
    },
    {
      id: 'files',
      done: state.files.length > 0,
      icon: 'file',
      title: 'Add a document for ' + name,
      note: 'Insurance, pedigree or adoption papers, ready to share.',
      action: 'Add document',
      run: () => onOpenTab('files'),
      none: 'No documents',
      noneAria: 'Mark that ' + name + ' has no documents',
    },
  ]
  // A step counts toward progress when it is done, or when the owner said
  // the pet does not have it. That step can still be added later.
  const isSkipped = (step: (typeof steps)[number]) =>
    !step.done && Boolean(step.none) && skipped.includes(step.id)
  const doneSteps = steps.filter((step) => step.done).length
  const skippedSteps = steps.filter((step) => isSkipped(step)).length
  const readiness = Math.round(((doneSteps + skippedSteps) / steps.length) * 100)
  const nextStep = steps.find((step) => !step.done && !isSkipped(step)) ?? null

  const setSkipped = (id: ProfileStepName, on: boolean) => {
    update((draft) => {
      const rest = (draft.pet.skipped ?? []).filter((item) => item !== id)
      draft.pet.skipped = on ? [...rest, id] : rest
    })
  }

  return (
    <>
      <TodayCard onOpen={onOpenTab} onOpenRecord={onOpenRecord} showGreeting={false} />
      <HomeTip
        dismissed={dismissed}
        onDismiss={dismissTip}
        onOpen={(id) => (id === 'sitter' ? openSitter(true) : onOpenTip(id))}
      />
      <Card className="big profile-hero">
        <button
          type="button"
          className="avatar-btn"
          onClick={() => photoInput.current?.click()}
          aria-label={pet.photo ? 'Change pet photo' : 'Add pet photo'}
        >
          <PetAvatar pet={pet} />
          <span className="avatar-badge">
            <Icon name="camera" size={13} />
          </span>
        </button>
        <h2 className="profile-name">{pet.name}</h2>
        {(pet.gender || pet.breed) && (
          <div className="profile-tags">
            {pet.gender && (
              <span className="profile-tag gender">
                <Icon name="user" size={12} />
                <span className="k">Gender</span>
                <b>{pet.gender}</b>
              </span>
            )}
            {pet.breed && (
              <span className="profile-tag breed">
                <Icon name="paw" size={12} />
                <span className="k">Breed</span>
                <b>{pet.breed}</b>
              </span>
            )}
          </div>
        )}
        <div>
          <button type="button" className="link-btn profile-photo-link" onClick={() => photoInput.current?.click()}>
            <Icon name="camera" size={13} />
            {pet.photo ? 'Change photo' : 'Add photo'}
          </button>
        </div>
      </Card>
      <Card className="next-step">
        <div className="next-head">
          <span className="next-label">
            <span className="next-ic" aria-hidden="true">
              <Icon name={nextStep ? nextStep.icon : 'check'} size={15} />
            </span>
            <span className="k">{nextStep ? 'Next step' : 'All set'}</span>
          </span>
          <span className="next-ready">{readiness}% ready</span>
        </div>
        <div className="next-title">
          {nextStep ? nextStep.title : name + '’s profile is ready'}
        </div>
        <Note>
          {nextStep
            ? nextStep.note
            : skippedSteps > 0
              ? 'All steps done or marked as not needed.'
              : 'All ' + steps.length + ' steps done.'}
        </Note>
        <div
          className="next-meter"
          role="progressbar"
          aria-label="Profile steps done"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={doneSteps + skippedSteps}
        >
          <i style={{ width: readiness + '%' }} />
        </div>
        <div className="next-chips">
          {steps.map((step) => {
            if (isSkipped(step)) {
              return (
                <button
                  key={step.id}
                  type="button"
                  className="next-chip none"
                  onClick={() => setSkipped(step.id, false)}
                  aria-label={step.none + '. Tap to undo.'}
                >
                  <Icon name="minus" size={11} />
                  {step.none}
                </button>
              )
            }
            return (
              <span key={step.id} className={step.done ? 'next-chip done' : 'next-chip'}>
                <Icon name={step.done ? 'check' : step.icon} size={11} />
                {step.action.replace(/^Add /, '').replace(/^./, (letter) => letter.toUpperCase())}
              </span>
            )
          })}
        </div>
        <div className="next-foot">
          <span>
            {skippedSteps > 0
              ? doneSteps + ' done · ' + skippedSteps + ' not held'
              : doneSteps + '/' + steps.length + ' done'}
          </span>
          <div className="next-actions">
            {nextStep?.none && (
              <Button
                type="button"
                variant="ghost"
                className="next-none"
                aria-label={nextStep.noneAria}
                onClick={() => setSkipped(nextStep.id, true)}
              >
                {nextStep.none}
              </Button>
            )}
            <Button
              type="button"
              onClick={() => (nextStep ? nextStep.run() : onOpenTab('activity'))}
            >
              {nextStep ? nextStep.action : 'Open log'}
            </Button>
          </div>
        </div>
      </Card>
      <div className="row profile-actions" style={{ marginTop: 8 }}>
        <Button onClick={startEditing}>Edit profile</Button>
        <Button type="button" variant="ghost" onClick={onOpenLostAlert}>
          <Icon name="shield" size={15} /> Lost-pet alert
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-expanded={sitterOpen}
          onClick={() => (sitterOpen ? closeSitter() : openSitter())}
        >
          <Icon name="users" size={15} /> Sitter link
        </Button>
        <Button type="button" variant="ghost" onClick={addPet}>
          <Icon name="paw" size={15} /> Add pet
        </Button>
      </div>
      {sitterOpen && (
        <div id="sitter-link-panel">
          {sitterGuide && (
            <TipGuide
              icon="users"
              title={TIP_GUIDE.sitter.title}
              note={TIP_GUIDE.sitter.note}
              onClose={() => {
                setSitterGuide(false)
                dismissTip('sitter')
              }}
            />
          )}
          <SitterLinkPanel
            petId={state.active}
            onClose={closeSitter}
            highlight={sitterGuide}
            onOpenCare={onOpenCare}
          />
        </div>
      )}
      <Card className="profile-more">
        <div className="row">
          <div className="k with-ic">
            <Icon name="clip" size={12} />
            More details
          </div>
          <Button
            type="button"
            variant="ghost"
            aria-expanded={moreOpen}
            aria-controls="profile-more"
            onClick={() => setMoreOpen((open) => !open)}
          >
            {moreOpen ? 'Close' : 'Open'}
          </Button>
        </div>
        {!moreOpen && (
          <div className="week-foot profile-more-chips">
            <span><Icon name="cake" size={11} /> Age</span>
            <span><Icon name="calendar" size={11} /> Birthday</span>
            <span><Icon name="home" size={11} /> Home</span>
            <span><Icon name="chip" size={11} /> Chip</span>
            <span><Icon name="clip" size={11} /> ID card</span>
            <span><Icon name="star" size={11} /> Badges</span>
            <span><Icon name="wallet" size={11} /> Billing</span>
          </div>
        )}
      </Card>
      {moreOpen && (
        <div id="profile-more">
          <Card className="facts">
            <div className="fact">
              <span className="fact-label">
                <span className="fact-ic age" aria-hidden="true"><Icon name="cake" size={13} /></span>
                <span className="k">Age</span>
              </span>
              <span className="fact-v">{pet.birthday ? age(pet.birthday) : '—'}</span>
            </div>
            <div className="fact">
              <span className="fact-label">
                <span className="fact-ic bday" aria-hidden="true"><Icon name="calendar" size={13} /></span>
                <span className="k">Birthday</span>
              </span>
              <span className="fact-v">
                {pet.birthday
                  ? fmt(pet.birthday) +
                    (days === null ? '' : days === 0 ? ' · today' : ' · ' + days + ' days away')
                  : 'Not set'}
              </span>
            </div>
            <div className="fact">
              <span className="fact-label">
                <span className="fact-ic home" aria-hidden="true"><Icon name="home" size={13} /></span>
                <span className="k">Home</span>
              </span>
              <span className="fact-v">{address || 'Not set'}</span>
            </div>
            <div className="fact">
              <span className="fact-label">
                <span className="fact-ic chip" aria-hidden="true"><Icon name="chip" size={13} /></span>
                <span className="k">Microchip</span>
              </span>
              <span className="fact-v">{pet.microchip || 'Not set'}</span>
            </div>
          </Card>
          <PassportBadges />
          <IdCard />
          <BillingCard compact onManage={onOpenBilling} />
        </div>
      )}
      {deletePet && (
        <Card>
          <div className="k with-ic">
            <Icon name="trash" size={12} />
            Delete this pet
          </div>
          <Note>Deletes records and files from this device.</Note>
          <div style={{ marginTop: 8 }}>{deletePet}</div>
        </Card>
      )}
      {fileInput}
    </>
  )
}
