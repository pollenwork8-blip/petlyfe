import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input, Select } from '../components/ui/Field'
import { FormActions } from '../components/ui/FormCard'
import { ImageViewer } from '../components/ui/ImageViewer'
import { CareLock } from '../components/ui/CareLock'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { formFile, formText, readFile, readImage } from '../lib/file'
import { useFileSrc } from '../lib/useFileSrc'
import { fmt, today } from '../lib/format'
import { Icon } from '../lib/icons'
import { usePlan } from '../lib/plus'
import { usePet } from '../store/PetStore'
import type { FileData, PetFile } from '../types'

const DOC_TYPES = [
  'Insurance',
  'Pedigree',
  'Microchip',
  'Adoption papers',
  'Vet invoice',
  'Travel permit',
  'Other',
]


/** A stored document needs a signed link, so it arrives one render later. */
function DocActions({ file, onView }: { file: FileData; onView: (src: string) => void }) {
  const src = useFileSrc(file)
  if (!file) return null
  if (!src) return <span className="note">Opening…</span>
  if (file.type.startsWith('image/')) {
    return (
      <Button variant="ghost" type="button" onClick={() => onView(src)}>
        View
      </Button>
    )
  }
  return (
    <a
      className="btn ghost"
      href={src}
      target="_blank"
      rel="noreferrer"
      download={file.name}
      style={{ fontSize: 12.5, padding: '7px 11px', borderRadius: 10 }}
    >
      Open
    </a>
  )
}

export function PetFilesScreen({ onOpenCare }: { onOpenCare?: () => void }) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const plan = usePlan()
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const title = formText(data, 'title')
    if (!title) {
      notify('Give the document a name')
      return
    }

    const raw = formFile(data, 'file')
    let file: FileData = null
    if (raw) {
      if (raw.type.startsWith('image/')) {
        file = await readImage(raw, 1200)
      } else if (raw.type === 'application/pdf' || raw.type.startsWith('text/')) {
        file = await readFile(raw)
      } else {
        notify('Choose an image or a PDF')
        return
      }
      if (!file) return
    }

    setBusy(true)
    update((draft) => {
      draft.files.unshift({
        id: Date.now(),
        title,
        type: formText(data, 'type'),
        ref: formText(data, 'ref'),
        notes: formText(data, 'notes'),
        added: today(),
        file,
      })
    })
    setBusy(false)
    form.reset()
    setAdding(false)
    notify('Document added')
  }

  const remove = (doc: PetFile, index: number) => {
    update((draft) => {
      draft.files = draft.files.filter((item) => item.id !== doc.id)
    })
    notify('Document deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.files.splice(index, 0, doc)
        }),
    })
  }

  return (
    <>
      <h2>Pet files</h2>

      {plan.ready && !plan.active && !adding && (
        <CareLock title="Save your files in the cloud" onOpenCare={onOpenCare}>
          Your files stay on this phone for free. With PetLyfe Care, they are saved in the cloud and
          open on any phone.
        </CareLock>
      )}

      {state.files.length === 0 && !adding && (
        <Card>
          <Empty
            icon="clip"
            title="No documents yet"
            hint="Keep insurance, pedigree and adoption papers here."
            action={
              <Button type="button" onClick={() => setAdding(true)}>
                Add document
              </Button>
            }
          />
        </Card>
      )}

      {state.files.map((doc, index) => {
        const meta = [doc.ref && 'Ref ' + doc.ref, doc.notes, 'Added ' + fmt(doc.added)]
          .filter(Boolean)
          .join(' · ')
        return (
          <Card key={doc.id}>
            <div className="row">
              <b>{doc.title}</b>
              <Tag>{doc.type}</Tag>
            </div>
            <Note>{meta}</Note>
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
                <Icon name="clip" size={15} />
                {doc.file ? doc.file.name : 'No file attached'}
              </span>
              <span style={{ display: 'flex', gap: 6, flex: 'none' }}>
                <DocActions file={doc.file} onView={setPreview} />
                <Button
                  variant="ghost"
                  type="button"
                  aria-label={'Delete ' + doc.title}
                  onClick={() => remove(doc, index)}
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
            <Field label="Document name">
              <Input name="title" placeholder="Insurance policy" />
            </Field>
            <Field label="Type">
              <Select name="type" options={DOC_TYPES} />
            </Field>
            <div className="grid">
              <Field label="Policy / reference no.">
                <Input name="ref" placeholder="POL-4821" />
              </Field>
              <Field label="Notes">
                <Input name="notes" placeholder="Renews in March" />
              </Field>
            </div>
            <Field label="File (image or PDF)">
              <Input type="file" name="file" accept="image/*,application/pdf" />
            </Field>
            <FormActions onCancel={() => setAdding(false)}>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save'}
              </Button>
            </FormActions>
          </form>
        </Card>
      ) : (
        state.files.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Button onClick={() => setAdding(true)}>+ Add document</Button>
          </div>
        )
      )}

      <Note>
        {plan.active
          ? 'Images and PDFs up to 10 MB. Files are saved in the cloud.'
          : 'Images and PDFs. On this phone, PDFs stay under 700 KB.'}
      </Note>

      <ImageViewer src={preview} alt="Pet document" onClose={() => setPreview(null)} />
    </>
  )
}
