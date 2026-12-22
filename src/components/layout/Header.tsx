import { Logo } from '../ui/Logo'
import { PetAvatar } from '../ui/PetAvatar'
import { Icon } from '../../lib/icons'
import { hasPetProfile, petName } from '../../lib/pet'
import { usePet } from '../../store/PetStore'
import type { Tab } from '../../types'
import { NotificationBell } from './NotificationBell'

type HeaderProps = {
  active: Tab
  onOpenProfile: () => void
  onOpenBudget: () => void
  onOpenAccount: () => void
  /** Open one Friends post from the notification bell. */
  onOpenNotification: (target: { forumId: string; postId: string }) => void
}

/**
 * One line of chrome: the active pet on the left, the shortcuts on the right.
 * The brand only appears before a pet exists, so the bar stays quiet.
 */
export function Header({
  active,
  onOpenProfile,
  onOpenBudget,
  onOpenAccount,
  onOpenNotification,
}: HeaderProps) {
  const { state } = usePet()
  const pet = state.pet
  return (
    <header>
      <div className="head-left">
        {hasPetProfile(pet) ? (
          <button
            type="button"
            className="head-pet"
            onClick={onOpenProfile}
            aria-label={'Open ' + petName(pet) + '’s profile'}
            title="Pet profile"
            aria-current={active === 'profile' ? 'page' : undefined}
          >
            <PetAvatar pet={pet} />
            <b>{petName(pet)}</b>
          </button>
        ) : (
          <Logo height={15} />
        )}
      </div>
      <div className="head-right">
        <NotificationBell onOpen={onOpenNotification} />
        <button
          type="button"
          className={active === 'budget' ? 'icon-btn on' : 'icon-btn'}
          onClick={onOpenBudget}
          aria-label="Budget"
          title="Budget"
          aria-current={active === 'budget' ? 'page' : undefined}
        >
          <Icon name="wallet" size={18} />
        </button>
        <button
          type="button"
          className={active === 'settings' ? 'icon-btn on' : 'icon-btn'}
          onClick={onOpenAccount}
          aria-label="Account"
          title="Account"
          aria-current={active === 'settings' ? 'page' : undefined}
        >
          <Icon name="user" size={18} />
        </button>
      </div>
    </header>
  )
}
