import { useState, type FormEvent } from 'react'
import { attendanceSchema, daysBetween, money, net, period, schemas, today } from '../../data/hrisSchema'
import type { Row } from '../../types/hris'
import { field, primary, secondary } from '../ui/styles'

const allowedUrl = (v: string) => /^https?:\/\//i.test(v)

type RecordFormProps = {
  module: string
  row?: Row
  people: Row[]
  departments: Row[]
  positions: Row[]
  month: string
  save: (r: Row) => void
  cancel: () => void
}

export function RecordForm({
  module,
  row,
  people,
  departments,
  positions,
  month,
  save,
  cancel,
}: RecordFormProps) {
  const [error, setError] = useState('')
  const prefixMap: Record<string, string> = {
    Employees: 'EMP',
    'Leave Management': 'LV',
    Payroll: 'PAY',
    'User Management': 'USR',
  }
  const activeSchema = module === 'Attendance' ? attendanceSchema : schemas[module]
  const [values, setValues] = useState<Row>(() => ({
    id:
      row?.id ||
      `${prefixMap[module] || module.slice(0, 3).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    employee: people[0]?.id || '',
    date: today,
    period: month || period,
    start: today,
    end: today,
    hired: today,
    salary: '0',
    allowances: '0',
    overtime: '0',
    deductions: '0',
    ...row,
  }))

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const result = { ...values }
    for (const [key, label, , optional] of activeSchema.fields) {
      result[key] = (result[key] || '').trim()
      if (!optional && !result[key]) {
        setError(`Enter ${label.toLowerCase()} before saving.`)
        return
      }
    }
    if (module === 'Leave Management' && daysBetween(result.start, result.end) < 1) {
      setError('End date must be on or after the start date.')
      return
    }
    if (module === 'Payroll' && net(result) < 0) {
      setError('Deductions cannot exceed total earnings.')
      return
    }
    if (['resume', 'document', 'photo'].some((k) => result[k] && !allowedUrl(result[k]))) {
      setError('Use an http or https link for photos and documents.')
      return
    }
    if (!result.status) result.status = module === 'Leave Management' ? 'Pending' : 'Active'
    save(result)
  }

  return (
    <form onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        {activeSchema.fields.map(([key, label, type = 'text', optional]) => {
          const options = Array.isArray(type)
            ? type.map((t) => [t, t])
            : type === 'departments'
              ? departments.map((d) => [d.name, d.name])
              : type === 'positions'
                ? positions
                    .filter((p) => module !== 'Employees' || !values.department || p.department === values.department)
                    .map((p) => [p.name, p.name])
                : type === 'employees'
                  ? people.map((e) => [e.id, e.name])
                  : null
          const value = values[key] || ''
          const change = (next: string) =>
            setValues((prev) => ({
              ...prev,
              [key]: next,
              ...(key === 'department' && module === 'Employees' ? { position: '' } : {}),
            }))

          return (
            <label
              key={key}
              className={`block space-y-1.5 font-semibold ${type === 'textarea' ? 'sm:col-span-2' : ''}`}
            >
              <span>
                {label}
                {optional && <span className="font-normal text-muted"> (optional)</span>}
              </span>
              {options ? (
                <select
                  className={field}
                  value={value}
                  required={!optional}
                  onChange={(e) => change(e.target.value)}
                >
                  <option value="">Select {label.toLowerCase()}</option>
                  {value && !options.some(([v]) => v === value) && <option value={value}>{value}</option>}
                  {options.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : type === 'textarea' ? (
                <textarea
                  className={`${field} min-h-24 resize-y py-2`}
                  value={value}
                  required={!optional}
                  onChange={(e) => change(e.target.value)}
                />
              ) : (
                <input
                  className={field}
                  type={typeof type === 'string' ? type : 'text'}
                  min={type === 'number' ? 0 : undefined}
                  step={type === 'number' ? '.01' : undefined}
                  value={value}
                  required={!optional}
                  onChange={(e) => change(e.target.value)}
                />
              )}
            </label>
          )
        })}
      </div>
      {module === 'Payroll' && (
        <p className="mt-4 rounded-lg bg-neutral-soft p-3 font-semibold text-ink">
          Calculated net pay: {money(net(values))}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-brand-line bg-brand-soft p-3 text-brand-deep">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondary} onClick={cancel}>
          Cancel
        </button>
        <button type="submit" className={primary}>
          Save {activeSchema.singular}
        </button>
      </div>
    </form>
  )
}
