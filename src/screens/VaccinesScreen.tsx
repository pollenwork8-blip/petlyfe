import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input, Select } from '../components/ui/Field'
import { FormActions } from '../components/ui/FormCard'
import { ImageViewer } from '../components/ui/ImageViewer'
import { Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { ShareWhatsApp } from '../components/ui/ShareWhatsApp'
import { formText, readFile, readImage } from '../lib/file'
import { dleft, fmt, today } from '../lib/format'
import { Icon } from '../lib/icons'
import { petName } from '../lib/pet'
import { vaxDoneKey } from '../lib/records'
import { usePet } from '../store/PetStore'
import type { FileData, Vax } from '../types'

const VAX_TYPES = ['Vaccine', 'Rabies', 'DHPP', 'Bordetella', 'Deworming']

/** Tags read as a timeline, not a yes/no: overdue first, then soon, then fine. */
function dueTag(next: string) {
  const days = dleft(next)
  if (days < 0) return <Tag warn>{Math.abs(days)} days overdue</Tag>
  if (days === 0) return <Tag>Due today</Tag>
  if (days <= 30) return <Tag>Due in {days} days</Tag>
  return <Tag>Up to date</Tag>
}

export function VaccinesScreen() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [adding, setAdding] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  // The attachment for the record being added — a file pick or a camera photo.
  const [attachment, setAttachment] = useState<Vax['file']>(null)
  const hiddenRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const cameraAttachRef = useRef<HTMLInputElement>(null)
  const targetRef = useRef<number | null>(null)
  // Soonest due first; name breaks ties so the list never reshuffles.
  const sortedVax = [...state.vax].sort(
    (a, b) =>
      (a.next || '9999-12-31').localeCompare(b.next || '9999-12-31') ||
      a.name.localeCompare(b.name),
  )

  const storeFile = (data: FileData) => {
    const id = targetRef.current
    update((draft) => {
      const record = draft.vax.find((item) => item.id === id)
      if (record) record.file = data
    })
    notify('File attached')
  }

  /** Read a picked image or PDF, shrinking images so phone photos fit storage. */
  const readAttachment = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!picked) return null
    return picked.type.startsWith('image/')
      ? await readImage(picked, 1600)
      : await readFile(picked)
  }

  const addAttachment = async (event: ChangeEvent<HTMLInputElement>) => {
    const data = await readAttachment(event)
    if (data) setAttachment(data)
  }

  const attachFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const data = await readAttachment(event)
    if (data) storeFile(data)
  }

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = formText(data, 'name')
    if (!name) {
      notify('Choose a vaccine first')
      return
    }
    update((draft) => {
      draft.vax.push({
        id: Date.now(),
        name,
        date: formText(data, 'date'),
        next: formText(data, 'next'),
        file: attachment,
      })
    })
    setAttachment(null)
    setAdding(false)
    notify('Vaccination added')
  }

  const name = petName(state.pet)

  /** One vaccine reminder as plain text, ready to send on WhatsApp. */
  const shareVax = (vax: Vax, done: boolean) => {
    if (vax.next) {
      return done
        ? name + ': ' + vax.name + ' is done (next due ' + fmt(vax.next) + ')'
        : name + ': ' + vax.name + ' due ' + fmt(vax.next)
    }
    return name + ': ' + vax.name + ' given ' + fmt(vax.date)
  }

  /** Mark a due vaccine done, so it stops counting as due or overdue. */
  const markDone = (vax: Vax) => {
    const key = vaxDoneKey(vax)
    update((draft) => {
      draft.done[key] = today()
    })
    notify(vax.name + ' marked done', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          delete draft.done[key]
        }),
    })
  }

  /** Put a done vaccine back on the due list. */
  const undoDone = (vax: Vax) => {
    const key = vaxDoneKey(vax)
    update((draft) => {
      delete draft.done[key]
    })
    notify(vax.name + ' is active again', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.done[key] = today()
        }),
    })
  }

  const remove = (vax: Vax) => {
    update((draft) => {
      draft.vax = draft.vax.filter((item) => item.id !== vax.id)
    })
    notify('Vaccination deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.vax.push(vax)
        }),
    })
  }

  return (
    <>
      <h2>Vaccinations</h2>

      {state.vax.length === 0 && (
        <Card>
          <Empty
            icon="shield"
            title="No vaccinations yet"
            hint="Add the first one to track boosters and expiry dates."
            action={
              <Button type="button" onClick={() => setAdding(true)}>
                Add vaccination
              </Button>
            }
          />
        </Card>
      )}

      {sortedVax.map((vax) => {
        const done = Boolean(state.done[vaxDoneKey(vax)])
        return (
        <Card key={vax.id}>
          <div className="row vax-head">
            <b>{vax.name}</b>
            <span className="vax-head-right">
              {!vax.next ? (
                <Tag>No due date</Tag>
              ) : done ? (
                <Tag ok>Done</Tag>
              ) : (
                dueTag(vax.next)
              )}
              <ShareWhatsApp
                share={shareVax(vax, done)}
                label={'Share ' + vax.name + ' reminder on WhatsApp'}
              />
              {vax.next &&
                (done ? (
                  <Button
                    variant="ghost"
                    type="button"
                    className="vax-done-btn"
                    aria-label={'Mark ' + vax.name + ' not done'}
                    onClick={() => undoDone(vax)}
                  >
                    Undo
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    type="button"
                    className="vax-done-btn"
                    aria-label={'Mark ' + vax.name + ' done'}
                    onClick={() => markDone(vax)}
                  >
                    Done
                  </Button>
                ))}
            </span>
          </div>
          <div className="grid" style={{ marginTop: 8 }}>
            <div>
              <div className="k">Given</div>
              {fmt(vax.date)}
            </div>
            <div>
              <div className="k">Next due</div>
              {fmt(vax.next)}
            </div>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <span
              className="note"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
              }}
            >
              {vax.file ? (
                <>
                  <Icon name="clip" size={15} /> {vax.file.name}
                </>
              ) : (
                'No file attached'
              )}
            </span>
            <span style={{ display: 'flex', gap: 6, flex: 'none' }}>
              {vax.file && vax.file.type.startsWith('image/') && (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => setPreview(vax.file?.data ?? null)}
                >
                  View
                </Button>
              )}
              <Button
                variant="ghost"
                type="button"
                aria-label={'Take a photo for ' + vax.name}
                title="Take a photo"
                onClick={() => {
                  targetRef.current = vax.id
                  cameraAttachRef.current?.click()
                }}
              >
                <Icon name="camera" size={15} />
              </Button>
              <Button
                variant="ghost"
                type="button"
                aria-label={(vax.file ? 'Replace file for ' : 'Attach a file to ') + vax.name}
                onClick={() => {
                  targetRef.current = vax.id
                  hiddenRef.current?.click()
                }}
              >
                {vax.file ? 'Replace' : 'Attach'}
              </Button>
              <Button
                variant="ghost"
                type="button"
                aria-label={'Delete ' + vax.name}
                onClick={() => remove(vax)}
              >
                <Icon name="trash" />
              </Button>
            </span>
          </div>
        </Card>
        )
      })}

      {adding ? (
        <Card>
          <form onSubmit={add}>
            <Field label="Vaccine">
              <Select name="name" options={VAX_TYPES} />
            </Field>
            <Field label="Date given">
              <Input type="date" name="date" />
            </Field>
            <Field label="Next due">
              <Input type="date" name="next" />
            </Field>
            <Field label="File (image or PDF)">
              <Input type="file" accept="image/*,application/pdf" onChange={addAttachment} />
            </Field>
            <div className="row" style={{ marginTop: 6 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                >
                  <Icon name="camera" size={15} />{' '}
                  {attachment?.type.startsWith('image/') ? 'Retake photo' : 'Take a photo'}
                </Button>
                {attachment && (
                  <>
                    {attachment.type.startsWith('image/') ? (
                      <img
                        src={attachment.data}
                        alt="Vaccination attachment preview"
                        style={{ width: 42, height: 42, objectFit: 'cover', borderRadius: 9 }}
                      />
                    ) : (
                      <span className="note">{attachment.name}</span>
                    )}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setAttachment(null)}
                    >
                      Remove
                    </button>
                  </>
                )}
              </span>
            </div>
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={addAttachment}
            />
            <FormActions
              onCancel={() => {
                setAttachment(null)
                setAdding(false)
              }}
            >
              <Button type="submit">Save</Button>
            </FormActions>
          </form>
        </Card>
      ) : (
        state.vax.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Button onClick={() => setAdding(true)}>+ Add vaccination</Button>
          </div>
        )
      )}

      <input
        ref={hiddenRef}
        type="file"
        hidden
        accept="image/*,application/pdf"
        onChange={attachFile}
      />
      <input
        ref={cameraAttachRef}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        onChange={attachFile}
      />
      <ImageViewer src={preview} alt="Vaccination record" onClose={() => setPreview(null)} />
    </>
  )
}
