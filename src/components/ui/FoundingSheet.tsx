import { useEffect, useRef } from 'react'
import { Icon } from '../../lib/icons'
import { Button } from './Button'
import { FoundingBadge } from './FoundingBadge'

type FoundingSheetProps = {
  /** The first name shown on posts. */
  name: string
  /** The Pet Friends handle shown beside the name. */
  handle: string
  /** Called when the sheet closes; true opens Account to show the badge. */
  onClose: (openAccount: boolean) => void
}

/**
 * The one-time Founding member sheet, shown on the second day the app opens.
 * It never shows the member number; that lives in Account only.
 */
export function FoundingSheet({ name, handle, onClose }: FoundingSheetProps) {
  const cardRef = useRef<HTMLDivElement>(null)

  // Keep the page still behind the card, and put focus on it when it opens.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    cardRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div className="tour-backdrop" aria-hidden="true" onClick={() => onClose(false)} />
      <div className="founding-wrap">
        <div
          className="founding-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="founding-title"
          tabIndex={-1}
          ref={cardRef}
        >
          <div className="founding-medal" aria-hidden="true">
            <Icon name="sparkle" size={32} />
          </div>
          <span className="founding-kicker">
            <Icon name="star" size={10} />
            Founding member
          </span>
          <h2 id="founding-title">You’re one of our first 30.</h2>
          <p>
            Thank you for being here from the start. Your Founding badge now shows next to your
            name on every post and comment.
          </p>
          <div className="founding-sample" aria-hidden="true">
            <b>{name || 'You'}</b>
            {handle && <span className="fb-at">@{handle}</span>}
            <FoundingBadge />
          </div>
          <Button type="button" onClick={() => onClose(true)}>
            See it in Account
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="founding-close"
            onClick={() => onClose(false)}
          >
            Close
          </Button>
        </div>
      </div>
    </>
  )
}
