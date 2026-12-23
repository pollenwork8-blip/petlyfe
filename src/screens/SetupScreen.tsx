import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { BreedPicker } from '../components/ui/BreedPicker'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { Logo } from '../components/ui/Logo'
import { PetIcon } from '../components/ui/PetIcon'
import { Note } from '../components/ui/Tag'
import { Icon } from '../lib/icons'
import { PET_TYPES, petTypeOf } from '../lib/petTypes'
import { readImage } from '../lib/file'
import { breedGroups, isKnownBreed } from '../lib/breeds'
import { today } from '../lib/format'
import { usePet } from '../store/PetStore'
import type { FileData } from '../types'

type SetupType = 'dog' | 'cat'
type SetupStep = 'owner' | 'details' | 'basics'

const GENDERS = ['Female', 'Male']

const STEP_LABELS: Record<SetupStep, string> = {
  owner: 'You',
  details: 'Pet',
  basics: 'Basics',
}

type SetupScreenProps = {
  onDone: (result?: { petName: string }) => void
  /** Goes back to the first pet's profile. Only offered for an added pet. */
  onCancel?: () => void
}

/**
 * First-run setup: the owner's own details, then the pet's profile. Saving
 * opens the app with the pet and no care tasks. A hello post on Friends is
 * offered next, and tasks, claims and insurance stay out of sign up.
 */
