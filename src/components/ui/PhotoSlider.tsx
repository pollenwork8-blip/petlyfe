import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Icon } from '../../lib/icons'

export type Slide = { src: string; alt: string }

const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value))

/**
 * A row of photos with four ways to move it: a left and a right button above
 * the photos, a dot for each photo below them, a swipe on a phone and a drag
 * with a mouse. Each move is one photo, so a short row still reads as a set.
 * With `overlay`, the buttons and dots sit on the photos instead, so a card can
 * use the same carousel as its top picture.
 */
export function PhotoSlider({
  photos,
  className,
  label,
  overlay = false,
}: {
  photos: Slide[]
  className?: string
  label?: string
  overlay?: boolean
}) {
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startX: number; startLeft: number } | null>(null)
  const [index, setIndex] = useState(0)
  const [dragging, setDragging] = useState(false)
  const count = photos.length
  const first = photos[0]?.src ?? ''

  // Where a slide starts, measured from the left edge of the track.
  const leftOf = useCallback((i: number) => {
    const el = track.current
    const slide = el?.children[i] as HTMLElement | undefined
    if (!el || !slide) return 0
    return slide.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft
  }, [])

  // The slide that sits closest to the left edge of the track.
  const nearest = useCallback(() => {
    const el = track.current
    if (!el) return 0
    let best = 0
    let gap = Infinity
    const edge = el.getBoundingClientRect().left
    for (let i = 0; i < el.children.length; i++) {
      const away = Math.abs((el.children[i] as HTMLElement).getBoundingClientRect().left - edge)
      if (away < gap) {
        gap = away
        best = i
      }
    }
    return best
  }, [])

  const go = useCallback(
    (next: number) => {
      const el = track.current
      if (!el) return
      const i = clamp(next, count - 1)
      el.scrollTo({ left: leftOf(i), behavior: 'smooth' })
      setIndex(i)
    },
    [count, leftOf],
  )

  // A new place or groomer starts at its first photo.
  useEffect(() => {
    setIndex(0)
    track.current?.scrollTo({ left: 0 })
  }, [first])

  if (count === 0) return null

  const onScroll = () => setIndex(clamp(nearest(), count - 1))

  // A mouse can drag the photos, so a laptop shows every photo without arrows.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || count < 2) return
    const el = track.current
    if (!el) return
    drag.current = { startX: event.clientX, startLeft: el.scrollLeft }
    el.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = track.current
    if (!el || !drag.current) return
    el.scrollLeft = drag.current.startLeft - (event.clientX - drag.current.startX)
  }

  const endDrag = () => {
    const el = track.current
    if (!el || !drag.current) return
    drag.current = null
    setDragging(false)
    go(nearest())
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      go(index - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      go(index + 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      go(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      go(count - 1)
    }
  }

  const trackEl = (
    <div
      className={dragging ? 'photo-slider-track is-dragging' : 'photo-slider-track'}
      ref={track}
      onScroll={onScroll}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
      tabIndex={count > 1 ? 0 : -1}
      role="group"
      aria-roledescription="Photo carousel"
      aria-label={label ?? 'Photos'}
    >
      {photos.map((photo, i) => (
        <span className="photo-slider-slide" key={photo.src + i}>
          <img
            src={photo.src}
            alt={photo.alt}
            loading={i === 0 ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
          />
        </span>
      ))}
    </div>
  )

  const dots = count > 1 && (
    <div className={overlay ? 'photo-slider-dots is-overlay' : 'photo-slider-dots'}>
      {photos.map((photo, i) => (
        <button
          key={photo.src + i}
          type="button"
          className={i === index ? 'photo-slider-dot on' : 'photo-slider-dot'}
          aria-label={'Photo ' + (i + 1) + ' of ' + count}
          aria-current={i === index ? 'true' : undefined}
          onClick={() => go(i)}
        >
          <i aria-hidden="true" />
        </button>
      ))}
    </div>
  )

  if (overlay) {
    return (
      <div className={className ? 'photo-slider is-overlay ' + className : 'photo-slider is-overlay'}>
        {trackEl}
        {count > 1 && (
          <>
            <button
              type="button"
              className="photo-slider-step prev"
              aria-label="Previous photo"
              disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              <Icon name="arrowLeft" size={14} />
            </button>
            <button
              type="button"
              className="photo-slider-step next"
              aria-label="Next photo"
              disabled={index === count - 1}
              onClick={() => go(index + 1)}
            >
              <Icon name="arrowRight" size={14} />
            </button>
            {dots}
          </>
        )}
      </div>
    )
  }

  return (
    <div className={className ? 'photo-slider ' + className : 'photo-slider'}>
      <div className="photo-slider-bar">
        <button
          type="button"
          className="photo-slider-nav"
          aria-label="Previous photo"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          <Icon name="arrowLeft" size={15} />
        </button>
        <span className="photo-slider-count" aria-live="polite">
          {label && <span className="photo-slider-label">{label}</span>}
          {index + 1} / {count}
        </span>
        <button
          type="button"
          className="photo-slider-nav"
          aria-label="Next photo"
          disabled={index === count - 1}
          onClick={() => go(index + 1)}
        >
          <Icon name="arrowRight" size={15} />
        </button>
      </div>
      {trackEl}
      {dots}
    </div>
  )
}
