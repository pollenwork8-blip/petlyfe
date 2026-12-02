import { useEffect } from 'react'

type ImageViewerProps = { src: string | null; alt?: string; onClose: () => void }

export function ImageViewer({ src, alt = '', onClose }: ImageViewerProps) {
  useEffect(() => {
    if (!src) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [src, onClose])

  if (!src) return null

  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-label={alt || 'Image viewer'}
      onClick={onClose}
    >
      <img src={src} alt={alt} decoding="async" onClick={(event) => event.stopPropagation()} />
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
        ×
      </button>
    </div>
  )
}
