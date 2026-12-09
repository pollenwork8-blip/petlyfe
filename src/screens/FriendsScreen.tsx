import { useState } from 'react'
import { Segmented } from '../components/ui/Segmented'
import { SectionTitle } from '../components/ui/SectionTitle'
import { FriendsTimeline } from './friends/Timeline'
import { NeighbourhoodScreen } from './NeighbourhoodScreen'

type View = 'timeline' | 'groups'

/**
 * Friends opens on the open timeline, so a new account has a feed from the
 * first look. Estate groups stay one tap away under Groups.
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
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'timeline' ? (
        <FriendsTimeline onChooseUsername={() => setView('groups')} />
      ) : (
        <NeighbourhoodScreen />
      )}
    </>
  )
}
