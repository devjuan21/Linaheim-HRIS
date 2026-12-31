import type { ReactNode } from 'react'
import { columnLabels } from '../../data/hrisSchema'
import type { Row, SortConfig } from '../../types/hris'
import { Empty } from '../ui/Empty'
import { Icon } from '../ui/Icon'
import { ghost, iconButton } from '../ui/styles'

export const PAGE_SIZE = 8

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
  const allSelected = selectable && pageRows.length > 0 && pageRows.every((r) => selectedIds!.includes(r.id))

  return (
    <>
      <div role="region" aria-label={`${module} records`} tabIndex={0} className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-canvas text-muted">
            <tr>
              {selectable && (
                <th scope="col" className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all on page"
                    className="size-4 accent-brand"
                    checked={allSelected}
                    onChange={() => onToggleAll!(pageRows.map((r) => r.id))}
                  />
                </th>
              )}
              {columns.map((k) => {
                const active = sort?.key === k
                return (
                  <th scope="col" key={k} className="whitespace-nowrap px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => onSort(k)}
                      className={`inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-left font-semibold transition-colors hover:text-ink ${
                        active ? 'text-brand-deep' : 'text-muted'
                      }`}
                      aria-label={`Sort by ${columnLabels[k] || k}`}
                    >
                      <span>{columnLabels[k] || k}</span>
                      <Icon
                        name="sort"
                        size={13}
                        className={active ? 'text-brand-action' : 'opacity-45'}
                      />
                    </button>
                  </th>
                )
              })}
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pageRows.map((r) => (
              <tr key={r.id} className="hover:bg-canvas">
                {selectable && (
                  <td className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.name || r.id}`}
                      className="size-4 accent-brand"
                      checked={selectedIds!.includes(r.id)}
                      onChange={() => onToggleSelect!(r.id)}
                    />
                  </td>
                )}
                {columns.map((k) => (
                  <td key={k} className="min-w-20 px-4 py-2.5 text-muted">
                    {cell(r, k, module)}
                  </td>
                ))}
                <td className="px-3 text-right whitespace-nowrap">
                  {renderActions ? (
                    renderActions(r)
                  ) : (
                    <button
                      type="button"
                      className={ghost}
                      onClick={() => open(r)}
                      aria-label={`View ${r.name || r.id}`}
                    >
                      View <Icon name="right" size={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2">
        <span className="text-muted">
          Showing {offset * PAGE_SIZE + 1}–{Math.min((offset + 1) * PAGE_SIZE, rows.length)} of{' '}
          {rows.length}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous page"
            className={`${iconButton} border border-control disabled:opacity-45`}
            disabled={offset === 0}
            onClick={() => setOffset(offset - 1)}
          >
            <Icon name="left" size={16} />
          </button>
          <span>
            Page {offset + 1} of {totalPages}
          </span>
          <button
            type="button"
            aria-label="Next page"
            className={`${iconButton} border border-control disabled:opacity-45`}
            disabled={(offset + 1) * PAGE_SIZE >= rows.length}
            onClick={() => setOffset(offset + 1)}
          >
            <Icon name="right" size={16} />
          </button>
        </div>
      </div>
    </>
  )
}
