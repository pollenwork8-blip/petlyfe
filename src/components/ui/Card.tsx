import type { CSSProperties, ReactNode } from 'react'
import { Icon, type IconName } from '../../lib/icons'

type CardProps = { children: ReactNode; className?: string; style?: CSSProperties; id?: string }

export function Card({ children, className, style, id }: CardProps) {
  return (
    <div id={id} className={className ? `card ${className}` : 'card'} style={style}>
      {children}
    </div>
  )
}

export function Grid({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="grid" style={style}>
      {children}
    </div>
  )
}

type StatProps = { label: string; value: ReactNode; icon?: IconName; children?: ReactNode }

export function Stat({ label, value, icon, children }: StatProps) {
  return (
    <Card>
      <div className={icon ? 'k with-ic' : 'k'}>
        {icon && <Icon name={icon} size={12} />}
        <span>{label}</span>
      </div>
      <div className="v">{value}</div>
      {children}
    </Card>
  )
}
