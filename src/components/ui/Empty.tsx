import { Icon } from './Icon'

export function Empty({ label = 'No matching records' }: { label?: string }) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-12 text-center">
      <div className="grid size-11 place-items-center rounded-lg bg-neutral-soft text-neutral-strong">
        <Icon name="inbox" />
      </div>
      <strong>{label}</strong>
      <span className="text-muted">Try a different search or filter.</span>
    </div>
  )
}
