import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Tag } from '../../components/ui/Tag'
import { fmt } from '../../lib/format'
import { Icon } from '../../lib/icons'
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
      <div className="activity-head ev-head">
        <SectionTitle>Upcoming events</SectionTitle>
        {events.length > 0 && (
          <Tag>
            {events.length + (events.length === 1 ? ' event' : ' events')}
          </Tag>
        )}
      </div>
      <Card>
        {events.length === 0 && (
          <Empty
            icon="calendar"
            title="No events yet"
            hint="Start a post while you wait."
            action={
              <Button type="button" variant="ghost" onClick={onStart}>
                Start a post
              </Button>
            }
          />
        )}

        {events.map((event) => (
          <div className="ev-row" key={event.id}>
            <span className="ev-ic" aria-hidden="true">
              <Icon name="calendar" size={14} />
            </span>
            <span className="ev-copy">
              <b>{event.title}</b>
              {event.place && <span>{event.place}</span>}
            </span>
            <span className="ev-date">{fmt(event.date)}</span>
          </div>
        ))}
      </Card>
    </>
  )
}
