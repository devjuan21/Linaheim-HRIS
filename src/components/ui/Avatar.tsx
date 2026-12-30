import { useState } from 'react'
import { initials } from '../../data/hrisSchema'

export function Avatar({
  name,
  tone = 0,
  small = false,
  photo,
}: {
  name: string
  tone?: number
  small?: boolean
  photo?: string
}) {
  const [failed, setFailed] = useState('')
  const toneClasses = [
    'bg-brand-soft text-brand-deep',
    'bg-neutral-soft text-neutral-strong',
    'bg-brand-on-deep text-brand-dark',
    'bg-canvas text-ink',
  ]
  return (
    <span
      aria-hidden="true"
      className={`${small ? 'size-8' : 'size-9'} inline-grid shrink-0 place-items-center overflow-hidden rounded-full text-xs font-bold ${toneClasses[tone % 4]}`}
    >
      {photo && failed !== photo ? (
        <img
          src={photo}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(photo)}
          className="size-full object-cover"
        />
      ) : (
        initials(name) || '—'
      )}
    </span>
  )
}
