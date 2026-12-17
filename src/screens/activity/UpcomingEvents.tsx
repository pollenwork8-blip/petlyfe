import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Tag } from '../../components/ui/Tag'
import { fmt } from '../../lib/format'
import { upcomingEvents, useEvents } from '../../lib/events'

/** Today at midnight, so an event saved for today still counts as upcoming. */
function today() {
  const now = new Date()
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
}

/** Dog-friendly events published by the admin. Owners only read this list. */
export function UpcomingEvents({ onStart }: { onStart: () => void }) {
  const events = upcomingEvents(useEvents(), today())

  return (
    <>
      <SectionTitle>Upcoming events</SectionTitle>
      <Card>
        {events.length > 0 && (
          <div className="k">
            {events.length + (events.length === 1 ? ' event' : ' events')}
          </div>
        )}

        {events.length === 0 && (
          <Empty
            icon="users"
            title="No events yet"
            hint="Start a post in Friends while you wait for the next one."
            action={
              <Button type="button" variant="ghost" onClick={onStart}>
                Start a post
              </Button>
            }
          />
        )}

        {events.map((event) => (
          <div className="row" key={event.id} style={{ marginTop: 8 }}>
            <span>
              <b>{event.title}</b>
              {event.place && <span style={{ display: 'block' }}>{event.place}</span>}
            </span>
            <Tag>{fmt(event.date)}</Tag>
          </div>
        ))}
      </Card>
    </>
  )
}
