import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { ImageViewer } from '../components/ui/ImageViewer'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { fmt } from '../lib/format'
import { Icon } from '../lib/icons'
import { recDoneKey } from '../lib/records'
import { usePet } from '../store/PetStore'
import type { HealthRecord, Visit } from '../types'
import { DoctorVisits, VisitReceipt } from './profile/DoctorVisits'
import { CareReminders } from './records/CareReminders'
import { Passport } from './records/Passport'
import { TimelineForm } from './records/TimelineForm'
import { VetAppointments } from './records/VetAppointments'
import { ShareWhatsApp } from '../components/ui/ShareWhatsApp'
import { petName } from '../lib/pet'

type RecordsScreenProps = {
  onOpenProfile: () => void
  /** A section to open on arrival, e.g. Vet appointments from the Today card. */
  target?: string | null
  onTargetDone?: () => void
}

export function RecordsScreen({ onOpenProfile, target, onTargetDone }: RecordsScreenProps) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [preview, setPreview] = useState<string | null>(null)
  // Bumped by the empty states below, so "Add a record" opens the form above.
  const [recordAsk, setRecordAsk] = useState(0)

  // A due appointment on the Today card lands here, on its own section. Repeat
  // the scroll while the cards above settle, then clear the target.
  useEffect(() => {
    if (!target) return
    const jump = () => {
      const section = document.getElementById(target)
      if (!section) return
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      section.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
    }
    const timers = [
      window.setTimeout(jump, 0),
      window.setTimeout(jump, 450),
      window.setTimeout(() => {
        jump()
        onTargetDone?.()
      }, 1000),
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
    // The target is set once when the screen opens; the callback is not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  const openRecord = () => {
    setRecordAsk((count) => count + 1)
    document.getElementById('add-record')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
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
      <TimelineForm openRequest={recordAsk} />
      <DoctorVisits formOnly />

      {entries.length === 0 && (
        <Card>
          <Empty
            icon="clip"
            title="Nothing logged yet"
            hint="Add a visit, treatment or weight check above."
            action={
              <Button type="button" onClick={openRecord}>
                Add a record
              </Button>
            }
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
        const done = Boolean(state.done[recDoneKey(record)])
        const name = petName(state.pet)
        const meta = [
          record.batch && 'Batch ' + record.batch,
          record.wt && record.wt + ' kg',
          record.notes,
          !done && record.next && 'Next ' + fmt(record.next),
        ]
          .filter(Boolean)
          .join(' · ')

        return (
          <Card key={'record-' + record.id}>
            <div className="row">
              <b>{record.type}</b>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                {done && <Tag ok>Done</Tag>}
                <Tag>{fmt(record.date)}</Tag>
              </span>
            </div>
            {meta && <Note>{meta}</Note>}
            <div className="row" style={{ marginTop: 8 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {record.next && (
                  <ShareWhatsApp
                    share={
                      done
                        ? name + ': ' + record.type + ' is done'
                        : name + ': ' + record.type + ' due ' + fmt(record.next)
                    }
                    label={'Share ' + record.type + ' reminder on WhatsApp'}
                  />
                )}
                {record.file && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => setPreview(record.file?.data ?? null)}
                  >
                    View photo
                  </Button>
                )}
              </span>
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

      <VetAppointments />
      <CareReminders onAdd={openRecord} />
      <Passport onOpenProfile={onOpenProfile} />

      <ImageViewer src={preview} alt="Record photo" onClose={() => setPreview(null)} />
    </>
  )
}
