import { card } from './styles'

export function SummaryCards({ items }: { items: [string, string | number, string?][] }) {
  return (
    <div className="mb-3.5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(([name, value, note]) => (
        <div key={name} className={`${card} p-3.5`}>
          <p className="text-xs font-medium text-muted">{name}</p>
          <strong className="mt-0.5 block break-words text-lg tracking-tight text-ink tabular-nums">
            {value}
          </strong>
          {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
        </div>
      ))}
    </div>
  )
}
