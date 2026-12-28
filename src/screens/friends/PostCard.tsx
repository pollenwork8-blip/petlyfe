import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { FoundingBadge } from '../../components/ui/FoundingBadge'
import { ImageViewer } from '../../components/ui/ImageViewer'
import { useToast } from '../../components/ui/Toast'
import {
  addForumReply,
  isBlocked,
  removeForumPost,
  removeForumReply,
  toggleForumLike,
  useCommunity,
} from '../../lib/community'
import { timeAgo } from '../../lib/format'
import { Icon } from '../../lib/icons'
import { feelingEmoji } from '../../lib/postMeta'
import { usePet } from '../../store/PetStore'
import type { ForumPost } from '../../types'
import { PostAvatar } from './PostAvatar'
import { PostMenu } from './PostMenu'

type PostCardProps = {
  forumId: string
  item: ForumPost
  /** The signed-in account's handle, for the comment form avatar and replies. */
  myUsername: string
  /** Your own profile picture, or the active pet's photo when none is set. */
  myPhoto?: string | null
  /** Groups show the member's current handle, even on older posts. */
  nameOf?: (who: string, fallback: string) => string
  /** Group name shown beside the post time. */
  groupName?: string
  /** True when a notification sent the reader to this post. */
  jump?: boolean
}

/** One post in a feed: author pet photo, feeling, place, photo, likes and comments. */
export function PostCard({
  forumId,
  item,
  myUsername,
  myPhoto,
  nameOf,
  groupName,
  jump = false,
}: PostCardProps) {
  const { session } = usePet()
  const { notify } = useToast()
  const community = useCommunity()
  const email = session ?? ''
  const myId = community.userId ?? ''
  const [preview, setPreview] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  // Feeds show the first name from the member profile, then the @ handle. A
  // person without a profile yet keeps the handle the post carries.
  const profile = item.email ? community.profiles[item.email] : undefined
  const handle = nameOf ? nameOf(item.email, item.author) : item.author
  const author = profile?.name || handle
  const showHandle = Boolean(profile?.name && handle)
  const mine = Boolean(myId) && item.email === myId
  const authorPhoto =
    profile?.photo || (mine ? (myPhoto ?? item.petPhoto ?? null) : (item.petPhoto ?? null))
  const liked = item.likes.includes(myId)
  const replies = item.replies.filter((reply) => !isBlocked(community, reply.email))
  const count = replies.length
  const emoji = item.feeling ? feelingEmoji(item.feeling) : ''

  const reply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = draft.trim()
    if (!body || !myUsername) return
    addForumReply(forumId, item.id, {
      author: myUsername,
      email,
      text: body.slice(0, 280),
    })
    setDraft('')
  }

  return (
    <>
      <Card className={jump ? 'fb-post post-jump' : 'fb-post'} id={'post-' + item.id}>
        <div className="fb-post-head">
          <PostAvatar name={author} photo={authorPhoto} />
          <div className="fb-post-who">
            <div className="fb-post-name-row">
              <b>{author}</b>
              {profile?.founding && <FoundingBadge />}
              {mine && <span className="fb-you">You</span>}
            </div>
            <span>
              {showHandle && (
                <>
                  <span className="fb-at">@{handle}</span>
                  <i className="fb-dot">·</i>
                </>
              )}
              {timeAgo(item.t)}
              {groupName && (
                <>
                  <i className="fb-dot">·</i>
                  <Icon name="users" size={10} /> {groupName}
                </>
              )}
            </span>
          </div>
          {mine && (
            <button
              type="button"
              className="fb-icon-btn"
              aria-label="Delete post"
              onClick={() => {
                removeForumPost(forumId, item.id)
                notify('Post deleted')
              }}
            >
              <Icon name="trash" size={15} />
            </button>
          )}
          {item.email && !mine && (
            <PostMenu postId={item.id} authorId={item.email} author={author} />
          )}
        </div>

        {(item.feeling || item.place) && (
          <div className="fb-post-tags">
            {item.feeling && (
              <span className="fb-post-tag feel">
                {emoji && <span aria-hidden="true">{emoji}</span>}
                {item.feeling}
              </span>
            )}
            {item.place && (
              <span className="fb-post-tag place">
                <Icon name="pin" size={12} /> {item.place}
              </span>
            )}
          </div>
        )}

        {item.text && <p className="fb-post-text">{item.text}</p>}

        {item.photo && (
          <button
            type="button"
            className="fb-post-photo"
            onClick={() => setPreview(item.photo?.data ?? null)}
            aria-label={'Open photo in post by ' + author}
          >
            <img
              src={item.photo.data}
              alt={'Photo in post by ' + author}
              loading="lazy"
              decoding="async"
            />
          </button>
        )}

        {(item.likes.length > 0 || count > 0) && (
          <div className="fb-stats">
            {item.likes.length > 0 && (
              <span className="fb-stat-chip likes">
                <Icon name="paw" size={12} /> {item.likes.length}
              </span>
            )}
            {count > 0 && (
              <span
                className="fb-stat-chip comments"
                aria-label={count + (count === 1 ? ' comment' : ' comments')}
              >
                <Icon name="comment" size={12} /> {count}
              </span>
            )}
          </div>
        )}

        <div className="fb-actions">
          <button
            type="button"
            className={liked ? 'fb-act-like on' : 'fb-act-like'}
            aria-pressed={liked}
            onClick={() => toggleForumLike(forumId, item.id, email)}
          >
            <Icon name="paw" size={16} /> {liked ? 'Liked' : 'Like'}
          </button>
          <button
            type="button"
            className="fb-act-comment"
            onClick={() => document.getElementById('comment-' + item.id)?.focus()}
          >
            <Icon name="comment" size={16} /> Comment
          </button>
        </div>

        {count > 0 && (
          <div className="fb-comments">
            {replies.map((itemReply) => {
              const replyProfile = itemReply.email
                ? community.profiles[itemReply.email]
                : undefined
              const replyHandle = nameOf
                ? nameOf(itemReply.email, itemReply.author)
                : itemReply.author
              const replyAuthor = replyProfile?.name || replyHandle
              const replyShowHandle = Boolean(replyProfile?.name && replyHandle)
              const replyMine = Boolean(myId) && itemReply.email === myId
              return (
                <div className="fb-comment" key={itemReply.id}>
                  <PostAvatar
                    sm
                    name={replyAuthor}
                    photo={replyProfile?.photo || (replyMine ? myPhoto : undefined)}
                  />
                  <div className="fb-bubble">
                    <div className="row fb-comment-head">
                      <b>{replyAuthor}</b>
                      {replyShowHandle && <span className="fb-at">@{replyHandle}</span>}
                      {replyProfile?.founding && <FoundingBadge />}
                      {replyMine && (
                        <button
                          type="button"
                          className="fb-x"
                          aria-label="Delete comment"
                          onClick={() => removeForumReply(forumId, item.id, itemReply.id)}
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

        {myUsername && (
          <form className="fb-comment-form" onSubmit={reply}>
            <PostAvatar sm name={myUsername} photo={myPhoto} />
            <input
              id={'comment-' + item.id}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={280}
              placeholder="Write a comment…"
              aria-label={'Comment on ' + author + '’s post'}
            />
            {draft.trim() && <Button type="submit">Post</Button>}
          </form>
        )}
      </Card>

      <ImageViewer
        src={preview}
        alt={'Photo from a post by ' + author}
        onClose={() => setPreview(null)}
      />
    </>
  )
}
