import type { ReactNode } from 'react'
import type { PetType } from '../../lib/petTypes'

/**
 * Pet glyphs follow the soft icon style in lib/icons.tsx: rounded line work on
 * a 24×24 grid with a whisper of tint behind the shape. Dog and cat carry a
 * full face (tint fill, dot eyes, filled nose) so they stay readable at 13px
 * in the pet switcher and at 30px in the setup photo circle.
 */
type PetGlyph = { fill: ReactNode | null; line: ReactNode }

const DOG_HEAD = 'M6.6 11.6a5.4 5.4 0 0 1 10.8 0v3.4a5.4 5.4 0 0 1-10.8 0v-3.4Z'
const DOG_EAR_LEFT = 'M6.9 9.3C5.9 7.2 3.2 7.4 2.7 10c-.5 2.4.6 4.6 2.5 5.5.6.3 1.3 0 1.7-.6'
const DOG_EAR_RIGHT =
  'M17.1 9.3c1-2.1 3.7-1.9 4.2.7.5 2.4-.6 4.6-2.5 5.5-.6.3-1.3 0-1.7-.6'

const CAT_HEAD =
  'M4.6 10.2V6.8c0-.9 1.1-1.1 1.7-.7l2.7 2a8.8 8.8 0 0 1 6 0l2.7-2c.6-.4 1.7-.2 1.7.7v3.4a7.4 7.4 0 1 1-14.8 0Z'

const SHAPES: Record<PetType, PetGlyph> = {
  dog: {
    fill: (
      <>
        <path d={DOG_EAR_LEFT + 'Z'} />
        <path d={DOG_EAR_RIGHT + 'Z'} />
        <path d={DOG_HEAD} />
      </>
    ),
    line: (
      <>
        <path d={DOG_EAR_LEFT} />
        <path d={DOG_EAR_RIGHT} />
        <path d="M5.2 10.3c-.5 1.1-.5 2.4-.1 3.7" />
        <path d="M18.8 10.3c.5 1.1.5 2.4.1 3.7" />
        <path d={DOG_HEAD} />
        <circle cx="9.5" cy="12.4" r=".7" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="12.4" r=".7" fill="currentColor" stroke="none" />
        <path
          d="M10.5 14.8c0-.7.7-1.1 1.5-1.1s1.5.4 1.5 1.1c0 .8-.9 1.4-1.5 1.7-.6-.3-1.5-.9-1.5-1.7Z"
          fill="currentColor"
        />
        <path d="M12 16.5v.8" />
        <path d="M9.8 17.6c.5.8 1.3 1.2 2.2 1.2s1.7-.4 2.2-1.2" />
        <path d="M11.3 18.4v.5a.7.7 0 0 0 1.4 0v-.5" />
      </>
    ),
  },
  cat: {
    fill: <path d={CAT_HEAD} />,
    line: (
      <>
        <path d={CAT_HEAD} />
        <path d="M6.7 9V7.5l2 1.3" />
        <path d="M17.3 9V7.5l-2 1.3" />
        <circle cx="9.3" cy="12.7" r=".8" fill="currentColor" stroke="none" />
        <circle cx="14.7" cy="12.7" r=".8" fill="currentColor" stroke="none" />
        <path
          d="M11.2 15.1c0-.5.4-.8.8-.8s.8.3.8.8c0 .5-.4.9-.8 1.1-.4-.2-.8-.6-.8-1.1Z"
          fill="currentColor"
        />
        <path d="M12 16.2v.6" />
        <path d="M12 16.8c-.2.8-.9 1.2-1.8 1.2" />
        <path d="M12 16.8c.2.8.9 1.2 1.8 1.2" />
        <path d="M3.4 12.4 5.1 13" />
        <path d="M3.7 15.6 5.3 15.1" />
        <path d="M20.6 12.4 18.9 13" />
        <path d="M20.3 15.6 18.7 15.1" />
      </>
    ),
  },
  rabbit: {
    fill: null,
    line: (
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
  },
  hamster: {
    fill: null,
    line: (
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
  },
  parrot: {
    fill: null,
    line: (
      <>
        <path d="M20 10.5c0 4.1-3.3 7.4-7.4 7.4H7.7a2.8 2.8 0 0 1-1.1-5.4 2.8 2.8 0 0 1 .5-5.5h4.7C12.4 5.4 14.2 3.9 16.1 3.9c1 0 1.8.8 1.8 1.8 0 .4-.1.8-.4 1.1 1.5.8 2.5 2.1 2.5 3.7Z" />
        <path d="M16.1 6.8h.01" />
        <path d="M20 10.5h2l-1.8 1.6" />
        <path d="M8.6 17.9 6.5 21" />
        <path d="M10.5 16.2c1.6 0 3-1 3.6-2.6" />
      </>
    ),
  },
  horse: {
    fill: null,
    line: (
      <>
        <path d="M6 20.5V10.7a6 6 0 0 1 12 0v9.8" />
        <path d="M8.6 20.5v-9.3a3.4 3.4 0 0 1 6.8 0v9.3" />
        <path d="M6 16.6h2.6" />
        <path d="M15.4 16.6H18" />
        <path d="M6 12.7h2.6" />
        <path d="M15.4 12.7H18" />
      </>
    ),
  },
}

type PetIconProps = { type: PetType; size?: number }

export function PetIcon({ type, size = 22 }: PetIconProps) {
  const glyph = SHAPES[type] ?? SHAPES.dog
  return (
    <svg
      className="ic pet-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {glyph.fill && (
        <g fill="currentColor" stroke="none" opacity={0.13}>
          {glyph.fill}
        </g>
      )}
      <g>{glyph.line}</g>
    </svg>
  )
}
