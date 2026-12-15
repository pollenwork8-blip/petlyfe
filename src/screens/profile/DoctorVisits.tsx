import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { FormActions } from '../../components/ui/FormCard'
import { ImageViewer } from '../../components/ui/ImageViewer'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { formFile, formText, readFile, readImage } from '../../lib/file'
import { fmt, today } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { useFileSrc } from '../../lib/useFileSrc'
import { usePet } from '../../store/PetStore'
import type { FileData, Visit } from '../../types'

/** The receipt opens on screen for a photo, and in a new tab for a PDF. */
export function VisitReceipt({ file }: { file: FileData }) {
  const src = useFileSrc(file)
  const [open, setOpen] = useState(false)

  if (!file) return <span className="note">No receipt saved</span>
  if (!src) return <span className="note">Opening…</span>

  if (file.type.startsWith('image/')) {
    return (
      <>
        <Button variant="ghost" type="button" onClick={() => setOpen(true)}>
          View receipt
        </Button>
        <ImageViewer src={open ? src : null} alt="Visit receipt" onClose={() => setOpen(false)} />
      </>
    )
  }

  return (
    <a className="btn ghost" href={src} target="_blank" rel="noreferrer" download={file.name}>
      Open receipt
    </a>
  )
}

/** Doctor visits for the pet on screen: the doctor, the reason and the receipt. */
export function DoctorVisits({ formOnly = false }: { formOnly?: boolean }) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const visits = [...state.visits].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const doctor = formText(data, 'doctor')
    const reason = formText(data, 'reason')
    if (!doctor && !reason) {
      notify('Add the doctor or the reason')
      return
    }

    const raw = formFile(data, 'file')
    let file: FileData = null
    if (raw) {
      if (raw.type.startsWith('image/')) {
        file = await readImage(raw, 1400)
      } else if (raw.type === 'application/pdf') {
        file = await readFile(raw)
      } else {
        notify('Choose a photo or a PDF for the receipt')
        return
      }
      if (!file) return
    }

    setBusy(true)
    update((draft) => {
      draft.visits.unshift({
        id: Date.now(),
        date: formText(data, 'date') || today(),
        doctor,
        reason,
        file,
      })
    })
    setBusy(false)
    form.reset()
    setAdding(false)
    notify('Visit saved')
  }

  const remove = (visit: Visit, index: number) => {
    update((draft) => {
      draft.visits = draft.visits.filter((item) => item.id !== visit.id)
    })
    notify('Visit deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.visits.splice(index, 0, visit)
        }),
    })
  }

  return (
    <>
      <Card>
        <div className="row">
          <b>Doctor visits</b>
          {!adding && (
            <Button variant="ghost" type="button" onClick={() => setAdding(true)}>
              Add visit
            </Button>
          )}
        </div>
        {!adding && visits.length === 0 && (
          <Note>No visits yet. Save the doctor, the reason and the receipt here.</Note>
        )}

        {adding && (
          <form onSubmit={add} style={{ marginTop: 8 }}>
            <div className="grid">
              <Field label="Date">
                <Input type="date" name="date" defaultValue={today()} />
              </Field>
              <Field label="Doctor">
                <Input name="doctor" placeholder="Dr Nkosi, Sunridge Vet" />
              </Field>
            </div>
            <Field label="Reason for the visit">
              <Textarea name="reason" rows={2} placeholder="Annual check-up and a skin rash" />
            </Field>
            <Field label="Receipt or invoice (photo or PDF)">
              <Input type="file" name="file" accept="image/*,application/pdf" />
            </Field>
            <FormActions onCancel={() => setAdding(false)}>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save visit'}
              </Button>
            </FormActions>
          </form>
        )}
      </Card>

      {!formOnly && visits.map((visit, index) => (
        <Card key={visit.id}>
          <div className="row">
            <b>{visit.doctor || 'Doctor visit'}</b>
            <Tag>{fmt(visit.date)}</Tag>
          </div>
          {visit.reason && <Note>{visit.reason}</Note>}
          <div className="row" style={{ marginTop: 8 }}>
            <VisitReceipt file={visit.file} />
            <Button
              variant="ghost"
              type="button"
              aria-label="Delete visit"
              onClick={() => remove(visit, index)}
            >
              <Icon name="trash" />
            </Button>
          </div>
        </Card>
      ))}
    </>
  )
}
