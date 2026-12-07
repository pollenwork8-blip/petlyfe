import { Fragment, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input } from '../components/ui/Field'
import { ImageViewer } from '../components/ui/ImageViewer'
import { Note } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import {
  addForumPost,
  addForumReply,
  createForum,
  findForumByEstate,
  findForumOf,
  joinForum,
  leaveForum,
  removeForumPost,
  removeForumReply,
  renameForumMember,
  toggleForumLike,
  useCommunity,
} from '../lib/community'
import { forumSeenAt, markForumSeen, postsSince, useForumSeen } from '../lib/forumSeen'
import { formatAddress } from '../lib/address'
import { readImage } from '../lib/file'
import { timeAgo } from '../lib/format'
import { USERNAME_HINT } from '../lib/username'
import { Icon } from '../lib/icons'
import { usePet } from '../store/PetStore'
import type { FileData, Forum } from '../types'

const MAX_POST = 500
const MAX_REPLY = 280

const initial = (name: string): string => name.trim().charAt(0).toUpperCase() || '?'
const firstName = (name: string): string => name.trim().split(/\s+/)[0] || 'there'
const members = (count: number) => count + (count === 1 ? ' member' : ' members')

type Candidate = { estate: string; name: string; address: string }

export function NeighbourhoodScreen() {
  const { state, session, claimUsername } = usePet()
  const { notify } = useToast()
  const community = useCommunity()

  const email = session ?? ''
  const username = state.acct.username
  // Everything below shows the handle, never the account's owner name.
  const myForum = findForumOf(community.forums, email)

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

  // Composer / comments
  const [composing, setComposing] = useState(false)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<FileData>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [usernameDraft, setUsernameDraft] = useState('')
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const [claiming, setClaiming] = useState(false)

  const homeAddress = formatAddress(state.acct.address)
  const addressReady = Boolean(homeAddress)
  const member = { email, name: username, address: homeAddress }
  const existing = candidate ? findForumByEstate(community.forums, candidate.estate) : undefined
  const feed = myForum ? myForum.posts : []
  const fresh = postsSince(myForum, email, since)
  // Posts arrive newest first, so the divider sits after the last new one.
  const freshIds = new Set(fresh.map((item) => item.id))
  const lastFresh = feed.reduce(
    (last, item, index) => (freshIds.has(item.id) ? index : last),
    -1,
  )
  const forumId = myForum?.id ?? ''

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
    setDrafts({})
    notify('Left ' + myForum.name)
  }

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file, 1024)
    if (!image) return
    setPhoto(image)
  }

  const post = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!myForum) return
    if (!username) {
      notify('Choose your Pet Friends username first')
      return
    }
    const body = text.trim()
    if (!body && !photo) return
    addForumPost(myForum.id, { author: username, email, text: body.slice(0, MAX_POST), photo })
    setText('')
    setPhoto(null)
    setComposing(false)
    notify('Posted to ' + myForum.name)
  }

  const cancelPost = () => {
    setText('')
    setPhoto(null)
    setComposing(false)
  }

  const reply = (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault()
    if (!myForum) return
    if (!username) {
      notify('Choose your Pet Friends username first')
      return
    }
    const body = (drafts[postId] ?? '').trim()
    if (!body) return
    addForumReply(myForum.id, postId, {
      author: username,
      email,
      text: body.slice(0, MAX_REPLY),
    })
    setDrafts((prev) => ({ ...prev, [postId]: '' }))
  }

  const removePost = (id: string) => {
    if (!myForum) return
    removeForumPost(myForum.id, id)
    notify('Post deleted')
  }

  const removeReply = (postId: string, replyId: string) => {
    if (!myForum) return
    removeForumReply(myForum.id, postId, replyId)
  }

  const claim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setClaiming(true)
    const result = await claimUsername(usernameDraft)
    setClaiming(false)
    if (!result.ok) {
      setUsernameError(
        result.reason === 'taken'
          ? 'That username is already taken.'
          : result.reason === 'locked'
            ? 'Your username is already set and can’t be changed.'
            : result.reason === 'offline'
              ? 'Connect to the internet to reserve this username on every device.'
              : 'That username isn’t valid — check the rules below.',
      )
      return
    }
    // Members are shown by their handle from now on, including past posts.
    if (myForum) renameForumMember(myForum.id, email, result.username)
    notify('Username saved — it can’t be changed')
  }

  /** Members are shown by their current handle, falling back to the name on the post. */
  const nameOf = (who: string, fallback: string) =>
    myForum?.members.find((forumMember) => forumMember.email === who)?.name ?? fallback

  const usernameForm = !username && (
    <Card>
      <div className="k">Your Pet Friends username</div>
      <p className="fb-lead">
        Neighbours see this on your posts and comments. Choose it once — it can’t be changed later.
        Posting opens as soon as it’s claimed.
      </p>
      <form onSubmit={claim}>
        <div className="fb-handle">
          <span>@</span>
          <input
            value={usernameDraft}
            onChange={(event) => {
              setUsernameDraft(
                event.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20),
              )
              setUsernameError(null)
            }}
            placeholder="biscuits_dad"
            aria-label="Pet Friends username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
          />
        </div>
        {usernameError && (
          <p className="fb-error" role="alert">
            {usernameError}
          </p>
        )}
        <div style={{ marginTop: 8 }}>
          <Button type="submit" disabled={usernameDraft.length < 3 || claiming}>
            {claiming ? 'Reserving…' : `Claim @${usernameDraft || 'username'}`}
          </Button>
        </div>
        <Note>{USERNAME_HINT}</Note>
      </form>
    </Card>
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

        {usernameForm}

        <Card>
          <p className="fb-lead">
            Enter your estate to start its group, or join it if a neighbour already has — one group
            per estate, and one per person.
          </p>
          <form onSubmit={check}>
            <Field label="Estate / suburb">
              <Input
                name="estate"
                value={estate}
                onChange={(event) => setEstate(event.target.value)}
                placeholder="Riverbend Estate"
                autoComplete="address-level2"
              />
            </Field>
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
              <Note>
                Add your home address in Account before you join or start a group — neighbours see
                which house you are from.
              </Note>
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
            <p className="fb-lead">
              {existing
                ? 'This estate already has a group. Join it to post and reply with your neighbours.'
                : 'No group for ' +
                  candidate.estate +
                  ' yet. You will be its first member, and neighbours who enter the same estate can join.'}
            </p>
            <Button type="button" onClick={() => (existing ? join(existing) : create())}>
              {existing ? 'Join ' + existing.name : 'Create ' + candidate.name}
            </Button>
          </Card>
        )}

        <Card>
          <div className="fb-section-head">
            <b>Groups on PetLyfe</b>
            <span className="note">{community.forums.length}</span>
          </div>
          {community.forums.length === 0 ? (
            <Empty
              icon="users"
              title="No groups yet"
              hint="Start the first one for your estate above."
            />
          ) : (
            community.forums.map((forum) => (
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
          <Note>Join one group — you can leave it later to join another estate.</Note>
        </Card>

        <Card>
          <Note>
            Estate groups and place reviews are saved on this device for now, and every account
            signing in on it shares them. They go live for the whole estate once PetLyfe accounts
            and the community service are connected. Posts are public to group members — there are
            no private messages.
          </Note>
        </Card>

        <ImageViewer
          src={preview}
          alt="Photo from an estate group post"
          onClose={() => setPreview(null)}
        />
      </>
    )
  }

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

      {usernameForm}

      <div className="fb-feed-head">
        <b>Group activity</b>
        <span className="note">
          {fresh.length > 0 && fresh.length + ' new · '}
          {feed.length} {feed.length === 1 ? 'post' : 'posts'}
        </span>
      </div>

      {username && (
      <Card className="fb-composer">
        <div className="fb-composer-top">
          <span className="fb-av">{initial(username)}</span>
          {!composing && (
            <button type="button" className="fb-write" onClick={() => setComposing(true)}>
              What’s on your mind, {firstName(username)}?
            </button>
          )}
        </div>
        {composing && (
          <form onSubmit={post} className="fb-compose">
            <textarea
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={MAX_POST}
              rows={3}
              placeholder={'Share with ' + myForum.name + '…'}
              aria-label="Post to your estate group"
            />
            {photo && (
              <div className="fb-attach">
                <img src={photo.data} alt="Photo attached to your post" decoding="async" />
                <button
                  type="button"
                  className="fb-attach-x"
                  aria-label="Remove photo"
                  onClick={() => setPhoto(null)}
                >
                  ×
                </button>
              </div>
            )}
            <div className="fb-compose-bar">
              <label className="fb-tool">
                <Icon name="camera" size={15} /> Photo
                <input type="file" accept="image/*" hidden onChange={choosePhoto} />
              </label>
              <span className="note">
                {text.length}/{MAX_POST}
              </span>
              <span style={{ display: 'flex', gap: 6 }}>
                <Button variant="ghost" type="button" onClick={cancelPost}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!text.trim() && !photo}>
                  Post
                </Button>
              </span>
            </div>
          </form>
        )}
      </Card>
      )}

      {feed.length === 0 && (
        <Card>
          <Empty
            icon="users"
            title={'No posts in ' + myForum.name + ' yet'}
            hint={
              myForum.members.length > 1
                ? 'Be the first to post — your neighbours will see it here.'
                : 'You are the first member here. Start with a hello, a lost pet or a vet tip.'
            }
          />
        </Card>
      )}

      {feed.map((item, index) => {
        const liked = item.likes.includes(email)
        const count = item.replies.length
        const postAuthor = nameOf(item.email, item.author)
        return (
          <Fragment key={item.id}>
            <Card className="fb-post">
              <div className="fb-post-head">
                <span className="fb-av">{initial(postAuthor)}</span>
                <span className="fb-post-who">
                  <b>{postAuthor}</b>
                  <span>
                    {timeAgo(item.t)} · <Icon name="users" size={10} /> {myForum.name}
                  </span>
                </span>
                {item.email === email && (
                  <button
                    type="button"
                    className="fb-icon-btn"
                    aria-label="Delete post"
                    onClick={() => removePost(item.id)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                )}
              </div>

              {item.text && <p className="fb-post-text">{item.text}</p>}

              {item.photo && (
                <button
                  type="button"
                  className="fb-post-photo"
                  onClick={() => setPreview(item.photo?.data ?? null)}
                  aria-label={'Open photo in post by ' + postAuthor}
                >
                  <img
                    src={item.photo.data}
                    alt={'Photo in post by ' + postAuthor}
                    loading="lazy"
                    decoding="async"
                  />
                </button>
              )}

              {(item.likes.length > 0 || count > 0) && (
                <div className="fb-stats">
                  <span>
                    {item.likes.length > 0 && (
                      <>
                        <Icon name="paw" size={12} /> {item.likes.length}
                      </>
                    )}
                  </span>
                  <span>
                    {count > 0 && count + (count === 1 ? ' comment' : ' comments')}
                  </span>
                </div>
              )}

              <div className="fb-actions">
                <button
                  type="button"
                  className={liked ? 'on' : undefined}
                  aria-pressed={liked}
                  onClick={() => toggleForumLike(myForum.id, item.id, email)}
                >
                  <Icon name="paw" size={16} /> {liked ? 'Liked' : 'Like'}
                </button>
                <button
                  type="button"
                  onClick={() => document.getElementById('comment-' + item.id)?.focus()}
                >
                  <Icon name="comment" size={16} /> Comment
                </button>
              </div>

              {count > 0 && (
                <div className="fb-comments">
                  {item.replies.map((itemReply) => {
                    const replyAuthor = nameOf(itemReply.email, itemReply.author)
                    return (
                      <div className="fb-comment" key={itemReply.id}>
                        <span className="fb-av sm">{initial(replyAuthor)}</span>
                        <div className="fb-bubble">
                          <div className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>
                            <b>{replyAuthor}</b>
                            {itemReply.email === email && (
                              <button
                                type="button"
                                className="fb-x"
                                aria-label="Delete comment"
                                onClick={() => removeReply(item.id, itemReply.id)}
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <p>{itemReply.text}</p>
                          <span className="fb-bubble-time">{timeAgo(itemReply.t)}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {username && (
                <form className="fb-comment-form" onSubmit={(event) => reply(event, item.id)}>
                  <span className="fb-av sm">{initial(username)}</span>
                  <input
                    id={'comment-' + item.id}
                    value={drafts[item.id] ?? ''}
                    onChange={(event) =>
                      setDrafts((prev) => ({ ...prev, [item.id]: event.target.value }))
                    }
                    maxLength={MAX_REPLY}
                    placeholder="Write a comment…"
                    aria-label={'Comment on ' + postAuthor + '’s post'}
                  />
                  {(drafts[item.id] ?? '').trim() && <Button type="submit">Post</Button>}
                </form>
              )}
            </Card>
            {index === lastFresh && (
              <div className="fb-caught" role="separator">
                <span>You’re all caught up</span>
              </div>
            )}
          </Fragment>
        )
      })}

      <Card>
        <Note>
          Estate groups and place reviews are saved on this device for now, and every account signing
          in on it shares them. They go live for the whole estate once PetLyfe accounts and the
          community service are connected. Posts are public to group members — there are no private
          messages.
        </Note>
      </Card>

      <ImageViewer
        src={preview}
        alt="Photo from an estate group post"
        onClose={() => setPreview(null)}
      />
    </>
  )
}
