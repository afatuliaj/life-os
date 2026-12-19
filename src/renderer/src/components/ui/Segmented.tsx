interface Option<T extends string> {
  value: T
  label: string
}

interface Props<T extends string> {
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}

export default function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md'
}: Props<T>): JSX.Element {
  const pad = size === 'sm' ? 'px-2.5 py-1 text-[13px]' : 'px-3.5 py-1.5 text-sm'
  return (
    <div className="inline-flex rounded-full border border-black/8 bg-white/60 p-0.5 backdrop-blur">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={`${pad} rounded-full font-medium transition-colors ${
              active ? 'bg-slate-800 text-white shadow-sm' : 'text-sg-muted hover:text-sg-core'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
