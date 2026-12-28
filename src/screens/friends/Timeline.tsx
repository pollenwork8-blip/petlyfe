import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { Note } from '../../components/ui/Tag'
import { UsernameForm } from '../../components/ui/UsernameForm'
import { formatAddress } from '../../lib/address'
import { TIMELINE_ID, useCommunity, visiblePosts } from '../../lib/community'
import { Icon } from '../../lib/icons'
import { usePet } from '../../store/PetStore'
import { UpcomingEvents } from '../activity/UpcomingEvents'
import { FeedPlaces } from './FeedPlaces'
import { PostCard } from './PostCard'
import { PostComposer } from './PostComposer'

const firstName = (name: string): string => name.trim().split(/\s+/)[0] || 'there'

const PROMPTS = [
  'What made your pet happy today?',
  'Where is your favourite walk?',
  'What is your pet’s funniest habit?',
  'What tip helped you this week?',
  'Who did you meet on your last walk?',
]
const prompt = PROMPTS[Math.floor(Date.now() / 86400000) % PROMPTS.length]
const SHORT_FEED = 5

/** The open feed. Everyone with an account can read it, like it and comment. */
export function FriendsTimeline({
  target,
  hello = false,
  onHelloDone,
  onOpenPlaces,
}: {
  target?: { forumId: string; postId: string } | null
  /** First-run prompt to post a hello after pet setup. */
  hello?: boolean
  onHelloDone?: () => void
  onOpenPlaces: (placeId?: string) => void
}) {
  const { state } = usePet()
  const community = useCommunity()

  const username = state.acct.username
  const forum = community.forums.find((item) => item.id === TIMELINE_ID)
  const feed = visiblePosts(community, forum?.posts ?? [])
  // Your own profile picture comes first; the pet photo stays as the fallback.
  const myPhoto = community.profiles[community.userId ?? '']?.photo || state.pet.photo?.data || null

  const [composing, setComposing] = useState(false)
  const jumpId = target?.postId ?? ''
  const jumpThere = Boolean(jumpId) && feed.some((item) => item.id === jumpId)

  // Once a username is set, the hello prompt opens the post box with a draft.
  useEffect(() => {
    if (hello && username) setComposing(true)
  }, [hello, username])

  const skipHello = () => {
    setComposing(false)
    onHelloDone?.()
  }

  const pet = state.pet.name.trim()
  const helloText = pet ? 'Hi everyone! This is ' + pet + '. 👋' : 'Hi everyone! 👋'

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
      {hello && (
        <Card className="hello-card">
          <div className="k with-ic">
            <Icon name="users" size={12} />
            <span>Say hi</span>
          </div>
          <div className="hello-title">Say hello to your neighbours</div>
          <Note>
            {username
              ? 'Write a short hello in the box below, then tap Post. You can change it first.'
              : 'Choose a username below, then write a short hello for your first post.'}
          </Note>
          <div className="hello-actions">
            <Button type="button" variant="ghost" onClick={skipHello}>
              Not now
            </Button>
          </div>
        </Card>
      )}

      {!username && (
        <div id="friends-username">
          <UsernameForm intro="Choose a Pet Friends username to post, like and comment." />
        </div>
      )}

      {username && (
        <PostComposer
          key={hello ? 'hello' : 'post'}
          id="friends-timeline-composer"
          forumId={forum?.id ?? TIMELINE_ID}
          forumName="Friends"
          username={username}
          petPhoto={myPhoto}
          prompt={'What’s new, ' + firstName(username) + '?'}
          placeholder="Share something with everyone…"
          audience="Everyone can see this."
          ariaLabel="Post to the Friends timeline"
          places={placeIdeas}
          composing={composing}
          onComposingChange={setComposing}
          initialText={hello ? helloText : ''}
          onPosted={() => {
            if (hello) onHelloDone?.()
          }}
        />
      )}

      {!hello && (
        <Card className="fb-prompt">
          <span className="fb-prompt-ic" aria-hidden="true">
            <Icon name="sparkle" size={14} />
          </span>
          <div className="fb-prompt-copy">
            <span className="k">Prompt</span>
            <p>{prompt}</p>
          </div>
          <Button type="button" variant="ghost" className="fb-prompt-write" onClick={() => startPost()}>
            Write
          </Button>
        </Card>
      )}

      <div className="fb-feed-head">
        <b>
          <Icon name="sparkle" size={14} />
          Latest
        </b>
        <span className="fb-count-chip">
          <Icon name="comment" size={11} />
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

      {feed.length < SHORT_FEED && (
        <>
          <UpcomingEvents onStart={startPost} />
          <FeedPlaces onOpenPlaces={onOpenPlaces} />
        </>
      )}
    </>
  )
}
