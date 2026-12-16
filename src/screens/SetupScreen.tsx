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
 * First-run pet setup: pet details, optional basics, then today's care tasks.
 * Saving opens the Activity dashboard with the chosen tasks ready to tap.
 */
export function SetupScreen({ onDone, onCancel }: SetupScreenProps) {
  const { state, update } = usePet()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(state.pet.name)
  const [nameError, setNameError] = useState('')
  const [type, setType] = useState<SetupType>(() =>
    petTypeOf(state.pet.emoji) === 'cat' ? 'cat' : 'dog',
  )
  const [photo, setPhoto] = useState<FileData>(state.pet.photo ?? null)
  const [birthday, setBirthday] = useState(state.pet.birthday)
  const [breed, setBreed] = useState(state.pet.breed ?? '')
  const [selected, setSelected] = useState<string[] | null>(null)

  // Start with useful tasks ticked. A type change brings in that pet's list.
  useEffect(() => {
    if (step === 2 && selected === null) setSelected(defaultTasks(type))
  }, [step, selected, type])

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' })
  }, [step])

  const label = name.trim() || 'your pet'
  const chosen = selected ?? defaultTasks(type)

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file)
    if (image) setPhoto(image)
  }

  const chooseType = (next: SetupType) => {
    if (next === type) return
    setType(next)
    setSelected(null)
  }

  const toggleTask = (what: string) => {
    const current = selected ?? defaultTasks(type)
    setSelected(
      current.includes(what) ? current.filter((item) => item !== what) : [...current, what],
    )
  }

  const toggleAllTasks = () => {
    const all = TASK_OPTIONS[type].map((option) => option.what)
    setSelected(chosen.length === all.length ? [] : all)
  }

  const back = () => {
    setNameError('')
    setStep((current) => Math.max(0, current - 1))
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (step === 0) {
      if (!name.trim()) {
        setNameError('Enter your pet’s name to continue.')
        return
      }
      setNameError('')
      setStep(1)
      return
    }
    if (step === 1) {
      setStep(2)
      return
    }

    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (!cleanName) {
      setStep(0)
      setNameError('Enter your pet’s name to continue.')
      return
    }

    const day = dayIndex(new Date())
    const kept = new Set(
      state.week
        .filter((task) => task.day === day)
        .map((task) => task.what.trim().toLowerCase()),
    )
    const picked = TASK_OPTIONS[type]
      .map((option) => option.what)
      .filter((what) => chosen.includes(what) && !kept.has(what.toLowerCase()))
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
        breed: breed.trim(),
        photo,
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
        ? 'Both fields are optional. Add what you know.'
        : 'Choose what you do for ' + label + ' today. These become one-tap buttons in Today’s log.'

  return (
    <div className="auth setup">
      <div className="auth-panel setup-panel">
        <span className="auth-logo">
          <Logo height={28} />
        </span>

        <div className="setup-progress">
          <span>{`Step ${step + 1} of 3 · ${STEP_NAMES[step]}`}</span>
          <div className="setup-bars" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <i key={index} className={index <= step ? 'on' : undefined} />
            ))}
          </div>
        </div>

        <div className="auth-head" key={step}>
          <h1>{heading}</h1>
          <p>{intro}</p>
        </div>

        <form onSubmit={submit} noValidate>
          {step === 0 && (
            <div className="setup-step" key="details">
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
            <div className="setup-step" key="basics">
              <Field label="Birthday">
                <Input
                  type="date"
                  name="birthday"
                  max={today()}
                  value={birthday}
                  onChange={(event) => setBirthday(event.target.value)}
                />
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
              <Note>You can add or change these later on the profile.</Note>
            </div>
          )}

          {step === 2 && (
            <div className="setup-step" key="tasks">
              <div className="setup-task-top">
                <span className="setup-task-count">
                  {chosen.length} of {TASK_OPTIONS[type].length} chosen
                </span>
                <button type="button" className="link-btn setup-task-all" onClick={toggleAllTasks}>
                  {chosen.length === TASK_OPTIONS[type].length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="setup-task-list" role="group" aria-label="Today’s care tasks">
                {TASK_OPTIONS[type].map((option) => {
                  const checked = chosen.includes(option.what)
                  const look = taskLook(option.what)
                  return (
                    <label key={option.what} className={checked ? 'setup-task on' : 'setup-task'}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTask(option.what)}
                      />
                      <span
                        className={'setup-task-ic tone-' + look.tone}
                        aria-hidden="true"
                      >
                        <Icon name={look.icon} size={15} />
                      </span>
                      <span className="setup-task-what">{option.what}</span>
                    </label>
                  )
                })}
              </div>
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
