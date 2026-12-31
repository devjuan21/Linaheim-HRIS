import linaLogo from '../../lina-logo.png'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src={linaLogo}
        alt="HRIS-Linaheim"
        className="size-10 shrink-0 object-contain"
      />
      {!compact && (
        <div className="leading-tight whitespace-nowrap">
          <strong className="block text-base tracking-tight text-ink">HRIS-Linaheim</strong>
          <span className="text-sm text-muted">People Operations</span>
        </div>
      )}
    </div>
  )
}