export function SetupScreen({ onDone, onCancel }: SetupScreenProps) {
  const { state, update } = usePet()
  // Adding another pet later skips the owner step: those details are saved.
  const steps: SetupStep[] = onCancel ? ['details', 'basics'] : ['owner', 'details', 'basics']
  const [step, setStep] = useState<SetupStep>(steps[0])
  const [dir, setDir] = useState<'next' | 'back'>('next')
  const [owner, setOwner] = useState(state.acct.owner)
  const [phone, setPhone] = useState(state.acct.phone)
  const [name, setName] = useState(state.pet.name)
  const [nameError, setNameError] = useState('')
  const [type, setType] = useState<SetupType>(() =>
    petTypeOf(state.pet.emoji) === 'cat' ? 'cat' : 'dog',
  )
  const [photo, setPhoto] = useState<FileData>(state.pet.photo ?? null)
  const [birthday, setBirthday] = useState(state.pet.birthday)
  const [gender, setGender] = useState(state.pet.gender)
  const [breed, setBreed] = useState(state.pet.breed ?? '')
  const [microchip, setMicrochip] = useState(state.pet.microchip ?? '')

  const index = steps.indexOf(step)

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  }, [step])

  const label = name.trim() || 'your pet'

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file)
    if (image) setPhoto(image)
  }

  const goTo = (next: SetupStep) => {
    setDir(steps.indexOf(next) < index ? 'back' : 'next')
    setStep(next)
  }

  const back = () => {
    setNameError('')
    if (index > 0) goTo(steps[index - 1])
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (step === 'owner') {
      goTo('details')
      return
    }
    if (step === 'details') {
      if (!name.trim()) {
        setNameError('Enter your pet’s name to continue.')
        return
      }
      setNameError('')
      goTo('basics')
      return
    }

    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (!cleanName) {
      setNameError('Enter your pet’s name to continue.')
      goTo('details')
      return
    }

    update((draft) => {
      if (!draft.acct.kind) draft.acct.kind = 'pet'
      draft.acct.owner = owner.trim() || draft.acct.owner
      draft.acct.phone = phone.trim()
      draft.pet = {
        ...draft.pet,
        name: cleanName,
        emoji: type,
        birthday: birthday.trim(),
        gender,
        breed: breed.trim(),
        microchip: microchip.trim(),
        photo,
      }
    })
    onDone({ petName: cleanName })
  }

  const heading =
    step === 'owner' ? 'About you' : step === 'details' ? 'Add your pet' : 'A little about ' + label
  const intro =
    step === 'owner'
      ? 'Start with your own details. You can change them later.'
      : step === 'details'
        ? 'Start with the name you call your pet.'
        : 'Add what you know now. You can change it later.'
  const stepClass = 'setup-step' + (dir === 'back' ? ' back' : '')
  const breedOptions = breedGroups(type)
  const savedBreed = breed.trim()
  const breedChoices =
    breedOptions.length && savedBreed && !breedOptions.some((group) => group.breeds.includes(savedBreed))
      ? [{ label: isKnownBreed(savedBreed) ? 'Saved' : 'Not in the list', breeds: [savedBreed] }, ...breedOptions]
      : breedOptions

  return (
    <div className="auth setup">
      <div className="auth-panel setup-panel">
        <span className="auth-logo">
          <Logo height={28} />
        </span>

        <div className="setup-progress">
          <ol className="setup-steps" aria-label="Setup steps">
            {steps.map((stepName, stepIndex) => (
              <li
                key={stepName}
                className={stepIndex < index ? 'done' : stepIndex === index ? 'on' : undefined}
                aria-current={stepIndex === index ? 'step' : undefined}
              >
                <span className="setup-dot" aria-hidden="true">
                  {stepIndex < index ? <Icon name="check" size={11} /> : stepIndex + 1}
                </span>
                <span className="setup-step-label">{STEP_LABELS[stepName]}</span>
              </li>
            ))}
          </ol>
          <div className="setup-meter" aria-hidden="true">
            <i key={step} style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
          </div>
          <span className="sr-only">
            Step {index + 1} of {steps.length}: {STEP_LABELS[step]}
          </span>
        </div>

        <div className="auth-head" key={step}>
          <h1>{heading}</h1>
          <p>{intro}</p>
        </div>

        <form onSubmit={submit} noValidate>
          {step === 'owner' && (
            <div className={stepClass} key="owner">
              <Field label="Your name">
                <Input
                  name="owner"
                  value={owner}
                  onChange={(event) => setOwner(event.target.value)}
                  placeholder="e.g. Sam Mokoena"
                  maxLength={60}
                  autoComplete="name"
                />
              </Field>
              <Field label="Phone">
                <Input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="082 000 0000"
                  autoComplete="tel"
                />
              </Field>
              <Note>
                Your phone shows on your pet’s ID card. You can add your home address later in
                Account.
              </Note>
            </div>
          )}

          {step === 'details' && (
            <div className={stepClass} key="details">
              <div className="setup-photo">
                <label className="setup-photo-pick">
                  <span className="av" aria-hidden="true">
                    {photo ? (
                      <img src={photo.data} alt="" decoding="async" />
                    ) : (
                      <PetIcon type={type} size={30} />
                    )}
                  </span>
                  <span className="setup-photo-badge" aria-hidden="true">
                    <Icon name="camera" size={14} />
                  </span>
                  <input type="file" accept="image/*" hidden onChange={choosePhoto} />
                  <span className="sr-only">{photo ? 'Replace pet photo' : 'Add pet photo'}</span>
                </label>
                <div className="setup-photo-copy">
                  <b>{photo ? 'Change photo' : 'Add a photo'}</b>
                  <span>
                    {photo
                      ? 'Tap the photo to choose another.'
                      : 'Optional. You can add or change it later.'}
                  </span>
                  {photo && (
                    <button
                      type="button"
                      className="link-btn setup-photo-remove"
                      onClick={() => setPhoto(null)}
                    >
                      Remove photo
                    </button>
                  )}
                </div>
              </div>

              <Field label="Pet’s name">
                <Input
                  name="name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    if (nameError) setNameError('')
                  }}
                  placeholder="e.g. Luna"
                  maxLength={40}
                  autoComplete="off"
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? 'setup-name-error' : undefined}
                />
              </Field>
              {nameError && (
                <p id="setup-name-error" className="auth-error" role="alert">
                  {nameError}
                </p>
              )}

              <div className="setup-group">
                <span className="pet-type-label">Pet type</span>
                <div className="pet-types setup-types" role="group" aria-label="Pet type">
                  {PET_TYPES.map((option) => {
                    const value: SetupType = option.value === 'cat' ? 'cat' : 'dog'
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={type === value}
                        onClick={() => setType(value)}
                      >
                        <PetIcon type={value} size={20} />
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 'basics' && (
            <div className={stepClass} key="basics">
              <Field label="Birthday">
                <Input
                  type="date"
                  name="birthday"
                  max={today()}
                  value={birthday}
                  onChange={(event) => setBirthday(event.target.value)}
                />
              </Field>
              <Field label="Gender">
                <select
                  name="gender"
                  value={gender}
                  onChange={(event) => setGender(event.target.value)}
                >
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
                  <BreedPicker
                    key={type}
                    name="breed"
                    defaultValue={savedBreed}
                    groups={breedChoices}
                    onChange={setBreed}
                  />
                ) : (
                  <Input
                    name="breed"
                    value={breed}
                    onChange={(event) => setBreed(event.target.value)}
                    placeholder="Labrador, Mixed…"
                    autoComplete="off"
                  />
                )}
              </Field>
              <Field label="Microchip no.">
                <Input
                  name="microchip"
                  value={microchip}
                  onChange={(event) => setMicrochip(event.target.value)}
                  placeholder="985113000123456"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={24}
                />
              </Field>
            </div>
          )}

          <div className="setup-actions">
            {index > 0 && (
              <Button type="button" variant="ghost" onClick={back}>
                Back
              </Button>
            )}
            <Button type="submit" className="setup-next">
              {step === 'basics' ? 'Save pet' : 'Next'}
            </Button>
          </div>
          {onCancel && (
            <Button type="button" variant="ghost" className="setup-cancel" onClick={onCancel}>
              Cancel setup
            </Button>
          )}
        </form>
      </div>
    </div>
  )
}
