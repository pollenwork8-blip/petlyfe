import type { ReactNode } from 'react'
import type { PetType } from '../../lib/petTypes'

const SHAPES: Record<PetType, ReactNode> = {
  dog: (
    <>
      <path d="M6.7 10.1c-1.8-.7-3.1 0-3.1 1.9 0 1.9 1.2 3.4 3 3.8" />
      <path d="M17.3 10.1c1.8-.7 3.1 0 3.1 1.9 0 1.9-1.2 3.4-3 3.8" />
      <path d="M6.8 10.4a5.2 5.2 0 0 1 10.4 0v3.2a5.2 5.2 0 0 1-10.4 0v-3.2Z" />
      <path d="M9.7 12.7h.01" />
      <path d="M14.3 12.7h.01" />
      <path d="M12 14.7v1.1" />
      <path d="M10.3 17c.5.5 1.1.8 1.7.8s1.2-.3 1.7-.8" />
    </>
  ),
  cat: (
    <>
      <path d="M5 10.1V6.3c0-.4.5-.7.9-.4l3 2.1a8 8 0 0 1 6.2 0l3-2.1c.4-.3.9 0 .9.4v3.8a7 7 0 1 1-14 0Z" />
      <path d="M9.2 12.8h.01" />
      <path d="M14.8 12.8h.01" />
      <path d="M12 15v.9" />
      <path d="M10.2 17.2c.5.5 1.1.8 1.8.8s1.3-.3 1.8-.8" />
      <path d="M3.2 13h1.6" />
      <path d="M19.2 13h1.6" />
    </>
  ),
  rabbit: (
    <>
      <path d="M8.5 10.2c-1-1.7-1.8-4.7-.7-5.5 1.1-.8 2.7 1.5 3.5 4" />
      <path d="M15.5 10.2c1-1.7 1.8-4.7.7-5.5-1.1-.8-2.7 1.5-3.5 4" />
      <path d="M6.8 14.1a5.2 5.2 0 0 1 10.4 0c0 2.9-2.3 5.2-5.2 5.2s-5.2-2.3-5.2-5.2Z" />
      <path d="M9.8 13.6h.01" />
      <path d="M14.2 13.6h.01" />
      <path d="M12 15.6v.9" />
      <path d="M10.3 17.6c.5.5 1.1.8 1.7.8s1.2-.3 1.7-.8" />
    </>
  ),
  hamster: (
    <>
      <circle cx="12" cy="13.7" r="5.9" />
      <circle cx="7.5" cy="7.7" r="2.1" />
      <circle cx="16.5" cy="7.7" r="2.1" />
      <path d="M9.7 13h.01" />
      <path d="M14.3 13h.01" />
      <path d="M12 15v.8" />
      <path d="M10.3 16.9c.5.5 1.1.8 1.7.8s1.2-.3 1.7-.8" />
    </>
  ),
  parrot: (
    <>
      <path d="M20 10.5c0 4.1-3.3 7.4-7.4 7.4H7.7a2.8 2.8 0 0 1-1.1-5.4 2.8 2.8 0 0 1 .5-5.5h4.7C12.4 5.4 14.2 3.9 16.1 3.9c1 0 1.8.8 1.8 1.8 0 .4-.1.8-.4 1.1 1.5.8 2.5 2.1 2.5 3.7Z" />
      <path d="M16.1 6.8h.01" />
      <path d="M20 10.5h2l-1.8 1.6" />
      <path d="M8.6 17.9 6.5 21" />
      <path d="M10.5 16.2c1.6 0 3-1 3.6-2.6" />
    </>
  ),
  horse: (
    <>
      <path d="M6 20.5V10.7a6 6 0 0 1 12 0v9.8" />
      <path d="M8.6 20.5v-9.3a3.4 3.4 0 0 1 6.8 0v9.3" />
      <path d="M6 16.6h2.6" />
      <path d="M15.4 16.6H18" />
      <path d="M6 12.7h2.6" />
      <path d="M15.4 12.7H18" />
    </>
  ),
}

type PetIconProps = { type: PetType; size?: number }

export function PetIcon({ type, size = 22 }: PetIconProps) {
  return (
    <svg
      className="ic pet-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[type]}
    </svg>
  )
}
