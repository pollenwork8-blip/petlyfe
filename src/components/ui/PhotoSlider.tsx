import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../lib/icons'

export type Slide = { src: string; alt: string }

/**
 * A row of photos with a left and a right button above it. The buttons step one
 * photo at a time; a finger can also swipe the row. The counter says where the
 * reader is, so a short row still reads as a set.
 */
export function PhotoSlider({
  photos,
  className,
  label,
}: {
  photos: Slide[]
  className?: string
  label?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const count = photos.length

  // A new place or groomer starts at its first photo.
  const first = photos[0]?.src ?? ''
  useEffect(() => {
    setIndex(0)
    track.current?.scrollTo({ left: 0 })
  }, [first])

  if (count === 0) return null

  const go = (next: number) => {
    const el = track.current
    if (!el) return
    const i = Math.max(0, Math.min(count - 1, next))
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
    setIndex(i)
  }

  const onScroll = () => {
    const el = track.current
    if (!el) return
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
    if (i !== index) setIndex(Math.max(0, Math.min(count - 1, i)))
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
          <Icon name="arrowLeft" size={14} />
        </button>
        <span className="photo-slider-count">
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
          <Icon name="arrowRight" size={14} />
        </button>
      </div>
      <div className="photo-slider-track" ref={track} onScroll={onScroll}>
        {photos.map((photo, i) => (
          <span className="photo-slider-slide" key={photo.src + i}>
            <img
              src={photo.src}
              alt={photo.alt}
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
            />
          </span>
        ))}
      </div>
    </div>
  )
}
