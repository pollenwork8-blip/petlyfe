import { useState } from 'react'
import { Segmented } from '../components/ui/Segmented'
import { SectionTitle } from '../components/ui/SectionTitle'
import { FriendsTimeline } from './friends/Timeline'
import { Places } from './friends/Places'
import { NeighbourhoodScreen } from './NeighbourhoodScreen'

type View = 'timeline' | 'groups' | 'places'

/**
 * Friends opens on the open timeline, so a new account has a feed from the
 * first look. Estate groups and pet friendly places stay one tap away under
 * Groups and Places.
 */
export function FriendsScreen() {
  const [view, setView] = useState<View>('timeline')

  return (
    <>
      <SectionTitle>Friends</SectionTitle>
      <Segmented
        options={[
          { value: 'timeline', label: 'Timeline' },
          { value: 'groups', label: 'Groups' },
          { value: 'places', label: 'Places' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'timeline' && <FriendsTimeline />}
      {view === 'groups' && <NeighbourhoodScreen />}
      {view === 'places' && <Places />}
    </>
  )
}
