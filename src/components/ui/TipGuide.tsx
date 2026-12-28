import { useEffect, useRef } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { Icon, type IconName } from '../../lib/icons'

type TipGuideProps = {
  icon: IconName
  title: string
  note: string
  /** Scroll the guide into view when it opens the screen. */
  focus?: boolean
  onClose: () => void
}

/**
 * A short guide on the screen a home tip opens. The tip still helps after the
 * tap, and closes when the owner says it is clear.
 */
export function TipGuide({ icon, title, note, focus = false, onClose }: TipGuideProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!focus) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const frame = window.requestAnimationFrame(() => {
      ref.current?.scrollIntoView({
        behavior: calm ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [focus])

  return (
    <div ref={ref} className="tip-guide-wrap">
      <Card className="tip-card tip-guide">
        <div className="tip-head">
          <span className="tip-ic" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
          <div className="tip-copy">
            <div className="k">Tip · Next step</div>
            <div className="tip-title">{title}</div>
            <p>{note}</p>
          </div>
        </div>
        <div className="tip-actions">
          <Button type="button" onClick={onClose}>
            Got it
          </Button>
        </div>
      </Card>
    </div>
  )
}
