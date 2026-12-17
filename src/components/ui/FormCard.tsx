import type { ReactNode } from 'react'
import { Button } from './Button'
import { Card } from './Card'

type FormCardProps = {
  /** Small label at the top of the card. */
  title: string
  /** Label of the button that opens the form while it is closed. */
  action: string
  open: boolean
  onOpen: () => void
  /** Read-only stand-in for the fields while the form is closed. */
  summary?: ReactNode
  /** Content that stays visible whether the form is open or closed. */
  detail?: ReactNode
  /** Optional anchor id, so a button elsewhere can scroll here. */
  id?: string
  children: ReactNode
}

/**
 * A card whose fields stay hidden until asked for. The caller sets `open` back to
 * false when the form is saved, so a filled-in form never lingers on the screen.
 */
export function FormCard({ title, action, open, onOpen, summary, detail, id, children }: FormCardProps) {
  return (
    <Card id={id}>
      <div className="row">
        <div className="k">{title}</div>
        {!open && (
          <Button variant="ghost" type="button" onClick={onOpen}>
            {action}
          </Button>
        )}
      </div>
      {!open && summary}
      {open && children}
      {detail}
    </Card>
  )
}

type FormActionsProps = { onCancel: () => void; children: ReactNode }

/** Cancel beside the form's own submit button, in the app's standard row. */
export function FormActions({ onCancel, children }: FormActionsProps) {
  return (
    <div className="row" style={{ marginTop: 8 }}>
      <Button variant="ghost" type="button" onClick={onCancel}>
        Cancel
      </Button>
      {children}
    </div>
  )
}
