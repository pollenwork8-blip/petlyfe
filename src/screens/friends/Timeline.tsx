import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { UsernameForm } from '../../components/ui/UsernameForm'
import { formatAddress } from '../../lib/address'
import { TIMELINE_ID, useCommunity, visiblePosts } from '../../lib/community'
import { usePet } from '../../store/PetStore'
import { UpcomingEvents } from '../activity/UpcomingEvents'
import { PostCard } from './PostCard'
import { PostComposer } from './PostComposer'

const firstName = (name: string): string => name.trim().split(/\s+/)[0] || 'there'

/** The open feed. Everyone with an account can read it, like it and comment. */
export function FriendsTimeline({
  target,
}: {
  target?: { forumId: string; postId: string } | null
}) {
  const { state } = usePet()
  const community = useCommunity()

  const username = state.acct.username
  const forum = community.forums.find((item) => item.id === TIMELINE_ID)
  const feed = visiblePosts(community, forum?.posts ?? [])
  const myPhoto = state.pet.photo?.data ?? null

  const [composing, setComposing] = useState(false)
  const jumpId = target?.postId ?? ''
  const jumpThere = Boolean(jumpId) && feed.some((item) => item.id === jumpId)

  // A notification opens the app at its post: move it into view once it is here.
  useEffect(() => {
    if (!jumpId || !jumpThere) return
    document.getElementById('post-' + jumpId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [jumpId, jumpThere, target])

  const home = formatAddress(state.acct.address)
  const placeIdeas = Array.from(
    new Set([...state.places.map((place) => place.name.trim()), home].filter(Boolean)),
  )

  /** Empty states use this: open the composer when a username is set, else show the form. */
  const startPost = () => {
    if (!username) {
      document.getElementById('friends-username')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setComposing(true)
    document.getElementById('friends-timeline-composer')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }

  return (
    <>
      {!username && (
        <div id="friends-username">
          <UsernameForm intro="Choose a Pet Friends username to post, like and comment." />
        </div>
      )}

      {username && (
        <PostComposer
          id="friends-timeline-composer"
          forumId={forum?.id ?? TIMELINE_ID}
          forumName="Friends"
          username={username}
          petPhoto={myPhoto}
          prompt={'What’s new, ' + firstName(username) + '?'}
          placeholder="Share something with everyone…"
          audience="Everyone with an account can see this."
          ariaLabel="Post to the Friends timeline"
          places={placeIdeas}
          composing={composing}
          onComposingChange={setComposing}
        />
      )}

      <div className="fb-feed-head">
        <b>Latest</b>
        <span className="note">
          {feed.length} {feed.length === 1 ? 'post' : 'posts'}
        </span>
      </div>

      {feed.length === 0 && (
        <Card>
          <Empty
            icon="users"
            title="No posts yet"
            hint="Start the conversation."
            action={
              <Button type="button" variant="ghost" onClick={startPost}>
                Start a post
              </Button>
            }
          />
        </Card>
      )}

      {feed.map((item) => (
        <PostCard
          key={item.id}
          forumId={forum?.id ?? TIMELINE_ID}
          item={item}
          myUsername={username}
          myPhoto={myPhoto}
          jump={item.id === jumpId}
        />
      ))}

      <UpcomingEvents onStart={startPost} />
    </>
  )
}
