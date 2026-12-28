import { Button, LinkButton } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { ShareWhatsApp } from '../../components/ui/ShareWhatsApp'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { careIcs } from '../../lib/calendar'
import { downloadText, fileSlug } from '../../lib/download'
import { dleft, fmt, today, wa } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { petName } from '../../lib/pet'
import {
  allRecords,
  dropReminder,
  remDoneKey,
  reminderShareText,
  type FlatRecord,
} from '../../lib/records'
import { usePet } from '../../store/PetStore'

export function CareReminders({ onAdd }: { onAdd: () => void }) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const due = allRecords(state)
    .filter((record) => record.next && !state.done[record.key])
    .sort((a, b) => (a.next ?? '').localeCompare(b.next ?? ''))

  const name = petName(state.pet)
  const listLine = (record: FlatRecord) =>
    record.kind === 'appt'
      ? reminderShareText(name, record).split('\n').join(' · ')
      : record.kind === 'rem'
        ? record.type + ' on ' + fmt(record.date)
        : record.type + ' due ' + fmt(record.next)
  const text = 'Reminders for ' + name + ':\n' + due.map(listLine).join('\n')

  const download = () => {
    downloadText(
      fileSlug(petName(state.pet)) + '-care-dates.ics',
      careIcs(state),
      'text/calendar;charset=utf-8',
    )
    notify('Calendar file downloaded')
  }

  /** Ticking a reminder done hides it until its date is changed. */
  const markDone = (record: FlatRecord) => {
    update((draft) => {
      draft.done[record.key] = today()
    })
    notify(record.type + ' marked done', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          delete draft.done[record.key]
        }),
    })
  }

  /** Delete a calendar reminder, with Undo in case it was the wrong one. */
  const removeReminder = (record: FlatRecord) => {
    const reminder = (state.reminders ?? []).find((item) => remDoneKey(item) === record.key)
    if (!reminder) return
    const doneAt = state.done[record.key]
    update((draft) => dropReminder(draft, reminder))
    notify('Reminder deleted', {
      label: 'Undo',
      run: () =>
        update((draft) => {
          draft.reminders = [...(draft.reminders ?? []), reminder]
          if (doneAt) draft.done[remDoneKey(reminder)] = doneAt
        }),
    })
  }

  return (
    <div id="care-reminders" className="jump-target">
      <SectionTitle>Care reminders</SectionTitle>
      <Card>
        {due.length === 0 && (
          <Empty
            icon="clock"
            title="No reminders yet"
            hint="Add a record with a next due date, or a reminder from the care calendar."
            action={
              <Button type="button" onClick={onAdd}>
                Add a dated record
              </Button>
            }
          />
        )}
        {due.map((record) => {
          const days = dleft(record.next ?? '')
          return (
            <div className="row" style={{ padding: '4px 0' }} key={record.key}>
              <span className="rem-name">{record.type}</span>
              <span className="rem-actions">
                <Tag warn={days < 0}>
                  {days < 0 ? Math.abs(days) + ' days overdue' : days + ' days'}
                </Tag>
                <ShareWhatsApp
                  share={reminderShareText(name, record)}
                  label={'Share ' + record.type + ' reminder on WhatsApp'}
                />
                <Button
                  variant="ghost"
                  type="button"
                  aria-label={'Mark ' + record.type + ' done'}
                  onClick={() => markDone(record)}
                >
                  Done
                </Button>
                {record.kind === 'rem' && (
                  <button
                    type="button"
                    className="rem-del"
                    aria-label={'Delete reminder ' + record.type}
                    onClick={() => removeReminder(record)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </span>
            </div>
          )
        })}
        {due.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <LinkButton href={wa(text)}>Send list to WhatsApp</LinkButton>
            <Button type="button" variant="ghost" onClick={download}>
              Download .ics
            </Button>
          </div>
        )}
        <div style={{ marginTop: 8 }}>
          <Note>
            Done hides a date until you change it. The bin deletes a calendar reminder for good.
            Turn on email reminders in Account to get a message a week before.
          </Note>
        </div>
      </Card>
    </div>
  )
}
