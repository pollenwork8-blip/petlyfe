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
import type { HealthRecord, Visit } from '../types'
import { DoctorVisits, VisitReceipt } from './profile/DoctorVisits'
import { CareReminders } from './records/CareReminders'
import { Passport } from './records/Passport'
import { TimelineForm } from './records/TimelineForm'

type RecordsScreenProps = {
  onOpenSafety: () => void
  onOpenProfile: () => void
}

export function RecordsScreen({ onOpenSafety, onOpenProfile }: RecordsScreenProps) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [preview, setPreview] = useState<string | null>(null)
  // Doctor visits and health records share one list, newest first, so the
  // timeline holds the pet's whole health history.
  const entries = [
    ...state.rec.map((record) => ({ kind: 'record' as const, id: record.id, date: record.date, record })),
    ...state.visits.map((visit) => ({ kind: 'visit' as const, id: visit.id, date: visit.date, visit })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || ''))

  const removeVisit = (visit: Visit) => {
    const index = state.visits.findIndex((item) => item.id === visit.id)
    update((draft) => {
      draft.visits = draft.visits.filter((item) => item.id !== visit.id)
    })
    notify('Visit deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.visits.splice(index < 0 ? draft.visits.length : index, 0, visit)
        }),
    })
  }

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
      <DoctorVisits formOnly />

      {entries.length === 0 && (
        <Card>
          <Empty
            icon="clip"
            title="Nothing logged yet"
            hint="Add a visit, treatment or weight check above."
          />
        </Card>
      )}

      {entries.map((entry) => {
        if (entry.kind === 'visit') {
          const visit = entry.visit
          return (
            <Card key={'visit-' + visit.id}>
              <div className="row">
                <b>{visit.doctor || 'Doctor visit'}</b>
                <Tag>{fmt(visit.date)}</Tag>
              </div>
              <Note>{visit.reason ? 'Doctor visit · ' + visit.reason : 'Doctor visit'}</Note>
              <div className="row" style={{ marginTop: 8 }}>
                <VisitReceipt file={visit.file} />
                <Button
                  variant="ghost"
                  type="button"
                  aria-label="Delete visit"
                  onClick={() => removeVisit(visit)}
                >
                  <Icon name="trash" />
                </Button>
              </div>
            </Card>
          )
        }

        const record = entry.record
        const meta = [
          record.batch && 'Batch ' + record.batch,
          record.wt && record.wt + ' kg',
          record.notes,
          record.next && 'Next ' + fmt(record.next),
        ]
          .filter(Boolean)
          .join(' · ')

        return (
          <Card key={'record-' + record.id}>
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
        <div className="row" style={{ marginTop: 8, justifyContent: 'flex-start', flexWrap: 'wrap' }}>
          <Button type="button" variant="ghost" onClick={onOpenSafety}>
            Open symptom checker
          </Button>
        </div>
      </Card>

      <CareReminders />
      <Passport onOpenProfile={onOpenProfile} />

      <ImageViewer src={preview} alt="Record photo" onClose={() => setPreview(null)} />
    </>
  )
}
