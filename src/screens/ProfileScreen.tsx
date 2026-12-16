import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, Input } from '../components/ui/Field'
import { BreedPicker } from '../components/ui/BreedPicker'
import { IdCard } from '../components/ui/IdCard'
import { Note } from '../components/ui/Tag'
import { PlusLock } from '../components/ui/PlusLock'
import { PetAvatar } from '../components/ui/PetAvatar'
import { PetIcon } from '../components/ui/PetIcon'
import { PET_TYPES, petTypeOf } from '../lib/petTypes'
import { breedGroups, isKnownBreed } from '../lib/breeds'
import { useToast } from '../components/ui/Toast'
import { Icon } from '../lib/icons'
import { age, bdayIn, fmt, today } from '../lib/format'
import { formText, readImage } from '../lib/file'
import { formatAddress } from '../lib/address'
import { hasPetProfile } from '../lib/pet'
import { usePlan } from '../lib/plus'
import { loadPet } from '../lib/storage'
import { usePet } from '../store/PetStore'
import type { FileData } from '../types'
import { SitterLinkPanel } from './SitterLinkPanel'

const GENDERS = ['Female', 'Male']

type ProfileScreenProps = {
  onOpenLostAlert: () => void
  onOpenPlus?: () => void
}

export function ProfileScreen({ onOpenLostAlert, onOpenPlus }: ProfileScreenProps) {
  const { state, update, addPet } = usePet()
  const { notify } = useToast()
  const plan = usePlan()
  // One pet is free, every pet after that needs the plan.
  const locked = plan.ready && !plan.active
  const [petGate, setPetGate] = useState(false)
  const pet = state.pet
  const address = formatAddress(state.acct.address)
  const ready = hasPetProfile(pet)
  const [editing, setEditing] = useState(false)
  const [sitterOpen, setSitterOpen] = useState(false)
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

  return (
    <>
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
              <span className="profile-tag">
                <span className="k">Gender</span>
                <b>{pet.gender}</b>
              </span>
            )}
            {pet.breed && (
              <span className="profile-tag">
                <span className="k">Breed</span>
                <b>{pet.breed}</b>
              </span>
            )}
          </div>
        )}
        <div>
          <button type="button" className="link-btn" onClick={() => photoInput.current?.click()}>
            {pet.photo ? 'Change photo' : 'Add photo'}
          </button>
        </div>
      </Card>
      <Card className="facts">
        <div className="fact">
          <span className="k">Age</span>
          <span className="fact-v">{pet.birthday ? age(pet.birthday) : '—'}</span>
        </div>
        <div className="fact">
          <span className="k">Birthday</span>
          <span className="fact-v">
            {pet.birthday
              ? fmt(pet.birthday) +
                (days === null ? '' : days === 0 ? ' · today' : ' · ' + days + ' days away')
              : 'Not set'}
          </span>
        </div>
        <div className="fact">
          <span className="k">Home</span>
          <span className="fact-v">{address || 'Not set'}</span>
        </div>
        <div className="fact">
          <span className="k">Microchip</span>
          <span className="fact-v">{pet.microchip || 'Not set'}</span>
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
          onClick={() => setSitterOpen((open) => !open)}
        >
          <Icon name="users" size={15} /> Sitter link
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            if (locked) {
              setPetGate(true)
              return
            }
            addPet()
          }}
        >
          Add pet
        </Button>
      </div>
      {sitterOpen && (
        <SitterLinkPanel petId={state.active} onClose={() => setSitterOpen(false)} />
      )}
      {locked && petGate && (
        <PlusLock title="More than one pet needs PetLyfe Plus" onOpenPlus={onOpenPlus}>
          One pet stays free. The plan adds every pet after that, each with its own records.
        </PlusLock>
      )}
      <IdCard />
      {deletePet && (
        <Card>
          <div className="k">Delete this pet</div>
          <Note>Deletes this pet’s records, files and tracker from this device.</Note>
          <div style={{ marginTop: 8 }}>{deletePet}</div>
        </Card>
      )}
      {fileInput}
    </>
  )
}
