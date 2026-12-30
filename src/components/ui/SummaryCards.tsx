import { card } from './styles'

export function SummaryCards({ items }: { items: [string, string | number, string?][] }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(([name, value, note]) => (
        <div key={name} className={`${card} p-4`}>
          <p className="text-muted">{name}</p>
          <strong className="mt-1 block break-words text-xl tracking-tight text-ink">{value}</strong>
          {note && <p className="mt-1 text-muted">{note}</p>}
        </div>
      ))}
    </div>
  )
}
