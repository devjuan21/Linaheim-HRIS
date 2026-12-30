import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { SectionTitle } from '../components/ui/SectionTitle'
import { card, ghost } from '../components/ui/styles'
import { dateLabel, today } from '../data/hrisSchema'
import type { Role, Row } from '../types/hris'

const colors = [
  'var(--color-brand)',
  'var(--color-brand-dark)',
  'var(--color-brand-mid)',
  'var(--color-brand-light)',
  'var(--color-neutral-mark)',
  'var(--color-chart-gray)',
]

function HeroArt() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute right-0 top-0 hidden h-full w-[56%] sm:block"
      viewBox="0 0 520 160"
      preserveAspectRatio="xMaxYMid slice"
      fill="none"
    >
      <defs>
        <pattern id="grid-dots" width="15" height="15" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" className="fill-brand-on-deep" opacity=".25" />
        </pattern>
      </defs>
      <path d="M192 0h328v160H192z" fill="url(#grid-dots)" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <circle
          key={i}
          cx="425"
          cy="98"
          r={40 + i * 21}
          className="stroke-brand-light"
          opacity=".27"
        />
      ))}
      <path
        d="M243 140 294 106l40 11 52-54 39 18 55-42 40 9"
        className="stroke-brand-on-deep"
        strokeWidth="1.5"
        opacity=".62"
      />
      <path
        d="M243 140 294 106l40 11 52-54 39 18 55-42 40 9v112H243z"
        className="fill-brand-light"
        opacity=".1"
      />
      {[
        ['294', '106'],
        ['386', '63'],
        ['480', '39'],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3.5" className="fill-brand-on-deep" />
      ))}
      <path
        d="M453 120h14m-7-7v14m-107-94h10m-5-5v10"
        className="stroke-brand-on-deep"
        opacity=".7"
      />
    </svg>
  )
}

export type AnnouncementItem = {
  id: string
  title: string
  body: string
  event_date: string | null
  category: string
}

type DashboardProps = {
  people: Row[]
  departments: Row[]
  leaves: Row[]
  attendanceRows: Row[]
  announcements: AnnouncementItem[]
  role: Role
  user: string
  go: (p: string) => void
  person: (id: string) => Row | undefined
  openLeave: (row: Row) => void
  events: () => void
}

