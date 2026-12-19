import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Empty } from '../../components/ui/Empty'
import { ImageViewer } from '../../components/ui/ImageViewer'
import { useToast } from '../../components/ui/Toast'
import { UsernameForm } from '../../components/ui/UsernameForm'
import {
  TIMELINE_ID,
  addForumPost,
  addForumReply,
  isBlocked,
  removeForumPost,
  removeForumReply,
  toggleForumLike,
  useCommunity,
  visiblePosts,
} from '../../lib/community'
import { readImage } from '../../lib/file'
import { timeAgo } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { usePet } from '../../store/PetStore'
import { UpcomingEvents } from '../activity/UpcomingEvents'
import { PostMenu } from './PostMenu'
import type { FileData } from '../../types'

const MAX_POST = 500
const MAX_REPLY = 280

const initial = (name: string): string => name.trim().charAt(0).toUpperCase() || '?'
const firstName = (name: string): string => name.trim().split(/\s+/)[0] || 'there'

/** The open feed. Everyone with an account can read it, like it and comment. */
export function FriendsTimeline() {
  const { state, session } = usePet()
  const { notify } = useToast()
  const community = useCommunity()

  const email = session ?? ''
  const myId = community.userId ?? ''
  const username = state.acct.username
  const forum = community.forums.find((item) => item.id === TIMELINE_ID)
  const feed = visiblePosts(community, forum?.posts ?? [])

  const [composing, setComposing] = useState(false)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<FileData>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file, 1024)
    if (!image) return
    setPhoto(image)
  }

  const cancelPost = () => {
    setText('')
    setPhoto(null)
    setComposing(false)
  }

  /** Empty states use this: open the composer when a username is set, else show the form. */
  const startPost = () => {
    if (!username) {
      document.getElementById('friends-username')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setComposing(true)
    document.getElementById('friends-timeline-composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const post = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!forum || !username) return
    const body = text.trim()
    if (!body && !photo) return
    addForumPost(forum.id, { author: username, email, text: body.slice(0, MAX_POST), photo })
    setText('')
    setPhoto(null)
    setComposing(false)
    notify('Posted to Friends')
  }

  const reply = (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault()
    if (!forum || !username) return
    const body = (drafts[postId] ?? '').trim()
    if (!body) return
    addForumReply(forum.id, postId, { author: username, email, text: body.slice(0, MAX_REPLY) })
    setDrafts((prev) => ({ ...prev, [postId]: '' }))
  }

  return (
    <>
      {!username && (
        <div id="friends-username">
          <UsernameForm intro="Choose a Pet Friends username to post, like and comment." />
        </div>
      )}

      {username && (
        <Card className="fb-composer" id="friends-timeline-composer">
          <div className="fb-composer-top">
            <span className="fb-av">{initial(username)}</span>
            {!composing && (
              <button type="button" className="fb-write" onClick={() => setComposing(true)}>
                What’s new, {firstName(username)}?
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
                placeholder="Share something with everyone…"
                aria-label="Post to the Friends timeline"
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
                <span className="note">Everyone with an account can see this.</span>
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

      {feed.map((item) => {
        const liked = item.likes.includes(myId)
        const replies = item.replies.filter((reply) => !isBlocked(community, reply.email))
        const count = replies.length
        return (
          <Card className="fb-post" key={item.id}>
            <div className="fb-post-head">
              <span className="fb-av">{initial(item.author)}</span>
              <span className="fb-post-who">
                <b>{item.author}</b>
                <span>{timeAgo(item.t)}</span>
              </span>
              {item.email === myId && (
                <button
                  type="button"
                  className="fb-icon-btn"
                  aria-label="Delete post"
                  onClick={() => {
                    if (!forum) return
                    removeForumPost(forum.id, item.id)
                    notify('Post deleted')
                  }}
                >
                  <Icon name="trash" size={15} />
                </button>
              )}
              {item.email && item.email !== myId && (
                <PostMenu postId={item.id} authorId={item.email} author={item.author} />
              )}
            </div>

            {item.text && <p className="fb-post-text">{item.text}</p>}

            {item.photo && (
              <button
                type="button"
                className="fb-post-photo"
                onClick={() => setPreview(item.photo?.data ?? null)}
                aria-label={'Open photo in post by ' + item.author}
              >
                <img
                  src={item.photo.data}
                  alt={'Photo in post by ' + item.author}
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
                <span>{count > 0 && count + (count === 1 ? ' comment' : ' comments')}</span>
              </div>
            )}

            <div className="fb-actions">
              <button
                type="button"
                className={liked ? 'on' : undefined}
                aria-pressed={liked}
                onClick={() => {
                  if (!forum) return
                  toggleForumLike(forum.id, item.id, email)
                }}
              >
                <Icon name="paw" size={16} /> {liked ? 'Liked' : 'Like'}
              </button>
              <button
                type="button"
                onClick={() => document.getElementById('tl-comment-' + item.id)?.focus()}
              >
                <Icon name="comment" size={16} /> Comment
              </button>
            </div>

            {count > 0 && (
              <div className="fb-comments">
                {replies.map((itemReply) => (
                  <div className="fb-comment" key={itemReply.id}>
                    <span className="fb-av sm">{initial(itemReply.author)}</span>
                    <div className="fb-bubble">
                      <div className="row" style={{ justifyContent: 'flex-start', gap: 6 }}>
                        <b>{itemReply.author}</b>
                        {itemReply.email === myId && (
                          <button
                            type="button"
                            className="fb-x"
                            aria-label="Delete comment"
                            onClick={() => {
                              if (!forum) return
                              removeForumReply(forum.id, item.id, itemReply.id)
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <p>{itemReply.text}</p>
                      <span className="fb-bubble-time">{timeAgo(itemReply.t)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {username && (
              <form className="fb-comment-form" onSubmit={(event) => reply(event, item.id)}>
                <span className="fb-av sm">{initial(username)}</span>
                <input
                  id={'tl-comment-' + item.id}
                  value={drafts[item.id] ?? ''}
                  onChange={(event) =>
                    setDrafts((prev) => ({ ...prev, [item.id]: event.target.value }))
                  }
                  maxLength={MAX_REPLY}
                  placeholder="Write a comment…"
                  aria-label={'Comment on ' + item.author + '’s post'}
                />
                {(drafts[item.id] ?? '').trim() && <Button type="submit">Post</Button>}
              </form>
            )}
          </Card>
        )
      })}

      <UpcomingEvents onStart={startPost} />

      <ImageViewer
        src={preview}
        alt="Photo from a post"
        onClose={() => setPreview(null)}
      />
    </>
  )
}
