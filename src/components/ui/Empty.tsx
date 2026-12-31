import { Icon } from './Icon'

export function Empty({ label = 'No matching records' }: { label?: string }) {
  return (
    <div className="grid justify-items-center gap-1.5 px-4 py-8 text-center">
      <div className="grid size-9 place-items-center rounded-lg bg-neutral-soft text-neutral-strong">
        <Icon name="inbox" size={16} />
      </div>
      <strong className="text-sm text-ink">{label}</strong>
      <span className="text-xs text-muted">Try adjusting your search or filter criteria.</span>
    </div>
  )
}
