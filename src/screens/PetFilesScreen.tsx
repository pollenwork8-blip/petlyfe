import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input, Select } from '../components/ui/Field'
import { FormActions } from '../components/ui/FormCard'
import { ImageViewer } from '../components/ui/ImageViewer'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { formFile, formText, readFile, readImage } from '../lib/file'
import { fmt, today } from '../lib/format'
import { Icon } from '../lib/icons'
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

const MAX_PDF = 700_000

export function PetFilesScreen() {
  const { state, update } = usePet()
  const { notify } = useToast()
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
        if (raw.size > MAX_PDF) {
          notify('Keep PDFs under 700 KB so they fit this device’s storage')
          return
        }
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

      {state.files.length === 0 && !adding && (
        <Card>
          <Empty
            icon="clip"
            title="No documents yet"
            hint="Keep insurance, pedigree, microchip and adoption papers with the rest of the profile."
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
                {doc.file &&
                  (doc.file.type.startsWith('image/') ? (
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => setPreview(doc.file?.data ?? null)}
                    >
                      View
                    </Button>
                  ) : (
                    <a
                      className="btn ghost"
                      href={doc.file.data}
                      download={doc.file.name}
                      style={{ fontSize: 12.5, padding: '7px 11px', borderRadius: 10 }}
                    >
                      Download
                    </a>
                  ))}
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
        Documents stay in this browser. PDFs under 700 KB; images are compressed.
      </Note>

      <ImageViewer src={preview} alt="Pet document" onClose={() => setPreview(null)} />
    </>
  )
}
