import type { ReactNode } from 'react'

/**
 * Soft icons: rounded, open line work with generous corner radii and a whisper
 * of tint behind the shape — no solid blocks. Every glyph sits on the same
 * 24×24 grid with a 1.9px round-capped stroke, so the set holds together at
 * 10px in a label and at 34px on a card. Shapes without a closed outline (the
 * paperclip, the check) simply leave `fill` empty.
 */
type Glyph = { fill: ReactNode | null; line: ReactNode }

const ICONS = {
  map: {
    fill: <path d="M3.5 7.1 9 4l6 3 5.5-3.1v13.8L15 20.9l-6-3-5.5 3.1V7.1Z" />,
    line: (
      <>
        <path d="M3.5 7.1 9 4l6 3 5.5-3.1v13.8L15 20.9l-6-3-5.5 3.1V7.1Z" />
        <path d="M9 4v13.9" />
        <path d="M15 7v13.9" />
      </>
    ),
  },
  // Activity is the tracking screen: a locate target, distinct from the map and pin.
  track: {
    fill: <circle cx="12" cy="12" r="3.4" />,
    line: (
      <>
        <circle cx="12" cy="12" r="8.4" />
        <circle cx="12" cy="12" r="3.4" />
        <path d="M12 1.4v2.6M12 20v2.6M1.4 12h2.6M20 12h2.6" />
      </>
    ),
  },
  paw: {
    fill: (
      <>
        <circle cx="7" cy="8" r="1.9" />
        <circle cx="17" cy="8" r="1.9" />
        <circle cx="4.5" cy="13.2" r="1.9" />
        <circle cx="19.5" cy="13.2" r="1.9" />
        <path d="M12 12.6c-2.6 0-4.6 2-4.6 4.1 0 1.6 1.3 2.6 2.8 2.6 1 0 1.3-.5 1.8-.5s.8.5 1.8.5c1.5 0 2.8-1 2.8-2.6 0-2.1-2-4.1-4.6-4.1Z" />
      </>
    ),
    line: (
      <>
        <circle cx="7" cy="8" r="1.9" />
        <circle cx="17" cy="8" r="1.9" />
        <circle cx="4.5" cy="13.2" r="1.9" />
        <circle cx="19.5" cy="13.2" r="1.9" />
        <path d="M12 12.6c-2.6 0-4.6 2-4.6 4.1 0 1.6 1.3 2.6 2.8 2.6 1 0 1.3-.5 1.8-.5s.8.5 1.8.5c1.5 0 2.8-1 2.8-2.6 0-2.1-2-4.1-4.6-4.1Z" />
      </>
    ),
  },
  shield: {
    fill: (
      <path d="M12 3.4c2.3 1.1 4.5 1.8 6.9 2.1v6.1c0 3.8-2.9 6.9-6.9 8.7-4-1.8-6.9-4.9-6.9-8.7V5.5c2.4-.3 4.6-1 6.9-2.1Z" />
    ),
    line: (
      <path d="M12 3.4c2.3 1.1 4.5 1.8 6.9 2.1v6.1c0 3.8-2.9 6.9-6.9 8.7-4-1.8-6.9-4.9-6.9-8.7V5.5c2.4-.3 4.6-1 6.9-2.1Z" />
    ),
  },
  wallet: {
    fill: <rect x="3.5" y="6.5" width="17" height="13" rx="4" />,
    line: (
      <>
        <rect x="3.5" y="6.5" width="17" height="13" rx="4" />
        <path d="M3.5 11.2h17" />
        <circle cx="16.4" cy="14.6" r="1.2" />
      </>
    ),
  },
  trash: {
    fill: null,
    line: (
      <>
        <path d="M4.2 7.2h15.6" />
        <path d="M9.2 7.2V5.6a1.6 1.6 0 0 1 1.6-1.6h2.4a1.6 1.6 0 0 1 1.6 1.6v1.6" />
        <path d="M6.4 7.2l.8 11.8a2 2 0 0 0 2 1.9h5.6a2 2 0 0 0 2-1.9l.8-11.8" />
        <path d="M10.4 11v5.4" />
        <path d="M13.6 11v5.4" />
      </>
    ),
  },
  clip: {
    fill: null,
    line: (
      <path d="M20 11.6 11.6 20a4.7 4.7 0 0 1-6.6-6.6l8-8a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.9 1.9 0 0 1-2.7-2.7l7.3-7.3" />
    ),
  },
  // Care badge: a syringe for the first vaccine.
  syringe: {
    fill: null,
    line: (
      <>
        <path d="m17.8 2.4 3.8 3.8" />
        <path d="m16.8 7.2 3-3" />
        <path d="M19 9 8.7 19.3a2.4 2.4 0 0 1-3.4 0l-.6-.6a2.4 2.4 0 0 1 0-3.4L15 5" />
        <path d="m9 11 4 4" />
        <path d="m5.2 18.8-3 3" />
        <path d="m14 4 6 6" />
      </>
    ),
  },
  // Care badge: a microchip with pins for the microchip number.
  chip: {
    fill: <rect x="7" y="7" width="10" height="10" rx="2.4" />,
    line: (
      <>
        <rect x="7" y="7" width="10" height="10" rx="2.4" />
        <rect x="10.6" y="10.6" width="2.8" height="2.8" rx=".8" />
        <path d="M9.6 7V4.2M14.4 7V4.2M9.6 17v2.8M14.4 17v2.8" />
        <path d="M7 9.6H4.2M7 14.4H4.2M17 9.6h2.8M17 14.4h2.8" />
      </>
    ),
  },
  // Care badge: a page with a folded corner for the first document.
  file: {
    fill: (
      <path d="M13.6 3.6H7.4a2 2 0 0 0-2 2v12.8a2 2 0 0 0 2 2h9.2a2 2 0 0 0 2-2V8.6l-5-5Z" />
    ),
    line: (
      <>
        <path d="M13.6 3.6H7.4a2 2 0 0 0-2 2v12.8a2 2 0 0 0 2 2h9.2a2 2 0 0 0 2-2V8.6l-5-5Z" />
        <path d="M13.6 3.8v3.2a1.6 1.6 0 0 0 1.6 1.6h3.4" />
        <path d="M8.8 13h6.4M8.8 16.4h4.4" />
      </>
    ),
  },
  cake: {
    fill: <path d="M5.6 15h12.8v3.4a1.9 1.9 0 0 1-1.9 1.9H7.5a1.9 1.9 0 0 1-1.9-1.9V15Z" />,
    line: (
      <>
        <path d="M4.2 20.4h15.6" />
        <path d="M5.6 15h12.8v3.4a1.9 1.9 0 0 1-1.9 1.9H7.5a1.9 1.9 0 0 1-1.9-1.9V15Z" />
        <path d="M5.6 15c1.1.9 2.2.9 3.3 0s2.2-.9 3.3 0 2.2.9 3.3 0 2.2-.9 2.9-.2" />
        <path d="M12 10.8V8.4" />
        <circle cx="12" cy="6.8" r="1.3" />
      </>
    ),
  },
  // Places: a fork and knife for a dog-friendly restaurant.
  utensils: {
    fill: null,
    line: (
      <>
        <path d="M7 3.5v5a2.2 2.2 0 0 0 4.4 0v-5" />
        <path d="M9.2 3.5V20.5" />
        <path d="M17.4 20.5V3.8c-1.8 1.2-2.8 3-2.8 5.2 0 1.5.9 2.6 2.8 3.1" />
      </>
    ),
  },
  pin: {
    fill: (
      <path d="M12 20.8c0 0-6.9-6.3-6.9-10.8a6.9 6.9 0 1 1 13.8 0c0 4.5-6.9 10.8-6.9 10.8Z" />
    ),
    line: (
      <>
        <path d="M12 20.8c0 0-6.9-6.3-6.9-10.8a6.9 6.9 0 1 1 13.8 0c0 4.5-6.9 10.8-6.9 10.8Z" />
        <circle cx="12" cy="10" r="2.4" />
      </>
    ),
  },
  check: {
    fill: null,
    line: <path d="M5.8 12.6l4.2 4.3 8.4-9" />,
  },
  minus: {
    fill: null,
    line: <path d="M5.5 12h13" />,
  },
  search: {
    fill: <circle cx="10.6" cy="10.6" r="6.4" />,
    line: (
      <>
        <circle cx="10.6" cy="10.6" r="6.4" />
        <path d="M15.4 15.4 20.4 20.4" />
      </>
    ),
  },
  circle: {
    fill: <circle cx="12" cy="12" r="8.6" />,
    line: <circle cx="12" cy="12" r="8.6" />,
  },
  // More options: three dots in a row, for the post menu.
  more: {
    fill: null,
    line: (
      <>
        <circle cx="5.6" cy="12" r="1.2" />
        <circle cx="12" cy="12" r="1.2" />
        <circle cx="18.4" cy="12" r="1.2" />
      </>
    ),
  },
  users: {
    fill: (
      <>
        <circle cx="9" cy="8.4" r="3.5" />
        <path d="M3.4 19.4c0-3.3 2.8-5.6 5.6-5.6s5.6 2.3 5.6 5.6H3.4Z" />
        <circle cx="17" cy="9" r="2.4" />
      </>
    ),
    line: (
      <>
        <circle cx="9" cy="8.4" r="3.5" />
        <path d="M3.4 19.4c0-3.3 2.8-5.6 5.6-5.6s5.6 2.3 5.6 5.6" />
        <path d="M16.8 8.6a3 3 0 0 1 0 5.2" />
        <path d="M17.4 14.5c1.8.6 3 2.2 3 4.9" />
      </>
    ),
  },
  camera: {
    fill: (
      <path d="M4.4 9.2A2.4 2.4 0 0 1 6.8 6.8h1l1.1-1.7h6.2l1.1 1.7h1a2.4 2.4 0 0 1 2.4 2.4v7.6a2.4 2.4 0 0 1-2.4 2.4H6.8a2.4 2.4 0 0 1-2.4-2.4V9.2Z" />
    ),
    line: (
      <>
        <path d="M4.4 9.2A2.4 2.4 0 0 1 6.8 6.8h1l1.1-1.7h6.2l1.1 1.7h1a2.4 2.4 0 0 1 2.4 2.4v7.6a2.4 2.4 0 0 1-2.4 2.4H6.8a2.4 2.4 0 0 1-2.4-2.4V9.2Z" />
        <circle cx="12" cy="13" r="3.2" />
      </>
    ),
  },
  home: {
    fill: <path d="M3.4 11.2 12 3.8l8.6 7.4v8.6H3.4v-8.6Z" />,
    line: (
      <>
        <path d="M3.8 11 12 3.6 20.2 11" />
        <path d="M6.2 9.6v10.6h11.6V9.6" />
      </>
    ),
  },
  user: {
    fill: (
      <>
        <circle cx="12" cy="8.3" r="3.7" />
        <path d="M4.6 19.6c0-3.4 3.2-5.6 7.4-5.6s7.4 2.2 7.4 5.6H4.6Z" />
      </>
    ),
    line: (
      <>
        <circle cx="12" cy="8.3" r="3.7" />
        <path d="M4.6 19.6c0-3.4 3.2-5.6 7.4-5.6s7.4 2.2 7.4 5.6" />
      </>
    ),
  },
  star: {
    fill: <path d="M12 3.6l2.4 5.1 5.6.8-4.1 3.9 1 5.6-4.9-2.7-4.9 2.7 1-5.6-4.1-3.9 5.6-.8L12 3.6Z" />,
    line: <path d="M12 3.6l2.4 5.1 5.6.8-4.1 3.9 1 5.6-4.9-2.7-4.9 2.7 1-5.6-4.1-3.9 5.6-.8L12 3.6Z" />,
  },
  clock: {
    fill: <circle cx="12" cy="12" r="8.6" />,
    line: (
      <>
        <circle cx="12" cy="12" r="8.6" />
        <path d="M12 7.8V12l3.1 1.9" />
      </>
    ),
  },
  calendar: {
    fill: <rect x="3.6" y="5.4" width="16.8" height="14.8" rx="4.2" />,
    line: (
      <>
        <rect x="3.6" y="5.4" width="16.8" height="14.8" rx="4.2" />
        <path d="M3.6 10h16.8" />
        <path d="M8 3.4v3.6M16 3.4v3.6" />
      </>
    ),
  },
  bell: {
    fill: (
      <path d="M12 4.2a5.2 5.2 0 0 1 5.2 5.2v3l1.5 2.6a1 1 0 0 1-.9 1.5H6.2a1 1 0 0 1-.9-1.5l1.5-2.6v-3A5.2 5.2 0 0 1 12 4.2Z" />
    ),
    line: (
      <>
        <path d="M12 3.6a5.4 5.4 0 0 1 5.4 5.4v3.4l1.6 2.7a1 1 0 0 1-.9 1.5H5.9a1 1 0 0 1-.9-1.5l1.6-2.7V9a5.4 5.4 0 0 1 5.4-5.4Z" />
        <path d="M9.8 20.2a2.4 2.4 0 0 0 4.4 0" />
      </>
    ),
  },
  battery: {
    fill: <rect x="3" y="8" width="16" height="9" rx="4" />,
    line: (
      <>
        <rect x="3" y="8" width="16" height="9" rx="4" />
        <path d="M21.4 11v2.4" />
        <path d="M6.4 11.5v1.4" />
      </>
    ),
  },
  shop: {
    fill: <path d="M6 8.2h12l.9 10.7a1.8 1.8 0 0 1-1.8 1.9H6.9a1.8 1.8 0 0 1-1.8-1.9L6 8.2Z" />,
    line: (
      <>
        <path d="M6 8.2h12l.9 10.7a1.8 1.8 0 0 1-1.8 1.9H6.9a1.8 1.8 0 0 1-1.8-1.9L6 8.2Z" />
        <path d="M9.2 8.2V6.6a2.8 2.8 0 0 1 5.6 0v1.6" />
      </>
    ),
  },
  store: {
    fill: <path d="M5 9.4h14v9.4a1.8 1.8 0 0 1-1.8 1.8H6.8a1.8 1.8 0 0 1-1.8-1.8V9.4Z" />,
    line: (
      <>
        <path d="M3.6 9.4 5.4 5h13.2l1.8 4.4" />
        <path d="M3.6 9.4a2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.6 0" />
        <path d="M5 9.4v9.4a1.8 1.8 0 0 0 1.8 1.8h10.4a1.8 1.8 0 0 0 1.8-1.8V9.4" />
        <path d="M9.8 20.6v-4.2a1.4 1.4 0 0 1 1.4-1.4h1.6a1.4 1.4 0 0 1 1.4 1.4v4.2" />
      </>
    ),
  },
  like: {
    fill: (
      <path d="M7.4 10.4h3v10.2h-3V10.4Zm3 0 4.2-6.8a1.8 1.8 0 0 1 2.9 1.6l-.9 3.8h2.8a2.2 2.2 0 0 1 2.2 2.8l-1.5 5.8a2.3 2.3 0 0 1-2.2 1.7h-7.5V10.4Z" />
    ),
    line: (
      <>
        <path d="M7.4 20.6V10.4h3v10.2h-3Z" />
        <path d="M10.4 10.4 14.6 3.6a1.8 1.8 0 0 1 2.9 1.6l-.9 3.8h2.8a2.2 2.2 0 0 1 2.2 2.8l-1.5 5.8a2.3 2.3 0 0 1-2.2 1.7h-7.5" />
      </>
    ),
  },
  thumbUp: {
    fill: (
      <path d="M7.4 10.4h3v10.2h-3V10.4Zm3 0 4.2-6.8a1.8 1.8 0 0 1 2.9 1.6l-.9 3.8h2.8a2.2 2.2 0 0 1 2.2 2.8l-1.5 5.8a2.3 2.3 0 0 1-2.2 1.7h-7.5V10.4Z" />
    ),
    line: (
      <>
        <path d="M7.4 20.6V10.4h3v10.2h-3Z" />
        <path d="M10.4 10.4 14.6 3.6a1.8 1.8 0 0 1 2.9 1.6l-.9 3.8h2.8a2.2 2.2 0 0 1 2.2 2.8l-1.5 5.8a2.3 2.3 0 0 1-2.2 1.7h-7.5" />
      </>
    ),
  },
  thumbDown: {
    fill: (
      <g transform="rotate(180 12 12)">
        <path d="M7.4 10.4h3v10.2h-3V10.4Zm3 0 4.2-6.8a1.8 1.8 0 0 1 2.9 1.6l-.9 3.8h2.8a2.2 2.2 0 0 1 2.2 2.8l-1.5 5.8a2.3 2.3 0 0 1-2.2 1.7h-7.5V10.4Z" />
      </g>
    ),
    line: (
      <g transform="rotate(180 12 12)">
        <path d="M7.4 20.6V10.4h3v10.2h-3Z" />
        <path d="M10.4 10.4 14.6 3.6a1.8 1.8 0 0 1 2.9 1.6l-.9 3.8h2.8a2.2 2.2 0 0 1 2.2 2.8l-1.5 5.8a2.3 2.3 0 0 1-2.2 1.7h-7.5" />
      </g>
    ),
  },
  comment: {
    fill: (
      <path d="M20.4 11.8c0 3.8-3.8 6.8-8.4 6.8-1.1 0-2.1-.2-3.1-.5L4.8 20l1.2-3.3a6.3 6.3 0 0 1-2.4-4.9c0-3.8 3.8-6.8 8.4-6.8s8.4 3 8.4 6.8Z" />
    ),
    line: (
      <>
        <path d="M20.4 11.8c0 3.8-3.8 6.8-8.4 6.8-1.1 0-2.1-.2-3.1-.5L4.8 20l1.2-3.3a6.3 6.3 0 0 1-2.4-4.9c0-3.8 3.8-6.8 8.4-6.8s8.4 3 8.4 6.8Z" />
        <circle cx="8.6" cy="11.8" r=".9" />
        <circle cx="12" cy="11.8" r=".9" />
        <circle cx="15.4" cy="11.8" r=".9" />
      </>
    ),
  },
  sparkle: {
    fill: (
      <path d="M12 3.8c.6 3.9 2.3 5.6 6.2 6.2-3.9.6-5.6 2.3-6.2 6.2-.6-3.9-2.3-5.6-6.2-6.2 3.9-.6 5.6-2.3 6.2-6.2Z" />
    ),
    line: (
      <>
        <path d="M12 3.8c.6 3.9 2.3 5.6 6.2 6.2-3.9.6-5.6 2.3-6.2 6.2-.6-3.9-2.3-5.6-6.2-6.2 3.9-.6 5.6-2.3 6.2-6.2Z" />
        <path d="M18.2 15.2c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" />
      </>
    ),
  },
  heart: {
    fill: <path d="M12 20.2 4.8 12.9a4.6 4.6 0 0 1 6.5-6.5l.7.7.7-.7a4.6 4.6 0 0 1 6.5 6.5L12 20.2Z" />,
    line: <path d="M12 20.2 4.8 12.9a4.6 4.6 0 0 1 6.5-6.5l.7.7.7-.7a4.6 4.6 0 0 1 6.5 6.5L12 20.2Z" />,
  },
  moon: {
    fill: <path d="M20.2 14.8A8.2 8.2 0 0 1 9.2 3.8a8.2 8.2 0 1 0 11 11Z" />,
    line: <path d="M20.2 14.8A8.2 8.2 0 0 1 9.2 3.8a8.2 8.2 0 1 0 11 11Z" />,
  },
  share: {
    fill: null,
    line: (
      <>
        <path d="M12 15.4V4.2" />
        <path d="m7.4 8.6 4.6-4.4 4.6 4.4" />
        <path d="M5.6 13.4v4.6a1.8 1.8 0 0 0 1.8 1.8h9.2a1.8 1.8 0 0 0 1.8-1.8v-4.6" />
      </>
    ),
  },
  arrowLeft: {
    fill: null,
    line: (
      <>
        <path d="M19 12H5" />
        <path d="m11 6-6 6 6 6" />
      </>
    ),
  },
  arrowRight: {
    fill: null,
    line: (
      <>
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
      </>
    ),
  },
} satisfies Record<string, Glyph>

export type IconName = keyof typeof ICONS

type IconProps = { name: IconName; size?: number }

export function Icon({ name, size = 18 }: IconProps) {
  const glyph = ICONS[name]
  return (
    <svg
      className="ic"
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
