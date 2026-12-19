import { Icon, type IconName } from '../../lib/icons'
import { findForumOf, useCommunity } from '../../lib/community'
import { forumSeenAt, postsSince, useForumSeen } from '../../lib/forumSeen'
import { usePet } from '../../store/PetStore'
import type { Group } from '../../types'

import { SHOP_ENABLED } from '../../lib/shop'

const ITEMS: { group: Group; icon: IconName; label: string }[] = [
  { group: 'activity', icon: 'track', label: 'Activity' },
  { group: 'pet', icon: 'paw', label: 'Pet' },
  ...(SHOP_ENABLED
    ? ([{ group: 'shop', icon: 'shop', label: 'Shop' }] as const)
    : []),
  { group: 'market', icon: 'store', label: 'Market' },
  { group: 'neighbourhood', icon: 'users', label: 'Friends' },
]

type NavProps = {
  active: Group | null
  onSelect: (group: Group) => void
  /** Hidden on Friends while scrolling down so the timeline gets the screen. */
  minimised?: boolean
}

export function Nav({ active, onSelect, minimised = false }: NavProps) {
  const { session } = usePet()
  const { forums, userId } = useCommunity()
  const seen = useForumSeen()
  const myForum = userId ? findForumOf(forums, userId) : undefined
  // Posts from neighbours since this member last opened the group, so the tab
  // says there is something to go back for. Your own posts never count.
  const unread =
    session && myForum
      ? postsSince(myForum, userId ?? '', forumSeenAt(seen, session, myForum.id)).length
      : 0

  return (
    <nav
      aria-label="Main"
      className={minimised ? 'min' : undefined}
      aria-hidden={minimised || undefined}
    >
      <div>
        {ITEMS.map((item) => {
          const on = item.group === active
          const promo = item.group === 'shop'
          // You are already reading the feed, so its tab never badges: not on
          // arrival, and not when a neighbour's post lands mid-visit.
          const badge = item.group === 'neighbourhood' && !on ? unread : 0
          return (
            <button
              key={item.group}
              type="button"
              data-tour={item.group}
              className={[on ? 'on' : '', promo ? 'promo' : ''].filter(Boolean).join(' ') || undefined}
              aria-current={on ? 'page' : undefined}
              aria-label={
                badge > 0
                  ? item.label + ', ' + badge + (badge === 1 ? ' new post' : ' new posts')
                  : undefined
              }
              onClick={() => onSelect(item.group)}
            >
              <span className="nav-ic">
                <Icon name={item.icon} size={promo ? 18 : 20} />
                {badge > 0 && (
                  <span className="nav-badge" aria-hidden="true">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <em>{item.label}</em>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
