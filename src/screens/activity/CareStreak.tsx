import { Card } from '../../components/ui/Card'
import { Icon } from '../../lib/icons'
import { careStreak, REST_DAYS_PER_WEEK } from '../../lib/streak'
import { usePet } from '../../store/PetStore'

/**
 * A gentle care streak on Activity. Rest days keep it going and missed days
 * never show a broken or lost message.
 */
export function CareStreak() {
  const { state } = usePet()
  const streak = careStreak(state.log)
  const n = streak.careDays
  const title = streak.active
    ? n + (n === 1 ? ' care day in a row' : ' care days in a row')
    : 'Start a gentle streak'
  const note = !streak.active
    ? 'No pressure. Log care today to start. You get 2 rest days each week.'
    : !streak.todayLogged
      ? 'Log any care today to add to your streak.'
      : 'Today is in. Rest days keep it gentle.'
  const restLabel =
    streak.restDaysLeft === 0
      ? 'Both rest days used'
      : streak.restDaysLeft === 1
        ? '1 rest day left'
        : '2 rest days left'

  return (
    <Card className="streak">
      <div className="streak-head">
        <span className="k">Care streak</span>
        <span className="streak-rest">
          {Array.from({ length: REST_DAYS_PER_WEEK }, (_, index) => (
            <span
              key={index}
              className={'streak-moon' + (streak.restDaysLeft > index ? ' is-on' : '')}
              aria-hidden="true"
            >
              <Icon name="moon" size={11} />
            </span>
          ))}
          <span className="streak-rest-label">{restLabel} this week</span>
        </span>
      </div>
      <div className="streak-main">
        <span className={'streak-badge' + (streak.active ? ' is-on' : '')} aria-hidden="true">
          <Icon name={streak.active ? 'paw' : 'sparkle'} size={20} />
        </span>
        <div className="streak-copy">
          <b>{title}</b>
          <span>{note}</span>
        </div>
      </div>
    </Card>
  )
}
