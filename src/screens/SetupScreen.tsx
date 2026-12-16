import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { Logo } from '../components/ui/Logo'
import { PetIcon } from '../components/ui/PetIcon'
import { Note } from '../components/ui/Tag'
import { taskLook } from '../lib/careLog'
import { Icon } from '../lib/icons'
import { PET_TYPES, petTypeOf } from '../lib/petTypes'
import { readImage } from '../lib/file'
import { today } from '../lib/format'
import { usePet } from '../store/PetStore'
import type { FileData, WeekTask } from '../types'

type SetupType = 'dog' | 'cat'

const GENDERS = ['Female', 'Male']

const TASK_OPTIONS: Record<SetupType, { what: string; start: boolean }[]> = {
  dog: [
    { what: 'Morning walk', start: true },
    { what: 'Feed', start: true },
    { what: 'Fresh water', start: true },
    { what: 'Brush coat', start: false },
  ],
  cat: [
    { what: 'Feed', start: true },
    { what: 'Fresh water', start: true },
    { what: 'Clean litter', start: true },
    { what: 'Play time', start: false },
  ],
}

const defaultTasks = (type: SetupType): string[] =>
  TASK_OPTIONS[type].filter((option) => option.start).map((option) => option.what)

const STEP_NAMES = ['Details', 'Basics', 'Care'] as const

/** The weekday the weekly plan uses: 0 is Monday and 6 is Sunday. */
const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

type SetupScreenProps = {
  onDone: () => void
  /** Goes back to the first pet's profile. Only offered for an added pet. */
  onCancel?: () => void
}

/**
 * First-run pet setup: pet details, basics and home, then today's care tasks.
 * Saving opens the Activity dashboard with the chosen tasks ready to tap.
 */
