import { useEffect, useState } from 'react'
import { Card } from '../components/ui/Card'
import { CareLock } from '../components/ui/CareLock'
import { Segmented } from '../components/ui/Segmented'
import { Note } from '../components/ui/Tag'
import { TIMELINE_ID, refreshCommunity } from '../lib/community'
import { usePlan } from '../lib/plus'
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
 */
export function FriendsScreen({
  target,
  hello,
  onHelloDone,
  onOpenCare,
}: {
  target?: FriendsTarget | null
  /** Show the first-run hello prompt after pet setup. */
  hello?: boolean
  onHelloDone?: () => void
  /** Open the PetLyfe Care card in Account. */
  onOpenCare?: () => void
}) {
  const plan = usePlan()
  const [view, setView] = useState<View>(() => viewFor(target))
  const [placeId, setPlaceId] = useState<string | null>(null)

  useEffect(() => {
    if (target) setView(viewFor(target))
  }, [target])

  // Friends lives in the cloud. Once Care is on (including the free 3 months),
  // read the feeds again so they show at once.
  useEffect(() => {
    if (plan.ready && plan.active) refreshCommunity()
  }, [plan.ready, plan.active])

  if (!plan.ready) {
    return (
      <Card>
        <Note>Checking PetLyfe Care…</Note>
      </Card>
    )
  }

  if (!plan.active) {
    return (
      <div className="friends-page">
        <CareLock title="Friends is part of PetLyfe Care" onOpenCare={onOpenCare}>
          Posts, groups, comments, likes and place reviews are saved in the cloud. With PetLyfe
          Care you can join in on any phone. Your first 3 months are free. Phone-only features stay
          free.
        </CareLock>
      </div>
    )
  }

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
