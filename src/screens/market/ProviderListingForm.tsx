import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Note } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { formFile, formText, readImage } from '../../lib/file'
import { uploadDocument, uploadImage } from '../../lib/fileStore'
import { today } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { saveListing } from '../../lib/market'
import { usePet } from '../../store/PetStore'
import type { FileData, MarketListing } from '../../types'

const INSURANCE = ['Select…', 'Insured', 'Insurance in progress', 'Not insured']
const MAX_PROOF = 700_000
const MAX_PHOTO = 4_500_000
const MAX_PHOTOS = 4
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const STEPS = [
  {
    id: 'Business',
    hint: 'Who you are, and how PetLyfe can reach you about this application.',
  },
  {
    id: 'Service',
    hint: 'What you offer, where you travel, and how you look after nervous pets.',
  },
  {
    id: 'Photos',
    hint: 'A logo, a cover photo and a few featured photos help owners choose you. All optional.',
  },
]

type Props = {
  place: string
  /** A declined application, so a second try opens filled in, photos included. */
  previous?: MarketListing
  onCancel: () => void
  onSubmitted: () => void
}

/**
 * Onboarding for a mobile groomer who wants a Market listing, split into three
 * steps so the application does not arrive as one long form. The details and
 * photos are kept on this device in the approval queue until PetLyfe reviews them.
 */
