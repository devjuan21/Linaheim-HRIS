import type { ReactNode } from 'react'
import { columnLabels } from '../../data/hrisSchema'
import type { Row, SortConfig } from '../../types/hris'
import { Empty } from '../ui/Empty'
import { Icon } from '../ui/Icon'
import { ghost } from '../ui/styles'

export const PAGE_SIZE = 10

type RecordsTableProps = {
  module: string
  columns: string[]
  rows: Row[]
  offset: number
  setOffset: (n: number) => void
  sort: SortConfig
  onSort: (key: string) => void
  cell: (r: Row, k: string, m: string) => ReactNode
  open: (r: Row) => void
  renderActions?: (r: Row) => ReactNode
  selectedIds?: string[]
  onToggleSelect?: (id: string) => void
  onToggleAll?: (pageIds: string[]) => void
}

export function RecordsTable({
  module,
  columns,
  rows,
  offset,
  setOffset,
  sort,
  onSort,
  cell,
  open,
  renderActions,
  selectedIds,
  onToggleSelect,
  onToggleAll,
}: RecordsTableProps) {
  if (!rows.length) return <Empty />

  const totalPages = Math.ceil(rows.length / PAGE_SIZE)
  const pageRows = rows.slice(offset * PAGE_SIZE, (offset + 1) * PAGE_SIZE)
  const selectable = Boolean(selectedIds && onToggleSelect && onToggleAll)
  const allSelected =
    selectable && pageRows.length > 0 && pageRows.every((r) => selectedIds!.includes(r.id))

  return (
    <>
      <div role="region" aria-label={`${module} records`} tabIndex={0} className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-line bg-canvas text-xs text-muted">
            <tr>
              {selectable && (
                <th scope="col" className="w-9 px-3.5 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all on page"
                    className="size-3.5 accent-brand"
                    checked={allSelected}
                    onChange={() => onToggleAll!(pageRows.map((r) => r.id))}
                  />
                </th>
              )}
              {columns.map((k) => {
                const active = sort?.key === k
                return (
                  <th scope="col" key={k} className="whitespace-nowrap px-3.5 py-2.5 font-semibold">
                    <button
                      type="button"
                      onClick={() => onSort(k)}
                      className={`inline-flex items-center gap-1 rounded py-0.5 text-left font-semibold transition-colors hover:text-ink ${
                        active ? 'text-brand-deep' : 'text-muted'
                      }`}
                      aria-label={`Sort by ${columnLabels[k] || k}`}
                    >
                      <span>{columnLabels[k] || k}</span>
                      <Icon
                        name="sort"
                        size={12}
                        className={active ? 'text-brand-action' : 'opacity-40'}
                      />
                    </button>
                  </th>
                )
              })}
              <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pageRows.map((r) => (
              <tr
                key={r.id}
                tabIndex={0}
                onClick={() => open(r)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    open(r)
                  }
                }}
                className="group cursor-pointer transition-colors hover:bg-brand-soft/45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-action"
              >
                {selectable && (
                  <td className="w-9 px-3.5 py-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.name || r.id}`}
                      className="size-3.5 accent-brand"
                      checked={selectedIds!.includes(r.id)}
                      onChange={() => onToggleSelect!(r.id)}
                    />
                  </td>
                )}
                {columns.map((k) => (
                  <td key={k} className="min-w-20 px-3.5 py-2 text-ink/85">
                    {cell(r, k, module)}
                  </td>
                ))}
                <td
                  className="whitespace-nowrap px-3.5 py-2 text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  {renderActions ? (
                    renderActions(r)
                  ) : (
                    <button
                      type="button"
                      className={ghost}
                      onClick={() => open(r)}
                      aria-label={`View ${r.name || r.id}`}
                    >
                      View <Icon name="right" size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas/30 px-3.5 py-2 text-xs text-muted">
        <span className="tabular-nums">
          Showing {offset * PAGE_SIZE + 1}–{Math.min((offset + 1) * PAGE_SIZE, rows.length)} of{' '}
          {rows.length}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page"
            className="inline-grid size-7 place-items-center rounded-md border border-line bg-surface text-ink hover:border-control hover:bg-canvas disabled:opacity-45"
            disabled={offset === 0}
            onClick={() => setOffset(offset - 1)}
          >
            <Icon name="left" size={14} />
          </button>
          <span className="px-1.5 font-medium text-ink tabular-nums">
            Page {offset + 1} of {totalPages}
          </span>
          <button
            type="button"
            aria-label="Next page"
            className="inline-grid size-7 place-items-center rounded-md border border-line bg-surface text-ink hover:border-control hover:bg-canvas disabled:opacity-45"
            disabled={(offset + 1) * PAGE_SIZE >= rows.length}
            onClick={() => setOffset(offset + 1)}
          >
            <Icon name="right" size={14} />
          </button>
        </div>
      </div>
    </>
  )
}
