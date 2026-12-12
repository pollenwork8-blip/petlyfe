import type { ReactNode } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { Note } from './Tag'

type PlusLockProps = {
  title: string
  children: ReactNode
  /** Open the PetLyfe Plus card on the Account screen. */
  onOpenPlus?: () => void
}

/**
 * The card a paid feature shows instead of its controls. It says what the
 * feature is, how to get it, and nothing else.
 */
export function PlusLock({ title, children, onOpenPlus }: PlusLockProps) {
  return (
    <Card className="plus-lock">
      <div className="row">
        <b>{title}</b>
        <span className="tag">Plus</span>
      </div>
      <Note>{children}</Note>
      {onOpenPlus && (
        <div style={{ marginTop: 8 }}>
          <Button type="button" variant="ghost" onClick={onOpenPlus}>
            See PetLyfe Plus
          </Button>
        </div>
      )}
    </Card>
  )
}
