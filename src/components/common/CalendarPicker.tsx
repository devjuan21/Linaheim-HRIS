import { useState } from 'react'
import { dateLabel, period } from '../../data/hrisSchema'
import { Icon } from '../ui/Icon'
import { iconButton } from '../ui/styles'

export function CalendarPicker({
  value,
  pick,
}: {
  value: string
  pick: (value: string) => void
}) {
  const [current, setCurrent] = useState(value.slice(0, 7) || period)
  const [y, m] = current.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const last = new Date(y, m, 0).getDate()

  function move(delta: number) {
    const n = new Date(y, m - 1 + delta, 1)
    setCurrent(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className={iconButton} aria-label="Previous month" onClick={() => move(-1)}>
          <Icon name="left" />
        </button>
        <strong>{dateLabel(`${current}-01`, { month: 'long', year: 'numeric' })}</strong>
        <button type="button" className={iconButton} aria-label="Next month" onClick={() => move(1)}>
          <Icon name="right" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <span key={d} className="pb-2 text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: first.getDay() }, (_, i) => (
          <span key={`blank${i}`} />
        ))}
        {Array.from({ length: last }, (_, i) => {
          const d = `${current}-${String(i + 1).padStart(2, '0')}`
          return (
            <button
              type="button"
              key={d}
              className={`min-h-11 rounded-lg ${d === value ? 'bg-brand-action text-white' : 'hover:bg-brand-soft'}`}
              aria-label={dateLabel(d)}
              aria-pressed={d === value}
              onClick={() => pick(d)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </>
  )
}
