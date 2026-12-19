import type { ReactNode } from 'react'

export function Tag({ warn, ok, children }: { warn?: boolean; ok?: boolean; children: ReactNode }) {
  return <span className={warn ? 'tag warn' : ok ? 'tag ok' : 'tag'}>{children}</span>
}

export function Note({ children }: { children: ReactNode }) {
  return <small className="note">{children}</small>
}
