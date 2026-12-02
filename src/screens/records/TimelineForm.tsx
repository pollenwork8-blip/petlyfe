import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { FormActions, FormCard } from '../../components/ui/FormCard'
import { Field, Input, Select } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { formFile, formText, readFile } from '../../lib/file'
import { usePet } from '../../store/PetStore'

const RECORD_TYPES = ['Vaccine', 'Rabies', 'Deworming', 'Tick/flea', 'Vet visit', 'Medication']

export function TimelineForm() {
  const { update } = usePet()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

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
    const file = await readFile(formFile(data, 'file'))
    update((draft) => {
      draft.rec.push({
        id: Date.now(),
        type: formText(data, 'type'),
        date,
        next: formText(data, 'next'),
        batch: formText(data, 'batch'),
        wt: formText(data, 'wt'),
        notes: formText(data, 'notes'),
        file,
      })
    })
    form.reset()
    setBusy(false)
    setOpen(false)
    notify('Added to the timeline')
  }

  return (
    <FormCard
      title="Scan a booklet or receipt"
      action="+ Add record"
      open={open}
      onOpen={() => setOpen(true)}
    >
      <form onSubmit={submit}>
        <p className="note" style={{ margin: '6px 0 0' }}>
          Snap a photo and type in the details. Automatic text reading needs an AI service this demo
          doesn’t have.
        </p>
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
            <Input name="batch" />
          </Field>
          <Field label="Weight (kg)">
            <Input name="wt" type="number" step="0.1" />
          </Field>
        </div>
        <Field label="Medication / notes">
          <Input name="notes" />
        </Field>
        <Field label="Photo">
          <Input type="file" name="file" accept="image/*" />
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