export function DashboardPage({
  people,
  departments,
  leaves,
  attendanceRows,
  announcements,
  role,
  user,
  go,
  person,
  openLeave,
  events,
}: DashboardProps) {
  const present = attendanceRows.filter((r) => ['Present', 'Late'].includes(r.status)).length
  const absent = attendanceRows.filter((r) => r.status === 'Absent').length
  const onLeave = attendanceRows.filter((r) => r.status === 'On leave').length
  const pending = leaves.filter((r) => r.status === 'Pending')

  const metrics = [
    ['Total Employees', people.length, 'users', 'bg-brand-soft text-brand-deep', 'Employees', 'Active workforce'],
    [
      'Present Today',
      present,
      'check',
      'bg-neutral-soft text-neutral-strong',
      'Attendance',
      `${people.length ? Math.round((present / people.length) * 100) : 0}% of workforce`,
    ],
    [
      'On Leave',
      onLeave,
      'calendar',
      'bg-neutral-soft text-neutral-strong',
      'Leave Management',
      `${pending.length} pending requests`,
    ],
    ['Absent Today', absent, 'minus', 'bg-brand-soft text-brand-deep', 'Attendance', 'Recorded today'],
  ] as const

  const groups = departments
    .map((d, i) => ({
      id: d.id,
      name: d.name,
      total: people.filter((p) => p.department === d.name).length,
      color: colors[i % colors.length],
    }))
    .filter((d) => d.total > 0)

  const unassigned = people.length - groups.reduce((n, d) => n + d.total, 0)
  if (unassigned > 0) {
    groups.push({ id: 'other', name: 'Other', total: unassigned, color: 'var(--color-chart-pale)' })
  }

  const chartData = [
    {
      label: dateLabel(today, { month: 'short', day: 'numeric' }),
      Present: present,
      Late: attendanceRows.filter((r) => r.status === 'Late').length,
      'On leave': onLeave,
      Absent: absent,
    },
  ]

  const recentActivities = [
    ...(role !== 'Employee'
      ? [...people]
          .sort((a, b) => (b.hired || '').localeCompare(a.hired || ''))
          .slice(0, 2)
          .map((e) => ({
            title: `${e.name} joined the team`,
            detail: `Employee • ${e.department || 'Unassigned'}`,
            date: e.hired,
            icon: 'recruit',
          }))
      : []),
    ...leaves.slice(0, 2).map((l) => ({
      title: `${person(l.employee)?.name || 'Employee'} · ${l.type}`,
      detail: `Leave request • ${l.status}`,
      date: l.start,
      icon: 'calendar',
    })),
  ]

  const roleCopy: Record<Role, { badge: string; subtitle: string }> = {
    'Super Admin': {
      badge: 'SYSTEM ADMINISTRATION',
      subtitle: 'System-wide overview across employees, payroll, and access control.',
    },
    'HR Admin': {
      badge: 'HR ADMINISTRATION',
      subtitle: 'Manage employee lifecycle, attendance, leave approvals, and recruitment.',
    },
    'HR Staff': {
      badge: 'HR OPERATIONS',
      subtitle: 'Track daily employee records, attendance, and onboarding tasks.',
    },
    'Payroll Admin': {
      badge: 'PAYROLL OPERATIONS',
      subtitle: 'Monitor attendance summaries, payroll runs, and compensation records.',
    },
    'Department Manager': {
      badge: 'DEPARTMENT OVERVIEW',
      subtitle: 'Review your department team attendance, leave requests, and performance.',
    },
    Employee: {
      badge: 'EMPLOYEE SELF-SERVICE',
      subtitle: "Here's a look at your attendance, leave balances, and payslips.",
    },
  }

  return (
    <div className="space-y-5">
      <section className="relative isolate overflow-hidden rounded-xl bg-brand-deep px-6 py-[21px] text-white sm:px-7">
        <HeroArt />
        <div className="relative max-w-lg">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-brand-light/55 bg-brand-dark/60 px-2.5 py-1 text-xs font-semibold tracking-wider text-brand-on-deep">
            <span className="size-1.5 rounded-full bg-brand-light" /> {roleCopy[role].badge}
          </div>
          <h2 className="text-[25px] font-bold leading-tight tracking-[-.035em] sm:text-[29px]">
            Welcome back, {user.split(' ')[0]}.
          </h2>
          <p className="mt-2 text-sm text-brand-on-deep">{roleCopy[role].subtitle}</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {metrics.map(([title, value, icon, tone, link, foot]) => (
          <button
            type="button"
            key={title}
            onClick={() => go(link)}
            className={`${card} group relative min-w-0 p-3.5 text-left hover:border-brand-mid sm:p-4`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className={`grid size-9 place-items-center rounded-lg ${tone}`}>
                <Icon name={icon} size={19} />
              </span>
              <Icon
                name="arrow"
                size={15}
                className="text-muted transition-colors group-hover:text-brand-action"
              />
            </div>
            <p className="mt-2.5 text-sm font-medium text-muted">{title}</p>
            <div className="mt-0.5 text-[29px] font-bold leading-tight tracking-[-.055em] tabular-nums">
              {value}
            </div>
            <p className="mt-1.5 text-sm text-muted">{foot}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <section className={`${card} min-w-0 p-4 sm:p-5`}>
          <SectionTitle
            title="Attendance Overview"
            subtitle="Live attendance summary recorded for today"
          />
          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-sm bg-brand" />
              Present
            </span>
            <span className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-sm bg-neutral-mark" />
              Absent
            </span>
          </div>
          {attendanceRows.length ? (
            <div className="mt-3 h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-line)" />
                  <XAxis
                    dataKey="label"
                    axisLine={{ stroke: 'var(--color-line)' }}
                    tickLine={false}
                    tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--color-canvas)' }}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid var(--color-line)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Present" fill="var(--color-brand)" radius={[3, 3, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Absent" fill="var(--color-neutral-mark)" radius={[3, 3, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty label="No attendance records for today" />
          )}
        </section>

        <section className={`${card} min-w-0 p-4 sm:p-5`}>
          <SectionTitle title="Employees by Department" subtitle="Headcount across the organization" />
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4">
            <div className="relative mx-auto size-[150px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={groups.length ? groups : [{ id: 'empty', name: 'None', total: 1, color: 'var(--color-neutral-soft)' }]}
                    dataKey="total"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={72}
                    strokeWidth={0}
                  >
                    {(groups.length ? groups : [{ id: 'empty', color: 'var(--color-neutral-soft)' }]).map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Pie>
                  {groups.length > 0 && (
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid var(--color-line)',
                        fontSize: '12px',
                      }}
                    />
                  )}
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 grid content-center text-center">
                <strong className="text-[28px] leading-tight tracking-[-.06em]">{people.length}</strong>
                <span className="text-sm text-muted">Employees</span>
              </div>
            </div>
            <div className="min-w-[156px] grow space-y-2.5">
              {groups.map((d) => (
                <div key={d.id} className="flex items-center gap-2 text-sm">
                  <i className="size-2.5 shrink-0 rounded-[3px]" style={{ background: d.color }} />
                  <span className="flex-1 text-muted">{d.name}</span>
                  <b className="tabular-nums">{d.total}</b>
                </div>
              ))}
              {!groups.length && <span className="text-muted">No employees recorded yet.</span>}
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <section className={`${card} p-4 sm:p-5`}>
          <SectionTitle title="Recent Employee Activity" subtitle="Latest database updates" />
          {recentActivities.length ? (
            <ul className="mt-2 divide-y divide-line">
              {recentActivities.map((a, i) => (
                <li key={i} className="flex items-center gap-3 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-neutral-soft text-neutral-strong">
                    <Icon name={a.icon} size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className="block">{a.title}</strong>
                    <span className="text-muted">{a.detail}</span>
                  </div>
                  <span className="hidden text-muted sm:inline">
                    {dateLabel(a.date, { month: 'short', day: 'numeric' })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty label="No recent activity" />
          )}
        </section>

        <section className={`${card} p-4 sm:p-5`}>
          <SectionTitle
            title="Announcements & Events"
            subtitle="Published HR announcements"
            action={
              <button type="button" className={ghost} onClick={events}>
                View all <Icon name="right" size={15} />
              </button>
            }
          />
          {announcements.length ? (
            <ul className="mt-2 divide-y divide-line">
              {announcements.slice(0, 3).map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  {item.event_date ? (
                    <span className="grid w-11 shrink-0 place-items-center rounded-lg bg-brand-soft py-1 text-brand-deep">
                      <b>{item.event_date.slice(-2)}</b>
                      <span className="text-xs font-semibold uppercase">
                        {dateLabel(item.event_date, { month: 'short' })}
                      </span>
                    </span>
                  ) : (
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-deep">
                      <Icon name="calendar" size={17} />
                    </span>
                  )}
                  <div>
                    <strong>{item.title}</strong>
                    <p className="text-muted">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty label="No announcements published" />
          )}
        </section>
      </div>

      <section className={`${card} p-4 sm:p-5`}>
        <SectionTitle
          title="Pending Leave Requests"
          subtitle={`${pending.length} awaiting review`}
          action={
            <button type="button" className={ghost} onClick={() => go('Leave Management')}>
              View requests <Icon name="arrow" size={15} />
            </button>
          }
        />
        {pending.length ? (
          <ul className="mt-2 divide-y divide-line">
            {pending.slice(0, 4).map((l, i) => (
              <li key={l.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-canvas"
                  onClick={() => openLeave(l)}
                >
                  <Avatar name={person(l.employee)?.name || 'Employee'} tone={i} />
                  <div className="flex-1">
                    <strong>{person(l.employee)?.name || l.employee}</strong>
                    <p className="text-muted">
                      {l.type} · {dateLabel(l.start, { month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                  <Badge value={l.status} />
                  <Icon name="right" size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty label="No pending requests" />
        )}
      </section>
    </div>
  )
}
