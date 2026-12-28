import { Icon, type IconName } from '../../lib/icons'

type Option<T extends string> = { value: T; label: string; icon?: IconName }

type SegmentedProps<T extends string> = {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  return (
    <div className="seg">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === value ? undefined : 'ghost'}
          onClick={() => onChange(option.value)}
        >
          {option.icon && <Icon name={option.icon} size={13} />}
          {option.label}
        </button>
      ))}
    </div>
  )
}
