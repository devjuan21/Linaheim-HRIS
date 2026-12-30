import { useState } from 'react'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { SectionTitle } from '../components/ui/SectionTitle'
import { card, field, primary, secondary } from '../components/ui/styles'
import { attendance, daysBetween, money, net, shifted, today } from '../data/demoData'
import type { Row } from '../types/hris'

export function ReportsPage({
  people,
  directory,
  leaves,
  payroll,
}: {
  people: Row[]
  directory: Row[]
  leaves: Row[]
  payroll: Row[] | null
}) {
  const [from, setFrom] = useState(shifted(-6))
  const [to, setTo] = useState(today)
  const [type, setType] = useState('Attendance')
  const invalid = !from || !to || from > to
  const inclusive = (d: string) => d >= from && d <= to

  let columns = ['Date', 'Present', 'Late', 'On leave', 'Absent']
  const counts = (k: string) => {
    const records = k === 'status' ? directory : people
    return [...new Set(records.map((r) => r[k]))].map((v) => [
      v,
      records.filter((p) => p[k] === v).length,
    ])
  }

  const rows: (string | number)[][] = invalid
    ? []
    : type === 'Attendance'
      ? Array.from({ length: Math.min(366, Math.max(0, daysBetween(from, to))) }, (_, i) => {
          const d = new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10)
          const records = attendance(people, d, leaves)
          return [
            d,
            ...['Present', 'Late', 'On leave', 'Absent'].map(
              (s) => records.filter((r) => r.status === s).length,
            ),
          ]
        })
      : type === 'Leave'
        ? leaves
            .filter((r) => r.end >= from && r.start <= to)
            .map((r) => [
              people.find((e) => e.id === r.employee)?.name || r.employee,
              r.type,
              r.start,
              r.end,
              r.status,
            ])
        : type === 'Payroll'
          ? (payroll || [])
              .filter((r) => r.period >= from.slice(0, 7) && r.period <= to.slice(0, 7))
              .map((r) => [
                people.find((e) => e.id === r.employee)?.name || r.employee,
                r.period,
                money(net(r)),
                r.status,
              ])
          : type === 'New hires'
            ? people.filter((r) => inclusive(r.hired)).map((r) => [r.name, r.department, r.hired])
            : counts(type === 'Department distribution' ? 'department' : 'status')

  if (type === 'Leave') columns = ['Employee', 'Type', 'Start', 'End', 'Status']
  if (type === 'Payroll') columns = ['Employee', 'Period', 'Net pay', 'Status']
  if (type === 'New hires') columns = ['Employee', 'Department', 'Date hired']
  if (type === 'Department distribution') columns = ['Department', 'Employees']
  if (type === 'Employment status') columns = ['Status', 'Employees']

  function exportExcel() {
    const escape = (v: string) =>
      v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
    const content = [columns, ...rows]
      .map(
        (row) =>
          `<Row>${row
            .map(
              (v) =>
                `<Cell><Data ss:Type="${typeof v === 'number' ? 'Number' : 'String'}">${escape(String(v))}</Data></Cell>`,
            )
            .join('')}</Row>`,
      )
      .join('')
    const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Demo HR report"><Table>${content}</Table></Worksheet></Workbook>`
    const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'HRIS-Linaheim-report.xml'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section className={card}>
      <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
        <label className="space-y-1 font-semibold">
          Report type
          <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
            {[
              'Attendance',
              'Leave',
              ...(payroll ? ['Payroll'] : []),
              'New hires',
              'Department distribution',
              'Employment status',
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {!['Department distribution', 'Employment status'].includes(type) && (
          <>
            <label className="space-y-1 font-semibold">
              From
              <input
                type="date"
                className={field}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="space-y-1 font-semibold">
              To
              <input
                type="date"
                className={field}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondary}
            disabled={!rows.length}
            onClick={() => window.print()}
          >
            <Icon name="download" size={16} />
            Print / PDF
          </button>
          <button type="button" className={primary} disabled={!rows.length} onClick={exportExcel}>
            <Icon name="download" size={16} />
            Export Excel
          </button>
        </div>
      </div>

      <div data-print className="p-4">
        <SectionTitle
          title={`${type} report`}
          subtitle={`${rows.length} rows · Fictional HRIS-Linaheim demonstration data`}
        />
        {invalid ? (
          <p className="mt-4 text-brand-deep" role="alert">
            Choose a valid date range.
          </p>
        ) : !rows.length ? (
          <Empty />
        ) : (
          <div className="mt-3 overflow-x-auto" tabIndex={0} aria-label="Report data">
            <table className="w-full text-left">
              <thead className="bg-canvas">
                <tr>
                  {columns.map((c) => (
                    <th scope="col" key={c} className="whitespace-nowrap p-3">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className="whitespace-nowrap p-3 text-muted">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
