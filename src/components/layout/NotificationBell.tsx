import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from '../../lib/icons'
import { timeAgo } from '../../lib/format'
import { useCommunity } from '../../lib/community'
import { useNotifications, type AppNotification } from '../../lib/notifications'
import { usePlan } from '../../lib/plus'
import { usePet } from '../../store/PetStore'
import { useToast } from '../ui/Toast'
import { Toggle } from '../ui/Toggle'

type NotificationBellProps = {
  /** Open the Friends feed at one post. */
  onOpen: (target: { forumId: string; postId: string }) => void
}

const iconFor = (kind: AppNotification['kind']): IconName =>
  kind === 'group_post' ? 'users' : kind === 'comment' ? 'comment' : 'paw'

/**
 * The bell in the header. It counts unread Friends notifications and opens a
 * short list: new posts in the estate group, comments and batched likes on the
 * account's own posts. The Friends updates switch sits in the panel and turns
 * both the bell rows and their pushes on or off for this account.
 */
export function NotificationBell({ onOpen }: NotificationBellProps) {
  const { state, update } = usePet()
  const { notify } = useToast()
  const { userId } = useCommunity()
  const plan = usePlan()
  const careOn = plan.ready && plan.active
  const { items, unread, markRead, markAllRead } = useNotifications(userId)
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Friends notifications are free, so the bell shows for every signed-in account.
  if (!userId) return null

  const friendsOn = state.acct.friendsPush !== false

  const openItem = (item: AppNotification) => {
    if (!item.readAt) void markRead(item.id)
    setOpen(false)
    onOpen({ forumId: item.forumId, postId: item.postId })
  }

  return (
    <div className="notif" ref={boxRef}>
      <button
        type="button"
        className={open ? 'icon-btn on' : 'icon-btn'}
        onClick={() => setOpen((value) => !value)}
        aria-label={unread > 0 ? 'Notifications, ' + unread + ' unread' : 'Notifications'}
        aria-expanded={open}
        title="Notifications"
      >
        <Icon name="bell" size={18} />
        {unread > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications" tabIndex={-1}>
          <div className="notif-head">
            <div>
              <b>Notifications</b>
              <span>{unread > 0 ? unread + ' unread' : 'You’re all caught up'}</span>
            </div>
            <button
              type="button"
              className="notif-close"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
            >
              ×
            </button>
          </div>

          {careOn && (
            <div className="notif-switch">
              <Toggle
                label="Friends updates"
                description="Estate group posts, comments and likes on your posts"
                on={friendsOn}
                onToggle={() => {
                  const next = !friendsOn
                  update((draft) => {
                    draft.acct.friendsPush = next
                  })
                  notify(next ? 'Friends updates are on' : 'Friends updates are off')
                }}
              />
            </div>
          )}

          {items.length === 0 ? (
            <p className="notif-empty">
              When someone posts in your estate group, or comments on or likes your post, it shows
              here.
            </p>
          ) : (
            <>
              <div className="notif-list">
                {items.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={item.readAt ? 'notif-item' : 'notif-item unread'}
                    onClick={() => openItem(item)}
                  >
                    <span className="notif-item-ic" aria-hidden="true">
                      <Icon name={iconFor(item.kind)} size={15} />
                    </span>
                    <span className="notif-item-copy">
                      <b>{item.title}</b>
                      {item.body && <span>{item.body}</span>}
                      <em>{timeAgo(item.createdAt)}</em>
                    </span>
                    {!item.readAt && <i className="notif-dot" aria-hidden="true" />}
                  </button>
                ))}
              </div>
              {unread > 0 && (
                <div className="notif-foot">
                  <button type="button" className="link-btn" onClick={() => void markAllRead()}>
                    Mark all read
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
