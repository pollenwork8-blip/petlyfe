import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormActions, FormCard } from '../../components/ui/FormCard'
import { Field, Input, Select } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { formText, readImage } from '../../lib/file'
import { usePet } from '../../store/PetStore'
import type { FileData } from '../../types'

const RECORD_TYPES = ['Vaccine', 'Rabies', 'Deworming', 'Tick/flea', 'Vet visit', 'Medication']

export function TimelineForm({ openRequest = 0 }: { openRequest?: number }) {
  const { update } = usePet()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [photo, setPhoto] = useState<FileData>(null)

  // Another screen can ask the form to open, e.g. from an empty state.
  useEffect(() => {
    if (openRequest > 0) setOpen(true)
  }, [openRequest])

  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const image = await readImage(event.target.files?.[0], 1200)
    if (image) setPhoto(image)
    event.target.value = ''
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const date = formText(data, 'date')
    if (!date) {
      const dateInput = form.elements.namedItem('date')
      if (dateInput instanceof HTMLInputElement) dateInput.focus()
      notify('Pick the date of the visit')
      return
    }

    setBusy(true)
    update((draft) => {
      draft.rec.push({
        id: Date.now(),
        type: formText(data, 'type'),
        date,
        next: formText(data, 'next'),
        batch: formText(data, 'batch'),
        wt: formText(data, 'wt'),
        notes: formText(data, 'notes'),
        file: photo,
      })
    })
    form.reset()
    setPhoto(null)
    setBusy(false)
    setOpen(false)
    notify('Added to the timeline')
  }

  return (
    <FormCard
      id="add-record"
      title="Add a record"
      action="+ Add record"
      open={open}
      onOpen={() => setOpen(true)}
    >
      <form onSubmit={submit}>
        <Field label="Type">
          <Select name="type" options={RECORD_TYPES} />
        </Field>
        <div className="grid">
          <Field label="Date">
            <Input type="date" name="date" />
          </Field>
          <Field label="Next due">
            <Input type="date" name="next" />
          </Field>
          <Field label="Batch no.">
            <Input name="batch" placeholder="e.g. A1234" autoComplete="off" />
          </Field>
          <Field label="Weight (kg)">
            <Input name="wt" type="number" step="0.1" inputMode="decimal" placeholder="0.0" />
          </Field>
        </div>
        <Field label="Medication / notes">
          <Input name="notes" placeholder="e.g. Annual booster, no side effects" />
        </Field>
        <Field label="Photo">
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              alignItems: 'center',
              marginTop: 6,
            }}
          >
            {photo && (
              <img src={photo.data} alt="Record photo" className="record-thumb" />
            )}
            <label className="file-btn">
              Take a photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={pickPhoto}
              />
            </label>
            <label className="file-btn">
              Choose photo
              <input type="file" accept="image/*" hidden onChange={pickPhoto} />
            </label>
            {photo && (
              <Button type="button" variant="ghost" onClick={() => setPhoto(null)}>
                Remove
              </Button>
            )}
          </div>
        </Field>
        <FormActions onCancel={() => setOpen(false)}>
          <Button type="submit" disabled={busy}>
            {busy ? 'Adding…' : 'Add to timeline'}
          </Button>
        </FormActions>
      </form>
    </FormCard>
  )
}