export function ProviderListingForm({ place, previous, onCancel, onSubmitted }: Props) {
  const { state, session, update } = usePet()
  const { notify } = useToast()
  const formRef = useRef<HTMLFormElement>(null)
  const [step, setStep] = useState(0)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [logo, setLogo] = useState<FileData>(previous?.logo ?? null)
  const [cover, setCover] = useState<FileData>(previous?.cover ?? null)
  const [gallery, setGallery] = useState<FileData[]>(previous?.gallery ?? [])

  // Each step starts at the top of the form, so the new fields are in view.
  useEffect(() => {
    const card = formRef.current?.closest('.market-form')
    if (!card) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  }, [step])

  /** The first problem on a step, or null when it can be left. */
  const checkStep = (index: number): string | null => {
    const form = formRef.current
    if (!form) return null
    const data = new FormData(form)
    if (index === 0) {
      if (!formText(data, 'business')) return 'Add your business name'
      if (!formText(data, 'owner')) return 'Add your name'
      if (!formText(data, 'phone')) return 'Add a mobile number'
      if (!EMAIL.test(formText(data, 'email'))) {
        return 'Add an email address PetLyfe can reply to'
      }
    }
    if (index === 1) {
      if (!formText(data, 'areas')) return 'Add the areas you travel to'
      if (formText(data, 'insurance') === INSURANCE[0]) return 'Choose whether you are insured'
      if (!formText(data, 'qualification')) return 'Add your grooming qualification'
      if (!formText(data, 'about')) return 'Say how you look after nervous pets'
    }
    return null
  }

  /** Reads one photo at a reduced size, or explains why it was not taken. */
  const takePhoto = async (file: File | undefined, max: number): Promise<FileData> => {
    if (!file) return null
    if (!file.type.startsWith('image/')) {
      notify('Choose a photo, not another kind of file')
      return null
    }
    if (file.size > MAX_PHOTO) {
      notify('Keep each photo under 4.5 MB')
      return null
    }
    setBusy(true)
    const image = await readImage(file, max)
    setBusy(false)
    return image
  }

  const choose = async (
    event: ChangeEvent<HTMLInputElement>,
    max: number,
    keep: (image: FileData) => void,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    const image = await takePhoto(file, max)
    if (image) keep(image)
  }

  const choosePhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const room = MAX_PHOTOS - gallery.length
    if (room <= 0) {
      notify(`You already added ${MAX_PHOTOS} featured photos`)
      return
    }
    if (files.length > room) notify(`Only the first ${room} photos were added`)
    const added: FileData[] = []
    for (const file of files.slice(0, room)) {
      const image = await takePhoto(file, 620)
      if (image) added.push(image)
    }
    if (added.length) {
      setGallery((photos) => [...photos, ...added].slice(0, MAX_PHOTOS))
    }
  }

  const next = () => {
    const issue = checkStep(step)
    if (issue) {
      setProblem(issue)
      notify(issue)
      return
    }
    setProblem('')
    setStep((current) => Math.min(STEPS.length - 1, current + 1))
  }

  const back = () => {
    setProblem('')
    setStep((current) => Math.max(0, current - 1))
  }

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // Enter in a field moves to the next step instead of sending early.
    if (step < STEPS.length - 1) {
      next()
      return
    }
    const first = checkStep(0)
    const issue = first ?? checkStep(1)
    if (issue) {
      setProblem(issue)
      notify(issue)
      setStep(first ? 0 : 1)
      return
    }

    const form = event.currentTarget
    const data = new FormData(form)
    if (!data.get('consent')) {
      const consent = 'Tick the box to confirm the details are correct.'
      setProblem(consent)
      notify(consent)
      return
    }
    setProblem('')

    const raw = formFile(data, 'proof')
    let proof = previous?.proof ?? null
    if (raw) {
      if (!raw.type.startsWith('image/') && raw.type !== 'application/pdf') {
        setProblem('Proof must be an image or a PDF')
        notify('Proof must be an image or a PDF')
        return
      }
      if (raw.size > MAX_PROOF) {
        setProblem('Keep proof under 700 KB')
        notify('Keep proof under 700 KB')
        return
      }
    }

    setBusy(true)
    // Photos go to the shared store first. A listing that points at a file only
    // this device holds would show a broken picture on the next phone.
    const [sentLogo, sentCover, sentProof] = await Promise.all([
      logo?.data.startsWith('data:') ? uploadImage(logo.data, logo.name || 'logo.jpg') : logo,
      cover?.data.startsWith('data:') ? uploadImage(cover.data, cover.name || 'cover.jpg') : cover,
      raw ? uploadDocument(raw) : proof,
    ])
    const sentGallery: FileData[] = []
    for (const photo of gallery) {
      if (!photo?.data) continue
      const sent = photo.data.startsWith('data:')
        ? await uploadImage(photo.data, photo.name || 'photo.jpg')
        : photo
      if (sent) sentGallery.push(sent)
    }
    if (
      (logo && !sentLogo) ||
      (cover && !sentCover) ||
      (raw && !sentProof) ||
      sentGallery.length !== gallery.length
    ) {
      setBusy(false)
      setProblem('Could not upload the files. Check your connection and try again.')
      notify('Could not upload the files. Check your connection and try again.')
      return
    }

    const listing: MarketListing = {
      id: previous?.id ?? Date.now(),
      business: formText(data, 'business'),
      owner: formText(data, 'owner'),
      phone: formText(data, 'phone'),
      email: formText(data, 'email'),
      areas: formText(data, 'areas'),
      services: formText(data, 'services'),
      experience: formText(data, 'experience'),
      insurance: formText(data, 'insurance'),
      qualification: formText(data, 'qualification'),
      vehicle: formText(data, 'vehicle'),
      about: formText(data, 'about'),
      logo: sentLogo,
      cover: sentCover,
      gallery: sentGallery,
      // A private file is named by its path, not by a link that will expire.
      proof: sentProof
        ? { name: sentProof.name, type: sentProof.type, data: '', path: sentProof.path }
        : null,
      submittedBy: previous?.submittedBy ?? session ?? state.acct.email,
      submitted: today(),
      status: 'pending',
    }

    const saved = await saveListing(listing)
    if (!saved) {
      setBusy(false)
      setProblem('Could not send the listing. Check your connection and try again.')
      notify('Could not send the listing. Check your connection and try again.')
      return
    }

    // The copy on this device opens the screen at once; the database is the
    // copy that every other phone and the admin console reads.
    update((draft) => {
      const at = previous
        ? draft.listings.findIndex((entry) => entry.id === previous.id)
        : -1
      if (at === -1) draft.listings.unshift(listing)
      else draft.listings[at] = listing
    })
    setBusy(false)
    setLogo(null)
    setCover(null)
    setGallery([])
    setProblem('')
    setStep(0)
    form.reset()
    notify(previous ? 'Listing sent again for approval' : 'Listing sent to PetLyfe for approval')
    onSubmitted()
  }

  return (
    <Card className="market-form">
      <b>{previous ? 'Update your application' : 'List your business'}</b>
      {previous?.declineReason && (
        <div className="market-decline">
          <b>Why PetLyfe declined this</b>
          <span>{previous.declineReason}</span>
        </div>
      )}
      <div className="market-steps">
        {STEPS.map((entry, index) => (
          <span
            key={entry.id}
            className={
              'market-step' + (index === step ? ' on' : index < step ? ' done' : '')
            }
            aria-current={index === step ? 'step' : undefined}
          >
            <span className="market-step-dot" aria-hidden="true">
              {index < step ? '✓' : index + 1}
            </span>
            {entry.id}
          </span>
        ))}
      </div>
      <Note>{STEPS[step].hint}</Note>

      <form
        onSubmit={send}
        ref={formRef}
        onInput={() => {
          if (problem) setProblem('')
        }}
      >
        <div className="market-step-panel" hidden={step !== 0}>
          <div className="market-upload">
            {logo?.data && (
              <img className="market-upload-thumb" src={logo.data} alt="Your logo" />
            )}
            <div className="market-upload-body">
              <Field label="Business logo">
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(event) => choose(event, 240, setLogo)}
                />
              </Field>
              <Note>
                {logo
                  ? 'Logo saved. Choose another to replace it.'
                  : 'A square logo works best. It appears on your Market card.'}
              </Note>
            </div>
          </div>
          <Field label="Business name">
            <Input
              name="business"
              defaultValue={previous?.business}
              placeholder="Paws & Polish Mobile Grooming"
              autoComplete="organization"
            />
          </Field>
          <Field label="Your name">
            <Input
              name="owner"
              defaultValue={previous?.owner}
              placeholder="Thandi Mokoena"
              autoComplete="name"
            />
          </Field>
          <div className="grid">
            <Field label="Mobile number">
              <Input
                name="phone"
                type="tel"
                inputMode="tel"
                defaultValue={previous?.phone}
                placeholder="082 000 0000"
                autoComplete="tel"
              />
            </Field>
            <Field label="Email">
              <Input
                name="email"
                type="email"
                inputMode="email"
                defaultValue={previous?.email}
                placeholder="you@business.co.za"
                autoComplete="email"
              />
            </Field>
          </div>
        </div>

        <div className="market-step-panel" hidden={step !== 1}>
          <Field label="Areas you travel to">
            <Input
              name="areas"
              defaultValue={previous?.areas || place}
              placeholder="Rosebank, Sandton, Bryanston"
            />
          </Field>
          <Field label="Services you offer">
            <Input
              name="services"
              defaultValue={previous?.services}
              placeholder="Full groom, bath and brush, nail trim"
            />
          </Field>
          <div className="grid">
            <Field label="Years grooming">
              <Input
                name="experience"
                inputMode="numeric"
                defaultValue={previous?.experience}
                placeholder="6"
              />
            </Field>
            <Field label="Insurance">
              <Select
                name="insurance"
                options={INSURANCE}
                defaultValue={previous?.insurance || INSURANCE[0]}
              />
            </Field>
          </div>
          <Field label="Grooming qualification">
            <Input
              name="qualification"
              defaultValue={previous?.qualification}
              placeholder="City & Guilds Level 3, 2019"
            />
          </Field>
          <Field label="Van and equipment">
            <Input
              name="vehicle"
              defaultValue={previous?.vehicle}
              placeholder="Air-conditioned van, heated water, dryer"
            />
          </Field>
          <Field label="How you look after nervous pets">
            <Textarea
              name="about"
              defaultValue={previous?.about}
              placeholder="What you bring, how you settle a nervous pet, how long a groom takes."
            />
          </Field>
        </div>

        <div className="market-step-panel" hidden={step !== 2}>
          <Field label="Cover photo">
            <Input
              type="file"
              accept="image/*"
              onChange={(event) => choose(event, 1000, setCover)}
            />
          </Field>
          {cover?.data && (
            <img className="market-cover-preview" src={cover.data} alt="Your cover photo" />
          )}

          <Field label={`Featured photos (up to ${MAX_PHOTOS})`}>
            <Input type="file" accept="image/*" multiple onChange={choosePhotos} />
          </Field>
          {gallery.length > 0 && (
            <div className="market-gallery-edit">
              {gallery.map((image, index) => (
                <div className="market-gallery-thumb" key={index}>
                  {image?.data && <img src={image.data} alt={`Photo ${index + 1}`} />}
                  <button
                    type="button"
                    className="market-gallery-x"
                    aria-label={`Remove photo ${index + 1}`}
                    onClick={() =>
                      setGallery((photos) => photos.filter((_, i) => i !== index))
                    }
                  >
                    <Icon name="trash" size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <Note>
            {gallery.length
              ? `${gallery.length} of ${MAX_PHOTOS} added.`
              : 'Photos of your work, your van or happy clients.'}
          </Note>

          <Field label="Proof of qualification or insurance (optional)">
            <Input type="file" name="proof" accept="image/*,application/pdf" />
          </Field>
          <Note>
            {previous?.proof?.name
              ? `${previous.proof.name} is still saved. Choose a file only to replace it.`
              : 'Images are compressed. PDFs must be under 700 KB.'}
          </Note>

          <label className="market-consent">
            <input type="checkbox" name="consent" />
            <span>
              I own this business, or I am allowed to list it. The details are correct, and
              PetLyfe may contact me about this application.
            </span>
          </label>
        </div>

        {problem && (
          <p className="auth-error market-form-error" role="alert">
            {problem}
          </p>
        )}
        <div className="row market-step-nav">
          {step === 0 ? (
            <Button variant="ghost" type="button" onClick={onCancel}>
              Cancel
            </Button>
          ) : (
            <Button variant="ghost" type="button" onClick={back}>
              Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            // A key keeps this button separate from the submit button, so the
            // tap that opens the last step cannot also submit the form.
            <Button key="step-next" type="button" onClick={next} disabled={busy}>
              Continue
            </Button>
          ) : (
            <Button key="step-send" type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send for approval'}
            </Button>
          )}
        </div>
      </form>
    </Card>
  )
}
