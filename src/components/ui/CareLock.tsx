import type { ReactNode } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { Note } from './Tag'

type CareLockProps = {
  title: string
  children: ReactNode
  /** Open the PetLyfe Care card on the Account screen. */
  onOpenCare?: () => void
}

/**
 * A short card that tells the user what stays on this phone and what PetLyfe
 * Care adds in the cloud.
 */
export function CareLock({ title, children, onOpenCare }: CareLockProps) {
  return (
    <Card className="care-lock">
      <div className="row">
        <b>{title}</b>
        <span className="tag">Care</span>
      </div>
      <Note>{children}</Note>
      {onOpenCare && (
        <div style={{ marginTop: 8 }}>
          <Button type="button" variant="ghost" onClick={onOpenCare}>
            See PetLyfe Care
          </Button>
        </div>
      )}
    </Card>
  )
}
