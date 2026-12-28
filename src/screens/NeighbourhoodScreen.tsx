import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { PlaceField } from '../components/ui/AddressFields'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input } from '../components/ui/Field'
import { Note } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { UsernameForm } from '../components/ui/UsernameForm'
import {
  TIMELINE_ID,
  createForum,
  findForumByEstate,
  findForumOf,
  joinForum,
  leaveForum,
  renameMember,
  useCommunity,
  visiblePosts,
} from '../lib/community'
import { forumSeenAt, markForumSeen, postsSince, useForumSeen } from '../lib/forumSeen'
import { formatAddress } from '../lib/address'
import { Icon } from '../lib/icons'
import { usePet } from '../store/PetStore'
import type { Forum } from '../types'
import { PostCard } from './friends/PostCard'
import { PostComposer } from './friends/PostComposer'

const initial = (name: string): string => name.trim().charAt(0).toUpperCase() || '?'
const firstName = (name: string): string => name.trim().split(/\s+/)[0] || 'there'
const members = (count: number) => count + (count === 1 ? ' member' : ' members')

type Candidate = { estate: string; name: string; address: string }

export function NeighbourhoodScreen({
  target,
}: {
  target?: { forumId: string; postId: string } | null
} = {}) {
  const { state, session } = usePet()
  const { notify } = useToast()
  const community = useCommunity()

  const email = session ?? ''
  const username = state.acct.username
  // Posts carry the account id, so ownership never depends on an email address.
  const myId = community.userId ?? ''
  // Members are stored by handle; the first name and badge come from member profiles.
  const myForum = findForumOf(community.forums, myId)

  // Opening the group clears its Friends badge, so the moment of arrival is
  // frozen for this visit: the "new" count and the divider must not move as
  // the screen marks the group read.
  const seen = useForumSeen()
  const [visitStart] = useState(() => new Date().toISOString())
  const [since] = useState(() => (myForum ? forumSeenAt(seen, email, myForum.id) : null))

  // Finder / creator — the street address is managed on the account.
  const [estate, setEstate] = useState('')
  const [forumName, setForumName] = useState('')
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)

  // Composer
  const [composing, setComposing] = useState(false)
  // Your own profile picture comes first; the pet photo stays as the fallback.
  const myPhoto = community.profiles[myId]?.photo || state.pet.photo?.data || null

  const homeAddress = formatAddress(state.acct.address)
  const addressReady = Boolean(homeAddress)
  const member = { email, name: username, address: homeAddress }
  const existing = candidate ? findForumByEstate(community.forums, candidate.estate) : undefined
  const feed = visiblePosts(community, myForum ? myForum.posts : [])
  const jumpId = target?.postId ?? ''
  const jumpThere = Boolean(jumpId) && feed.some((item) => item.id === jumpId)
  const fresh = visiblePosts(community, postsSince(myForum, myId, since))
  // Posts arrive newest first, so the divider sits after the last new one.
  const freshIds = new Set(fresh.map((item) => item.id))
  const lastFresh = feed.reduce(
    (last, item, index) => (freshIds.has(item.id) ? index : last),
    -1,
  )
  const forumId = myForum?.id ?? ''
  // The open timeline is not an estate group, so it is never listed or joined here.
  const groups = community.forums.filter((forum) => forum.id !== TIMELINE_ID)

  // Arrival marks the group read. The marker keeps moving while the feed is
  // open, because a post that lands from a neighbour's account is on screen as
  // it arrives — it must never badge the tab behind the reader, nor pop up as
  // new on the way out. The visit's own `since` snapshot above never moves, so
  // the "new" count and the divider stay put for this visit.
  const latest = feed.reduce((newest, item) => (item.t > newest ? item.t : newest), '')
  useEffect(() => {
    if (!forumId) return
    markForumSeen(email, forumId, visitStart)
    if (latest) markForumSeen(email, forumId, latest)
  }, [email, forumId, visitStart, latest])

  // A notification opens the app at its post: move it into view once it is here.
  useEffect(() => {
    if (!jumpId || !jumpThere) return
    document.getElementById('post-' + jumpId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [jumpId, jumpThere, target])

  const check = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const estateValue = estate.trim()
    if (!estateValue || !addressReady) return
    setCandidate({
      estate: estateValue,
      name: forumName.trim() || estateValue,
      address: homeAddress,
    })
  }

  const create = () => {
    if (!candidate) return
    if (!username) {
      notify('Choose your Pet Friends username first')
      return
    }
    const result = createForum({ ...candidate, member })
    if (!result.ok) {
      if (result.reason === 'exists') {
        setCandidate({ ...candidate })
        notify(result.forum.name + ' already exists — join it instead')
      } else if (result.reason === 'taken') {
        notify('You already belong to ' + result.forum.name)
      } else {
        notify('Enter an estate name to start a forum')
      }
      return
    }
    setCandidate(null)
    setEstate('')
    setForumName('')
    notify('Started ' + result.forum.name)
  }

  const join = (forum: Forum) => {
    if (!addressReady) {
      notify('Add your home address in Account first')
      return
    }
    if (!username) {
      notify('Choose your Pet Friends username first')
      return
    }
    const result = joinForum(forum.id, member)
    if (!result.ok) {
      notify(
        result.reason === 'taken'
          ? 'You already belong to ' + result.forum.name + ' — leave it first'
          : 'That forum is no longer available',
      )
      return
    }
    setCandidate(null)
    notify('Joined ' + result.forum.name)
  }

  const leave = () => {
    if (!myForum) return
    if (!confirmLeave) {
      setConfirmLeave(true)
      return
    }
    leaveForum(myForum.id, email)
    setConfirmLeave(false)
    notify('Left ' + myForum.name)
  }

  /** Empty states use this: open the composer when a username is set, else show the form. */
  const startPost = () => {
    if (!username) {
      document.getElementById('group-username')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setComposing(true)
    document.getElementById('group-composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  /** The "No groups yet" empty state sends the reader to the estate field above. */
  const focusEstate = () => {
    const field = document.querySelector<HTMLInputElement>('input[name="estate"]')
    if (!field) return
    field.scrollIntoView({ behavior: 'smooth', block: 'center' })
    field.focus({ preventScroll: true })
  }

  /** Members are shown by their current handle, falling back to the name on the post. */
  const nameOf = (who: string, fallback: string) =>
    myForum?.members.find((forumMember) => forumMember.email === who)?.name ?? fallback

  const usernameForm = !username && (
    <UsernameForm
      onClaimed={(claimed) => {
        // Members are shown by their handle from now on, including past posts.
        renameMember(claimed)
      }}
    />
  )

  if (!myForum) {
    return (
      <>
        <section className="fb-head">
          <div className="fb-cover">
            <img src="/home/hero-poster.webp" alt="" aria-hidden="true" />
          </div>
          <div className="fb-body">
            <h2>Find your neighbourhood group</h2>
            <p className="fb-meta">
              <Icon name="users" size={12} /> Pet parents in your estate, on one feed
            </p>
          </div>
        </section>

        <div id="group-username">{usernameForm}</div>

        <Card>
          <form onSubmit={check}>
            <PlaceField
              name="estate"
              label="Estate / suburb"
              value={estate}
              onChange={setEstate}
              placeholder="Riverbend Estate"
              autoComplete="address-level2"
            />
            <Field label="Group name (optional)">
              <Input
                name="forum"
                value={forumName}
                onChange={(event) => setForumName(event.target.value)}
                placeholder={estate.trim() || 'Defaults to your estate name'}
              />
            </Field>
            <div style={{ marginTop: 8 }}>
              <Button type="submit" disabled={!addressReady || estate.trim().length < 2}>
                Find or start group
              </Button>
            </div>
            {!addressReady && (
              <Note>Add your home address in Account first.</Note>
            )}
          </form>
        </Card>

        {candidate && (
          <Card>
            <div className="fb-group">
              <span className="fb-group-av">{initial(existing?.name ?? candidate.name)}</span>
              <span className="fb-group-who">
                <b>{existing ? existing.name : candidate.name}</b>
                <span className="note">
                  {existing
                    ? existing.estate + ' · ' + members(existing.members.length)
                    : 'New group · ' + candidate.estate}
                </span>
              </span>
            </div>
            <Button type="button" onClick={() => (existing ? join(existing) : create())}>
              {existing ? 'Join ' + existing.name : 'Create ' + candidate.name}
            </Button>
          </Card>
        )}

        <Card>
          <div className="fb-section-head">
            <b>
              <Icon name="home" size={14} />
              Estate groups
            </b>
            <span className="fb-count-chip">
              <Icon name="users" size={11} />
              {groups.length}
            </span>
          </div>
          {groups.length === 0 ? (
            <Empty
              icon="users"
              title="No groups yet"
              hint="Start the first one for your estate above."
              action={
                <Button type="button" variant="ghost" onClick={focusEstate}>
                  Find your estate group
                </Button>
              }
            />
          ) : (
            groups.map((forum) => (
              <div className="fb-group" key={forum.id}>
                <span className="fb-group-av">{initial(forum.name)}</span>
                <span className="fb-group-who">
                  <b>{forum.name}</b>
                  <span className="note">
                    {forum.estate} · {members(forum.members.length)}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => join(forum)}
                  disabled={!addressReady}
                >
                  Join
                </Button>
              </div>
            ))
          )}
        </Card>
      </>
    )
  }

  const placeIdeas = Array.from(
    new Set(
      [myForum.estate, ...state.places.map((place) => place.name.trim())].filter(Boolean),
    ),
  )

  return (
    <>
      <section className="fb-groupbar">
        <span className="fb-group-av lg">{initial(myForum.name)}</span>
        <div className="fb-groupbar-who">
          <h2>{myForum.name}</h2>
          <p className="fb-groupbar-meta">
            <Icon name="users" size={12} />
            {members(myForum.members.length) + ' · ' + myForum.estate}
          </p>
          <p className="fb-groupbar-meta">
            <Icon name="user" size={12} />
            {username ? 'You · posting as @' + username : 'You are a member'}
          </p>
        </div>
        <button type="button" className="fb-leave" onClick={leave}>
          {confirmLeave ? 'Confirm leave' : 'Leave'}
        </button>
      </section>

      <div id="group-username">{usernameForm}</div>

      <div className="fb-feed-head">
        <b>Group activity</b>
        <span className="note">
          {fresh.length > 0 && fresh.length + ' new · '}
          {feed.length} {feed.length === 1 ? 'post' : 'posts'}
        </span>
      </div>

      {username && (
        <PostComposer
          id="group-composer"
          forumId={myForum.id}
          forumName={myForum.name}
          username={username}
          petPhoto={myPhoto}
          prompt={'What’s on your mind, ' + firstName(username) + '?'}
          placeholder={'Share with ' + myForum.name + '…'}
          audience="Members can see this."
          ariaLabel="Post to your estate group"
          places={placeIdeas}
          composing={composing}
          onComposingChange={setComposing}
        />
      )}

      {feed.length === 0 && (
        <Card>
          <Empty
            icon="users"
            title={'No posts in ' + myForum.name + ' yet'}
            hint={
              myForum.members.length > 1
                ? 'Be the first to post.'
                : 'You are the first member here.'
            }
            action={
              <Button type="button" variant="ghost" onClick={startPost}>
                Write a post
              </Button>
            }
          />
        </Card>
      )}

      {feed.map((item, index) => (
        <Fragment key={item.id}>
          <PostCard
            forumId={myForum.id}
            item={item}
            myUsername={username}
            myPhoto={myPhoto}
            nameOf={nameOf}
            groupName={myForum.name}
            jump={item.id === jumpId}
          />
          {index === lastFresh && (
            <div className="fb-caught" role="separator">
              <span>You’re all caught up</span>
            </div>
          )}
        </Fragment>
      ))}
    </>
  )
}
