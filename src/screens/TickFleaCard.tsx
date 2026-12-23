import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { useToast } from '../components/ui/Toast'
import { fmt, today } from '../lib/format'
import { loadPet } from '../lib/storage'
import { usePet } from '../store/PetStore'
import type { HealthRecord, PetData } from '../types'

/** Records that count as tick and flea medicine, whatever the saved spelling. */
const isTickFlea = (type: string): boolean => /tick/i.test(type)

/** The newest tick and flea record for one pet, or null when none is saved. */
function lastTickFlea(slot: PetData): HealthRecord | null {
  return slot.rec.reduce<HealthRecord | null>((newest, record) => {
    if (!isTickFlea(record.type) || !record.date) return newest
    return !newest || record.date > newest.date ? record : newest
  }, null)
}

/**
 * Tick and flea card on the home screen. It shows one row per pet with the
 * last date the medicine was given, and a one-tap button to log it today.
 * The tap saves a Tick/flea record, so it also shows in the health timeline.
 */
export function TickFleaCard() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const day = today()

  const give = (slot: PetData, label: string) => {
    const id = Math.max(Date.now(), ...slot.rec.map((record) => record.id + 1))
    const record: HealthRecord = {
      id,
      type: 'Tick/flea',
      date: day,
      next: '',
      batch: '',
      wt: '',
      notes: '',
      file: null,
    }
    update((draft) => {
      const target = draft.pets.find((item) => item.id === slot.id)
      if (!target) return
      target.rec.push(record)
      if (target.id === draft.active) loadPet(draft, target.id)
    })
    notify('Tick and flea logged for ' + label, {
      label: 'Undo',
      run: () =>
        update((draft) => {
          const target = draft.pets.find((item) => item.id === slot.id)
          if (!target) return
          target.rec = target.rec.filter((item) => item.id !== record.id)
          if (target.id === draft.active) loadPet(draft, target.id)
        }),
    })
  }

  return (
    <Card className="tick-card">
      <div className="today-title">Tick &amp; flea</div>
      <div className="today-list">
        {state.pets.map((slot) => {
          const label = slot.pet.name.trim() || 'Unnamed pet'
          const last = lastTickFlea(slot)
          const givenToday = last?.date === day
          const when = last
            ? 'Last given ' + (givenToday ? 'today' : fmt(last.date))
            : 'Not given yet'
          return (
            <div key={slot.id} className="today-row tick-row">
              <span className="today-tick-copy">
                <span className="today-what">{label}</span>
                <span className="today-tick-when">{when}</span>
              </span>
              <Button
                type="button"
                className="tick-btn"
                disabled={givenToday}
                aria-label={
                  givenToday
                    ? 'Tick and flea given to ' + label + ' today'
                    : 'Gave ' + label + ' tick and flea today'
                }
                onClick={() => give(slot, label)}
              >
                {givenToday ? 'Given today' : 'Gave it today'}
              </Button>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
