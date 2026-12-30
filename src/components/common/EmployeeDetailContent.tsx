import type { ReactNode } from 'react'
import { dateLabel } from '../../data/hrisSchema'
import type { Row } from '../../types/hris'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { card } from '../ui/styles'

const blank = (v: string) => v.trim() || '—'
const allowedUrl = (v: string) => /^https?:\/\//i.test(v)

export function EmployeeDetailContent({ row: r }: { row: Row }) {
  const blocks: [string, [string, ReactNode][]][] = [
    [
      'Personal Information',
      [
        ['Full name', r.name],
        ['Address', blank(r.address || '')],
      ],
    ],
    [
      'Employment Information',
      [
        ['Department', r.department],
        ['Position', r.position],
        ['Date hired', dateLabel(r.hired)],
      ],
    ],
    [
      'Contact Information',
      [
        ['Email', r.email],
        ['Phone', r.phone],
      ],
    ],
    ['Emergency Contact', [['Contact', blank(r.emergency || '')]]],
    [
      'Documents',
      [
        [
          'Document',
          allowedUrl(r.document) ? (
            <a
              href={r.document}
              target="_blank"
              rel="noreferrer"
              className="text-brand-action underline"
            >
              Open document
            </a>
          ) : (
            'No documents attached'
          ),
        ],
      ],
    ],
    [
      'Employment History',
      [
        ['Latest update', blank(r.notes || '')],
        ['Hired', dateLabel(r.hired)],
      ],
    ],
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-canvas p-3">
        <Avatar name={r.name} photo={r.photo} />
        <div className="min-w-0 flex-1">
          <strong className="block">{r.name}</strong>
          <p className="text-muted">{r.id} · Demo employee record</p>
        </div>
        <Badge value={r.status} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {blocks.map(([title, details]) => (
          <section key={title} className={`${card} p-3`}>
            <h3 className="mb-2 font-bold">{title}</h3>
            <dl className="space-y-2">
              {details.map(([key, val]) => (
                <div key={key}>
                  <dt className="text-muted">{key}</dt>
                  <dd className="break-words">{val}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  )
}
