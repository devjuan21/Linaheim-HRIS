import type { ReactNode } from 'react'

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-[16px] font-bold tracking-[-.025em] text-ink">{title}</h2>
        <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
      </div>
      {action}
    </div>
  )
}
