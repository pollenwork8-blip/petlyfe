import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Field, Input } from '../../components/ui/Field'
import { FormActions, FormCard } from '../../components/ui/FormCard'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { ShareWhatsApp } from '../../components/ui/ShareWhatsApp'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { formText } from '../../lib/file'
import { dleft, fmt, today } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { petName } from '../../lib/pet'
import { apptDoneKey, apptText } from '../../lib/records'
import { usePet } from '../../store/PetStore'
import type { Appointment } from '../../types'

function whenTag(date: string, done: boolean) {
  if (done) return <Tag ok>Done</Tag>
  const left = dleft(date)
  if (left < 0) return <Tag warn>{Math.abs(left)} days overdue</Tag>
  if (left === 0) return <Tag>Today</Tag>
  return <Tag>{left === 1 ? 'In 1 day' : 'In ' + left + ' days'}</Tag>
}

/** Vet appointments: add a visit, mark it done and share it on WhatsApp. */
export function VetAppointments() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [adding, setAdding] = useState(false)
  const name = petName(state.pet)
  const current = today()

  // Coming visits first, soonest at the top; past visits follow, newest first.
  const sorted = [...(state.appts ?? [])].sort((a, b) => {
    const aPast = a.date < current
    const bPast = b.date < current
    if (aPast !== bPast) return aPast ? 1 : -1
    const order = (a.date + ' ' + (a.time || '')).localeCompare(b.date + ' ' + (b.time || ''))
    return aPast ? -order : order
  })

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const date = formText(data, 'date')
    if (!date) {
      notify('Pick a date for the appointment')
      return
    }
    update((draft) => {
      draft.appts.push({
        id: Date.now(),
        date,
        time: formText(data, 'time'),
        vet: formText(data, 'vet'),
        reason: formText(data, 'reason'),
      })
    })
    form.reset()
    setAdding(false)
    notify('Vet appointment saved')
  }

  /** Mark an appointment done, so it stops counting as due or overdue. */
  const markDone = (appt: Appointment) => {
    const key = apptDoneKey(appt)
    update((draft) => {
      draft.done[key] = today()
    })
    notify('Appointment marked done', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          delete draft.done[key]
        }),
    })
  }

  /** Put a done appointment back on the reminders list. */
  const undoDone = (appt: Appointment) => {
    const key = apptDoneKey(appt)
    update((draft) => {
      delete draft.done[key]
    })
    notify('Appointment is active again', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.done[key] = today()
        }),
    })
  }

  const remove = (appt: Appointment) => {
    update((draft) => {
      draft.appts = draft.appts.filter((item) => item.id !== appt.id)
    })
    notify('Appointment deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.appts.push(appt)
        }),
    })
  }

  return (
    <div id="vet-appointments" className="jump-target">
      <SectionTitle>Vet appointments</SectionTitle>
      <FormCard
        title="Add a vet appointment"
        action="+ Add appointment"
        open={adding}
        onOpen={() => setAdding(true)}
        summary={
          sorted.length === 0 ? (
            <Note>No appointments yet. Add one to get a reminder and share it on WhatsApp.</Note>
          ) : undefined
        }
      >
        <form onSubmit={add}>
          <div className="grid">
            <Field label="Date">
              <Input type="date" name="date" defaultValue={today()} />
            </Field>
            <Field label="Time">
              <Input type="time" name="time" />
            </Field>
          </div>
          <Field label="Vet or clinic">
            <Input name="vet" placeholder="Dr Nkosi, Sunridge Vet" autoComplete="off" />
          </Field>
          <Field label="Reason">
            <Input name="reason" placeholder="Annual check-up" autoComplete="off" />
          </Field>
          <FormActions onCancel={() => setAdding(false)}>
            <Button type="submit">Save appointment</Button>
          </FormActions>
        </form>
      </FormCard>

      {sorted.map((appt) => {
        const done = Boolean(state.done[apptDoneKey(appt)])
        const details = [
          fmt(appt.date) + (appt.time ? ' at ' + appt.time : ''),
          appt.reason,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <Card key={appt.id}>
            <div className="row">
              <b>{appt.vet || 'Vet appointment'}</b>
              {whenTag(appt.date, done)}
            </div>
            <Note>{details}</Note>
            <div className="appt-actions">
              <ShareWhatsApp
                share={apptText(name, appt)}
                label={
                  'Share appointment' + (appt.vet ? ' with ' + appt.vet : '') + ' on WhatsApp'
                }
                withText
              />
              <span className="appt-btns">
                {done ? (
                  <Button
                    variant="ghost"
                    type="button"
                    className="vax-done-btn"
                    aria-label="Mark appointment not done"
                    onClick={() => undoDone(appt)}
                  >
                    Undo
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    type="button"
                    className="vax-done-btn"
                    aria-label="Mark appointment done"
                    onClick={() => markDone(appt)}
                  >
                    Done
                  </Button>
                )}
                <Button
                  variant="ghost"
                  type="button"
                  aria-label="Delete appointment"
                  onClick={() => remove(appt)}
                >
                  <Icon name="trash" />
                </Button>
              </span>
            </div>
          </Card>
        )
      })}
    </div>
  )
}
