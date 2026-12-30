import { Icon } from './Icon'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand text-white">
        <Icon name="logo" size={22} />
      </span>
      {!compact && (
        <div className="leading-tight whitespace-nowrap">
          <strong className="block text-base tracking-tight text-ink">HRIS-Linaheim</strong>
          <span className="text-sm text-muted">People Operations</span>
        </div>
      )}
    </div>
  )
}
