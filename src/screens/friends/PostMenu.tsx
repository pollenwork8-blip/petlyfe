import { useEffect, useRef, useState } from 'react'
import { useToast } from '../../components/ui/Toast'
import { Icon } from '../../lib/icons'
import { blockUser, reportPost, unblockUser } from '../../lib/community'

const REASONS = ['Spam or a scam', 'Harassment or hate', 'Nudity or violence', 'Something else']

type Stage = 'menu' | 'report' | 'block'

/**
 * The small menu on someone else's post: report it to PetLyfe, or block the
 * person so their posts and comments stop showing on this account.
 */
export function PostMenu({
  postId,
  authorId,
  author,
}: {
  postId: string
  authorId: string
  author: string
}) {
  const { notify } = useToast()
  const [stage, setStage] = useState<Stage | null>(null)
  const [sent, setSent] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!stage) return
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setStage(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStage(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [stage])

  const report = async (reason: string) => {
    setStage(null)
    const ok = await reportPost(postId, reason)
    if (!ok) {
      notify('Could not send the report. Check your connection and try again.')
      return
    }
    setSent(true)
    notify('Report sent to PetLyfe')
  }

  const block = () => {
    setStage(null)
    blockUser(authorId, author)
    notify('You blocked ' + author, {
      label: 'Undo',
      run: () => {
        unblockUser(authorId)
        notify('Block removed')
      },
    })
  }

  return (
    <div className="fb-more" ref={box}>
      <button
        type="button"
        className="fb-icon-btn"
        aria-label={'More options for the post by ' + author}
        aria-expanded={Boolean(stage)}
        onClick={() => setStage(stage ? null : 'menu')}
      >
        <Icon name="more" size={16} />
      </button>

      {stage === 'menu' && (
        <div className="fb-menu" role="menu">
          {sent ? (
            <span className="fb-menu-note">Reported. Thank you.</span>
          ) : (
            <button type="button" role="menuitem" onClick={() => setStage('report')}>
              Report post
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => setStage('block')}>
            Block {author}
          </button>
        </div>
      )}

      {stage === 'report' && (
        <div className="fb-menu wide" role="menu" aria-label="Why are you reporting this post?">
          <span className="fb-menu-head">Why are you reporting this?</span>
          {REASONS.map((reason) => (
            <button type="button" role="menuitem" key={reason} onClick={() => void report(reason)}>
              {reason}
            </button>
          ))}
          <button type="button" className="fb-menu-back" onClick={() => setStage('menu')}>
            Back
          </button>
        </div>
      )}

      {stage === 'block' && (
        <div className="fb-menu wide" role="menu" aria-label={'Block ' + author + '?'}>
          <span className="fb-menu-head">
            Block {author}? You will not see their posts or comments.
          </span>
          <button type="button" role="menuitem" onClick={block}>
            Block
          </button>
          <button type="button" className="fb-menu-back" onClick={() => setStage('menu')}>
            Cancel
          </button>
        </div>
      )}
    </div>
  )
}