export function SetupScreen({ onDone, onCancel }: SetupScreenProps) {
  const { state, update } = usePet()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState<'next' | 'back'>('next')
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
  const [phone, setPhone] = useState(state.acct.phone)
  const [street, setStreet] = useState(state.acct.address.street)
  const [suburb, setSuburb] = useState(state.acct.address.suburb)
  const [city, setCity] = useState(state.acct.address.city)
  const [province, setProvince] = useState(state.acct.address.province)
  const [postal, setPostal] = useState(state.acct.address.postal)
  const [selected, setSelected] = useState<string[] | null>(null)
  const [custom, setCustom] = useState<string[]>([])
  const [customName, setCustomName] = useState('')
  const [customError, setCustomError] = useState('')

  // Start with useful tasks ticked. A type change brings in that pet's list.
  useEffect(() => {
    if (step === 2 && selected === null) setSelected([...defaultTasks(type), ...custom])
  }, [step, selected, type, custom])

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  }, [step])

  const label = name.trim() || 'your pet'
  const options = [...TASK_OPTIONS[type].map((option) => option.what), ...custom]
  const chosen = selected ?? [...defaultTasks(type), ...custom]

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file)
    if (image) setPhoto(image)
  }

  const chooseType = (next: SetupType) => {
    if (next === type) return
    const keepCustom = custom.filter((what) => chosen.includes(what))
    setType(next)
    setSelected([...defaultTasks(next), ...keepCustom])
  }

  const toggleTask = (what: string) => {
    setSelected(
      chosen.includes(what) ? chosen.filter((item) => item !== what) : [...chosen, what],
    )
  }

  const toggleAllTasks = () => {
    setSelected(chosen.length === options.length ? [] : [...options])
  }

  const addCustom = () => {
    const what = customName.trim().replace(/\s+/g, ' ')
    if (what.length < 2) {
      setCustomError('Give the activity a name.')
      return
    }
    if (options.some((item) => item.toLowerCase() === what.toLowerCase())) {
      setCustomError('That activity is already in the list.')
      return
    }
    setCustomError('')
    setCustom([...custom, what])
    setSelected([...chosen, what])
    setCustomName('')
  }

  const removeCustom = (what: string) => {
    setCustom((items) => items.filter((item) => item !== what))
    setSelected(chosen.filter((item) => item !== what))
    if (customError) setCustomError('')
  }

  const goTo = (next: number) => {
    setDir(next < step ? 'back' : 'next')
    setStep(next)
  }

  const back = () => {
    setNameError('')
    goTo(Math.max(0, step - 1))
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (step === 0) {
      if (!name.trim()) {
        setNameError('Enter your pet’s name to continue.')
        return
      }
      setNameError('')
      goTo(1)
      return
    }
    if (step === 1) {
      goTo(2)
      return
    }

    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (!cleanName) {
      setNameError('Enter your pet’s name to continue.')
      setDir('back')
      setStep(0)
      return
    }

    const day = dayIndex(new Date())
    const kept = new Set(
      state.week
        .filter((task) => task.day === day)
        .map((task) => task.what.trim().toLowerCase()),
    )
    const picked = options.filter(
      (what) => chosen.includes(what) && !kept.has(what.toLowerCase()),
    )
    const base = Date.now()
    const tasks: WeekTask[] = picked.map((what, index) => ({
      id: base + index,
      day,
      what,
    }))

    update((draft) => {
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
      draft.acct.phone = phone.trim()
      draft.acct.address = {
        street: street.trim(),
        suburb: suburb.trim(),
        city: city.trim(),
        province: province.trim(),
        postal: postal.trim(),
      }
      if (tasks.length) draft.week = [...(draft.week ?? []), ...tasks]
    })
    onDone()
  }

  const heading =
    step === 0 ? 'Add your pet' : step === 1 ? 'A little about ' + label : 'Pick today’s care'
  const intro =
    step === 0
      ? 'Start with the name you call your pet.'
      : step === 1
        ? 'Add what you know now. You can change it later.'
        : 'Choose what you do for ' + label + ' today. These become one-tap buttons in Today’s log.'
  const stepClass = 'setup-step' + (dir === 'back' ? ' back' : '')

  return (
    <div className="auth setup">
      <div className="auth-panel setup-panel">
        <span className="auth-logo">
          <Logo height={28} />
        </span>

        <div className="setup-progress">
          <ol className="setup-steps" aria-label="Setup steps">
            {STEP_NAMES.map((stepName, index) => (
              <li
                key={stepName}
                className={index < step ? 'done' : index === step ? 'on' : undefined}
                aria-current={index === step ? 'step' : undefined}
              >
                <span className="setup-dot" aria-hidden="true">
                  {index < step ? <Icon name="check" size={11} /> : index + 1}
                </span>
                <span className="setup-step-label">{stepName}</span>
              </li>
            ))}
          </ol>
          <div className="setup-meter" aria-hidden="true">
            <i key={step} style={{ width: `${((step + 1) / STEP_NAMES.length) * 100}%` }} />
          </div>
          <span className="sr-only">
            Step {step + 1} of {STEP_NAMES.length}: {STEP_NAMES[step]}
          </span>
        </div>

        <div className="auth-head" key={step}>
          <h1>{heading}</h1>
          <p>{intro}</p>
        </div>

        <form onSubmit={submit} noValidate>
          {step === 0 && (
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
                        onClick={() => chooseType(value)}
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

          {step === 1 && (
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
                <Input
                  name="breed"
                  value={breed}
                  onChange={(event) => setBreed(event.target.value)}
                  placeholder="Labrador, Mixed…"
                  autoComplete="off"
                />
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

              <div className="setup-section">
                <span className="k with-ic">
                  <Icon name="home" size={12} /> Home and contact
                </span>
                <Note>Your phone and home show on {label}’s ID card.</Note>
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
                <Field label="Street address">
                  <Input
                    name="street"
                    value={street}
                    onChange={(event) => setStreet(event.target.value)}
                    placeholder="14 Elm Street"
                    autoComplete="address-line1"
                  />
                </Field>
                <Field label="Suburb">
                  <Input
                    name="suburb"
                    value={suburb}
                    onChange={(event) => setSuburb(event.target.value)}
                    placeholder="Bryanston"
                    autoComplete="address-line2"
                  />
                </Field>
                <Field label="City / town">
                  <Input
                    name="city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    placeholder="Johannesburg"
                    autoComplete="address-level2"
                  />
                </Field>
                <Field label="Province">
                  <Input
                    name="province"
                    value={province}
                    onChange={(event) => setProvince(event.target.value)}
                    placeholder="Gauteng"
                    autoComplete="address-level1"
                  />
                </Field>
                <Field label="Postal code">
                  <Input
                    name="postal"
                    value={postal}
                    onChange={(event) => setPostal(event.target.value)}
                    placeholder="2191"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={10}
                  />
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className={stepClass} key="tasks">
              <div className="setup-task-top">
                <span className="setup-task-count">
                  {chosen.length} of {options.length} chosen
                </span>
                <button type="button" className="link-btn setup-task-all" onClick={toggleAllTasks}>
                  {chosen.length === options.length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="setup-task-list" role="group" aria-label="Today’s care tasks">
                {options.map((what) => {
                  const checked = chosen.includes(what)
                  const look = taskLook(what)
                  const isCustom = custom.includes(what)
                  return (
                    <div
                      key={what}
                      className={
                        'setup-task' + (checked ? ' on' : '') + (isCustom ? ' is-custom' : '')
                      }
                    >
                      <label className="setup-task-main">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTask(what)}
                        />
                        <span
                          className={'setup-task-ic tone-' + look.tone}
                          aria-hidden="true"
                        >
                          <Icon name={look.icon} size={15} />
                        </span>
                        <span className="setup-task-what">{what}</span>
                      </label>
                      {isCustom && (
                        <button
                          type="button"
                          className="setup-task-del"
                          aria-label={'Remove ' + what}
                          onClick={() => removeCustom(what)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="setup-add">
                <Field label="Add your own activity">
                  <Input
                    name="custom-task"
                    value={customName}
                    onChange={(event) => {
                      setCustomName(event.target.value)
                      if (customError) setCustomError('')
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        addCustom()
                      }
                    }}
                    placeholder="e.g. Litter box, Evening play"
                    maxLength={32}
                    autoComplete="off"
                  />
                </Field>
                <Button type="button" variant="ghost" className="setup-add-btn" onClick={addCustom}>
                  Add
                </Button>
              </div>
              {customError && (
                <p className="auth-error" role="alert">
                  {customError}
                </p>
              )}
              <Note>
                {chosen.length
                  ? 'Tasks repeat each week. You can change them in the Weekly plan.'
                  : 'No tasks chosen. You can add them later in the Weekly plan.'}
              </Note>
            </div>
          )}

          <div className="setup-actions">
            {step > 0 && (
              <Button type="button" variant="ghost" onClick={back}>
                Back
              </Button>
            )}
            <Button type="submit" className="setup-next">
              {step === 2 ? 'Open Activity' : 'Next'}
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
