import type { Tab } from '../../types'

type SubTabsProps = {
  items: { tab: Tab; label: string }[]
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
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
