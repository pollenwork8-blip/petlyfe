import { useEffect } from 'react'
import { Card } from '../../components/ui/Card'
import { careBadges } from '../../lib/badges'
import { Icon } from '../../lib/icons'
import { petName } from '../../lib/pet'
import { activeSitterLink } from '../../lib/sitter'
import { usePet } from '../../store/PetStore'

/**
 * Pet Care Passport: flat badge tiles for real care milestones. Every badge
 * is read from the pet's own records, so the collection is free for everyone.
 */
export function PassportBadges() {
  const { state, session, update } = usePet()
  const petId = state.active
  const made = Boolean(state.pet.sitterLinkMade)

  // An account that already made a sitter link gets the badge without making
  // a new one. This stays quiet if the phone is offline or signed out.
  useEffect(() => {
    if (!session || made) return
    let cancelled = false
    void activeSitterLink(petId).then((link) => {
      if (cancelled || !link) return
      update((draft) => {
        draft.pet.sitterLinkMade = true
      })
    })
    return () => {
      cancelled = true
    }
  }, [made, petId, session, update])

  const badges = careBadges(state)
  const earned = badges.filter((badge) => badge.earned).length
  const who = petName(state.pet)
  const Who = who.charAt(0).toUpperCase() + who.slice(1)

  return (
    <Card className="passport">
      <div className="passport-head">
        <span className="k">Pet Care Passport</span>
        <span className="passport-count">
          {earned} of {badges.length} earned
        </span>
      </div>
      <h3 className="passport-title">{Who + '’s care badges'}</h3>
      <p className="passport-lead">
        {earned === badges.length
          ? 'Every badge is earned. Lovely care for ' + who + '.'
          : 'Small badges for real care milestones.'}
      </p>
      <ul className="passport-grid" role="list">
        {badges.map((badge) => (
          <li
            key={badge.id}
            className={'passport-badge' + (badge.earned ? ' is-earned' : '')}
          >
            <span className="passport-mark" aria-hidden="true">
              <Icon name={badge.icon} size={20} />
            </span>
            <span className="passport-copy">
              <b>{badge.title}</b>
              <span>
                {badge.earned ? (
                  <>
                    <Icon name="check" size={10} />
                    Earned
                  </>
                ) : (
                  badge.hint
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
