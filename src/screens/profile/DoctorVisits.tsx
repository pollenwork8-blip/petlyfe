import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { FormActions } from '../../components/ui/FormCard'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { formFile, formText, readFile, readImage } from '../../lib/file'
import { fmt, rand, today } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { useFileSrc } from '../../lib/useFileSrc'
import { usePet } from '../../store/PetStore'
import type { FileData, Visit } from '../../types'

/** Opens the receipt: a photo in the receipt sheet, a PDF in a new tab. */
export function VisitReceipt({ file, onView }: { file: FileData; onView: () => void }) {
  const src = useFileSrc(file)

  if (!file) return <span className="note">No receipt saved</span>

  if (file.type.startsWith('image/')) {
    return (
      <Button variant="ghost" type="button" onClick={onView}>
        View receipt
      </Button>
    )
  }

  if (!src) return <span className="note">Opening…</span>

  return (
    <a className="btn ghost" href={src} target="_blank" rel="noreferrer" download={file.name}>
      Open receipt
    </a>
  )
}

/** Reads the amount paid. A blank field means the owner has not added it yet. */
function readAmount(raw: string): { ok: true; amt?: number } | { ok: false } {
  const clean = raw.trim().replace(',', '.')
  if (!clean) return { ok: true }
  const value = Number(clean)
  if (!Number.isFinite(value) || value <= 0) return { ok: false }
  return { ok: true, amt: Math.round(value * 100) / 100 }
}

/**
 * Shows one receipt large, with the amount, date and transaction name. Saving
 * writes them on the visit, so the amount shows in Budget as a Vet expense.
 */
export function ReceiptSheet({
  visit,
  onClose,
  onSaved,
}: {
  visit: Visit
  onClose: () => void
  onSaved?: (date: string) => void
}) {
  const { update } = usePet()
  const { notify } = useToast()
  const src = useFileSrc(visit.file)
  const [amount, setAmount] = useState(visit.amt ? String(visit.amt) : '')
  const [date, setDate] = useState(visit.date || today())
  const [name, setName] = useState(visit.doctor || visit.reason || 'Vet visit')
  const [busy, setBusy] = useState(false)
  const parsed = readAmount(amount)
  const image = Boolean(visit.file && visit.file.type.startsWith('image/'))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!parsed.ok || parsed.amt === undefined) {
      notify('Enter an amount above zero')
      return
    }
    const cleanName = name.trim() || 'Vet visit'
    const cleanDate = date || visit.date || today()
    setBusy(true)
    update((draft) => {
      const item = draft.visits.find((entry) => entry.id === visit.id)
      if (!item) return
      item.amt = parsed.amt
      item.date = cleanDate
      item.doctor = cleanName
    })
    setBusy(false)
    notify(rand(parsed.amt) + ' added to expenses')
    if (onSaved) onSaved(cleanDate)
    else onClose()
  }

  return (
    <div
      className="sheet receipt-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Receipt"
      onClick={onClose}
    >
      <div className="sheet-card receipt-sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="receipt-head">
          <b>Receipt</b>
          <button
            type="button"
            className="receipt-x"
            aria-label="Close receipt"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {!visit.file ? (
          <Note>No receipt saved for this visit.</Note>
        ) : image ? (
          src ? (
            <img className="receipt-img" src={src} alt="Visit receipt" />
          ) : (
            <Note>Opening receipt…</Note>
          )
        ) : src ? (
          <a
            className="receipt-pdf"
            href={src}
            target="_blank"
            rel="noreferrer"
            download={visit.file.name}
          >
            Open receipt ({visit.file.name})
          </a>
        ) : (
          <Note>Opening receipt…</Note>
        )}
        <form onSubmit={save} style={{ marginTop: 10 }}>
          <div className="grid">
            <Field label="Amount (R)">
              <Input
                name="amount"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </Field>
            <Field label="Date">
              <Input
                name="date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Transaction name">
            <Input
              name="name"
              value={name}
              placeholder="Vet visit"
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Note>The amount is saved as a Vet expense in Budget with this date and name.</Note>
          <FormActions onCancel={onClose}>
            <Button type="submit" disabled={busy || !parsed.ok || parsed.amt === undefined}>
              {busy ? 'Saving…' : 'Save to expenses'}
            </Button>
          </FormActions>
        </form>
      </div>
    </div>
  )
}

/** Reads a receipt as a photo or a PDF, with the same checks on add and edit. */
async function readReceipt(
  raw: File | null,
): Promise<{ file: FileData; error?: undefined } | { file?: undefined; error: string }> {
  if (!raw) return { file: null }
  if (raw.type.startsWith('image/')) {
    const file = await readImage(raw, 1400)
    return file ? { file } : { error: 'Could not save that photo. Try another one.' }
  }
  if (raw.type === 'application/pdf') {
    const file = await readFile(raw)
    return file ? { file } : { error: 'Could not save that PDF. Try another one.' }
  }
  return { error: 'Choose a photo or a PDF for the receipt' }
}

