import { Button, LinkButton } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Note, Tag } from '../../components/ui/Tag'
import { useToast } from '../../components/ui/Toast'
import { careIcs } from '../../lib/calendar'
import { downloadText, fileSlug } from '../../lib/download'
import { dleft, fmt, wa } from '../../lib/format'
import { petName } from '../../lib/pet'
import { allRecords } from '../../lib/records'
import { usePet } from '../../store/PetStore'

export function CareReminders() {
  const { state } = usePet()
  const { notify } = useToast()
  const due = allRecords(state)
    .filter((record) => record.next)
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

  return (
    <>
      <SectionTitle>Care reminders</SectionTitle>
      <Card>
        {due.length === 0 && (
          <Empty
            icon="clock"
            title="No reminders yet"
            hint="Add a record with a next due date and it appears here."
          />
        )}
        {due.map((record) => {
          const days = dleft(record.next ?? '')
          return (
            <div className="row" style={{ padding: '4px 0' }} key={record.type + record.next}>
              <span>{record.type}</span>
              <Tag warn={days < 0}>{days < 0 ? Math.abs(days) + ' days overdue' : days + ' days'}</Tag>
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
        {due.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Note>
              Add the .ics to your calendar for reminders, or send yourself the list. Push
              reminders need a server.
            </Note>
          </div>
        )}
      </Card>
    </>
  )
}
