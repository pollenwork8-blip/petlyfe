import { Icon, type IconName } from '../../lib/icons'
import type { Tab } from '../../types'

type SubTabsProps = {
  items: { tab: Tab; label: string; icon?: IconName }[]
  value: Tab
  onChange: (tab: Tab) => void
}

export function SubTabs({ items, value, onChange }: SubTabsProps) {
  return (
    <div className="seg tabs" role="group" aria-label="Sections">
      {items.map((item) => {
        const on = item.tab === value
        return (
          <button
            key={item.tab}
            type="button"
            className={on ? undefined : 'ghost'}
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(item.tab)}
          >
            {item.icon && <Icon name={item.icon} size={12} />}
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