/**
 * One doctor visit: the doctor, the reason, the amount paid and the receipt.
 * Edit opens the same fields, so an owner can add an amount or a receipt later.
 */
export function VisitCard({ visit, onDelete }: { visit: Visit; onDelete?: () => void }) {
  const { update } = usePet()
  const { notify } = useToast()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const doctor = formText(data, 'doctor')
    const reason = formText(data, 'reason')
    if (!doctor && !reason) {
      notify('Add the doctor or the reason')
      return
    }
    const amount = readAmount(formText(data, 'amount'))
    if (!amount.ok) {
      notify('Enter an amount above zero, or leave it blank')
      return
    }
    const raw = formFile(data, 'file')
    let nextFile = visit.file
    if (raw) {
      const receipt = await readReceipt(raw)
      if (receipt.error) {
        notify(receipt.error)
        return
      }
      nextFile = receipt.file ?? null
    }

    setBusy(true)
    const date = formText(data, 'date') || visit.date || today()
    update((draft) => {
      const item = draft.visits.find((entry) => entry.id === visit.id)
      if (!item) return
      item.date = date
      item.doctor = doctor
      item.reason = reason
      if (amount.amt === undefined) delete item.amt
      else item.amt = amount.amt
      item.file = nextFile
    })
    setBusy(false)
    setEditing(false)
    notify('Visit updated')
  }

  if (editing) {
    return (
      <Card id={'visit-' + visit.id} className="visit-card">
        <form onSubmit={save}>
          <div className="k">Edit doctor visit</div>
          <div className="grid" style={{ marginTop: 8 }}>
            <Field label="Date">
              <Input type="date" name="date" defaultValue={visit.date || today()} />
            </Field>
            <Field label="Doctor">
              <Input name="doctor" defaultValue={visit.doctor} placeholder="Dr Nkosi, Sunridge Vet" />
            </Field>
          </div>
          <Field label="Reason for the visit">
            <Textarea
              name="reason"
              rows={2}
              defaultValue={visit.reason}
              placeholder="Annual check-up and a skin rash"
            />
          </Field>
          <Field label="Amount paid (R)">
            <Input
              name="amount"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              placeholder="Optional"
              defaultValue={visit.amt ? String(visit.amt) : ''}
            />
          </Field>
          <Field label="Receipt or invoice (photo or PDF)">
            <Input type="file" name="file" accept="image/*,application/pdf" />
            {visit.file && (
              <Note>A receipt is saved. Choose a new file to replace it.</Note>
            )}
          </Field>
          <FormActions onCancel={() => setEditing(false)}>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </FormActions>
        </form>
      </Card>
    )
  }

  return (
    <Card id={'visit-' + visit.id} className="visit-card">
      <div className="row">
        <b>{visit.doctor || 'Doctor visit'}</b>
        <Tag>{fmt(visit.date)}</Tag>
      </div>
      <div className="visit-info">
        {visit.reason && <Note>{visit.reason}</Note>}
        {visit.amt ? (
          <div className="visit-amt">
            <span>Amount paid</span>
            <b>{rand(visit.amt)}</b>
          </div>
        ) : (
          <Note>No amount paid added yet.</Note>
        )}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <VisitReceipt file={visit.file} onView={() => setReceiptOpen(true)} />
        <span className="visit-actions">
          <Button variant="ghost" type="button" onClick={() => setEditing(true)}>
            Edit
          </Button>
          {onDelete && (
            <Button variant="ghost" type="button" aria-label="Delete visit" onClick={onDelete}>
              <Icon name="trash" />
            </Button>
          )}
        </span>
      </div>
      {receiptOpen && (
        <ReceiptSheet key={visit.id} visit={visit} onClose={() => setReceiptOpen(false)} />
      )}
    </Card>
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
    const amount = readAmount(formText(data, 'amount'))
    if (!amount.ok) {
      notify('Enter an amount above zero, or leave it blank')
      return
    }

    const raw = formFile(data, 'file')
    let file: FileData = null
    if (raw) {
      const receipt = await readReceipt(raw)
      if (receipt.error) {
        notify(receipt.error)
        return
      }
      file = receipt.file ?? null
    }

    setBusy(true)
    update((draft) => {
      draft.visits.unshift({
        id: Date.now(),
        date: formText(data, 'date') || today(),
        doctor,
        reason,
        amt: amount.amt,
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
            <Field label="Amount paid (R)">
              <Input
                name="amount"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="Optional — add it now or later"
              />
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

      {!formOnly &&
        visits.map((visit, index) => (
          <VisitCard key={visit.id} visit={visit} onDelete={() => remove(visit, index)} />
        ))}
    </>
  )
}
