import type { ReactNode } from 'react'
import { Icon, type IconName } from '../../lib/icons'

type EmptyProps = {
  icon?: IconName
  title: string
  hint?: string
  action?: ReactNode
}

export function Empty({ icon, title, hint, action }: EmptyProps) {
  return (
    <div className="empty">
      {icon && (
        <span className="empty-icon">
          <Icon name={icon} size={18} />
        </span>
      )}
      <b>{title}</b>
      {hint && <span className="note">{hint}</span>}
      {action}
    </div>
  )
}
