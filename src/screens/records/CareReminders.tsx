import { Button, LinkButton } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { careIcs } from '../../lib/calendar'
import { downloadText, fileSlug } from '../../lib/download'
import { dleft, fmt, today, wa } from '../../lib/format'
import { petName } from '../../lib/pet'
import { allRecords, type FlatRecord } from '../../lib/records'
import { usePet } from '../../store/PetStore'

export function CareReminders({ onAdd }: { onAdd: () => void }) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const due = allRecords(state)
    .filter((record) => record.next && !state.done[record.key])
    .sort((a, b) => (a.next ?? '').localeCompare(b.next ?? ''))

  const text =
    'Reminders for ' +
    petName(state.pet) +
    ':\n' +
    due.map((record) => record.type + ' due ' + fmt(record.next)).join('\n')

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

  return (
    <>
      <SectionTitle>Care reminders</SectionTitle>
      <Card>
        {due.length === 0 && (
          <Empty
            icon="clock"
            title="No reminders yet"
            hint="Add a record with a next due date and it appears here."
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
              <span>{record.type}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tag warn={days < 0}>
                  {days < 0 ? Math.abs(days) + ' days overdue' : days + ' days'}
                </Tag>
                <Button
                  variant="ghost"
                  type="button"
                  aria-label={'Mark ' + record.type + ' done'}
                  onClick={() => markDone(record)}
                >
                  Done
                </Button>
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
            Done hides a date until you change it. Turn on email reminders in Account to get a
            message a week before.
          </Note>
        </div>
      </Card>
    </>
  )
}
