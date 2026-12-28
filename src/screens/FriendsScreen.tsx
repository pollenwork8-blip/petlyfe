import { useEffect, useState } from 'react'
import { Segmented } from '../components/ui/Segmented'
import { TIMELINE_ID } from '../lib/community'
import { FriendsTimeline } from './friends/Timeline'
import { Places } from './friends/Places'
import { NeighbourhoodScreen } from './NeighbourhoodScreen'

type View = 'timeline' | 'groups' | 'places'

export type FriendsTarget = { forumId: string; postId: string }

/** The open feed opens by default; a post in an estate group opens Groups. */
const viewFor = (target?: FriendsTarget | null): View =>
  target && target.forumId && target.forumId !== TIMELINE_ID ? 'groups' : 'timeline'

/**
 * Friends opens on the open timeline, so a new account has a feed from the
 * first look. Estate groups and pet friendly places stay one tap away under
 * Groups and Places. A notification opens the feed that holds its post.
 * Friends is free for every signed-in account.
 */
export function FriendsScreen({
  target,
  hello,
  onHelloDone,
}: {
  target?: FriendsTarget | null
  /** Show the first-run hello prompt after pet setup. */
  hello?: boolean
  onHelloDone?: () => void
}) {
  const [view, setView] = useState<View>(() => viewFor(target))
  const [placeId, setPlaceId] = useState<string | null>(null)

  useEffect(() => {
    if (target) setView(viewFor(target))
  }, [target])

  const changeView = (next: View) => {
    setPlaceId(null)
    setView(next)
  }

  const openPlaces = (id?: string) => {
    setPlaceId(id ?? null)
    setView('places')
  }

  return (
    <div className="friends-page">
      <Segmented
        options={[
          { value: 'timeline', label: 'Timeline', icon: 'comment' },
          { value: 'groups', label: 'Groups', icon: 'home' },
          { value: 'places', label: 'Places', icon: 'pin' },
        ]}
        value={view}
        onChange={changeView}
      />
      {view === 'timeline' && (
        <FriendsTimeline
          target={target}
          hello={hello}
          onHelloDone={onHelloDone}
          onOpenPlaces={openPlaces}
        />
      )}
      {view === 'groups' && <NeighbourhoodScreen target={target} />}
      {view === 'places' && <Places initialPlaceId={placeId} />}
    </div>
  )
}
