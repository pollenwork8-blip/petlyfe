import type { ReactNode } from 'react'

export function Tag({ warn, children }: { warn?: boolean; children: ReactNode }) {
  return <span className={warn ? 'tag warn' : 'tag'}>{children}</span>
}

export function Note({ children }: { children: ReactNode }) {
  return <small className="note">{children}</small>
}
