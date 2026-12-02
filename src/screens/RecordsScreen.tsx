import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { ImageViewer } from '../components/ui/ImageViewer'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { fmt } from '../lib/format'
import { Icon } from '../lib/icons'
import { usePet } from '../store/PetStore'
import type { HealthRecord } from '../types'
import { CareCalendar } from './records/CareCalendar'
import { CareReminders } from './records/CareReminders'
import { Passport } from './records/Passport'
import { TimelineForm } from './records/TimelineForm'

type RecordsScreenProps = { onOpenSafety: () => void; onOpenProfile: () => void }

export function RecordsScreen({ onOpenSafety, onOpenProfile }: RecordsScreenProps) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [preview, setPreview] = useState<string | null>(null)
  const records = [...state.rec].sort((a, b) => b.date.localeCompare(a.date))

  const remove = (record: HealthRecord) => {
    const index = state.rec.findIndex((item) => item.id === record.id)
    update((draft) => {
      draft.rec = draft.rec.filter((item) => item.id !== record.id)
    })
    notify('Record deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.rec.splice(index < 0 ? draft.rec.length : index, 0, record)
        }),
    })
  }

  return (
    <>
      <SectionTitle>Health timeline</SectionTitle>
      <TimelineForm />

      {state.rec.length === 0 && (
        <Card>
          <Empty
            icon="clip"
            title="Nothing logged yet"
            hint="Add a visit, treatment or weight check above."
          />
        </Card>
      )}

      {records.map((record) => {
        const meta = [
          record.batch && 'Batch ' + record.batch,
          record.wt && record.wt + ' kg',
          record.notes,
          record.next && 'Next ' + fmt(record.next),
        ]
          .filter(Boolean)
          .join(' · ')

        return (
          <Card key={record.id}>
            <div className="row">
              <b>{record.type}</b>
              <Tag>{fmt(record.date)}</Tag>
            </div>
            {meta && <Note>{meta}</Note>}
            <div className="row" style={{ marginTop: 8 }}>
              {record.file ? (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => setPreview(record.file?.data ?? null)}
                >
                  View photo
                </Button>
              ) : (
                <span />
              )}
              <Button
                variant="ghost"
                type="button"
                aria-label={'Delete ' + record.type}
                onClick={() => remove(record)}
              >
                <Icon name="trash" />
              </Button>
            </div>
          </Card>
        )
      })}

      <Card>
        <div className="k">Symptoms & vet</div>
        <p className="note" style={{ margin: '4px 0 0' }}>
          Not sure how urgent it is? Check symptoms or message a saved vet.
        </p>
        <div style={{ marginTop: 8 }}>
          <Button type="button" variant="ghost" onClick={onOpenSafety}>
            Open symptom checker
          </Button>
        </div>
      </Card>

      <CareCalendar />
      <CareReminders />
      <Passport onOpenProfile={onOpenProfile} />

      <ImageViewer src={preview} alt="Record photo" onClose={() => setPreview(null)} />
    </>
  )
}
