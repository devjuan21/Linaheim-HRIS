import { Icon } from './Icon'

export function Badge({ value }: { value: string }) {
  const tone = ['Active', 'Approved', 'Present', 'Processed', 'Accepted', 'Completed', 'Verified'].includes(value)
    ? 'positive'
    : ['Pending', 'Probationary', 'Late', 'Interview', 'On leave', 'Screening', 'In Progress', 'Awaiting Approval', 'Submitted', 'Not Started', 'Requested'].includes(value)
      ? 'waiting'
      : ['Rejected', 'Absent'].includes(value)
        ? 'negative'
        : 'default'

  const color = {
    positive: 'bg-neutral-soft text-ink',
    waiting: 'border border-brand-line bg-surface text-brand-deep',
    negative: 'bg-brand-soft text-brand-deep',
    default: 'border border-line bg-canvas text-muted',
  }[tone]

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${color}`}
    >
      {tone === 'default' ? (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      ) : (
        <Icon
          name={tone === 'positive' ? 'check' : tone === 'waiting' ? 'clock' : 'close'}
          size={13}
        />
      )}{' '}
      {value}
    </span>
  )
}
