import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { CalendarPicker } from './components/common/CalendarPicker'
import { EmployeeDetailContent } from './components/common/EmployeeDetailContent'
import { RecordForm } from './components/common/RecordForm'
import { PAGE_SIZE, RecordsTable } from './components/common/RecordsTable'
import { Header } from './components/layout/Header'
import { Sidebar } from './components/layout/Sidebar'
import { Avatar } from './components/ui/Avatar'
import { Badge } from './components/ui/Badge'
import { Icon } from './components/ui/Icon'
import { Logo } from './components/ui/Logo'
import { Modal } from './components/ui/Modal'
import { SummaryCards } from './components/ui/SummaryCards'
import { card, danger, dangerSolid, field, primary, secondary } from './components/ui/styles'
import {
  attendance,
  attendanceSchema,
  calendarEvents,
  columnLabels,
  dateLabel,
  daysBetween,
  demo,
  leaveTypes,
  moduleRoutes,
  money,
  net,
  period,
  rolePages,
  routeToModule,
  schemas,
  today,
} from './data/demoData'
import { DashboardPage } from './pages/DashboardPage'
import { EmployeeDetailPage } from './pages/EmployeeDetailPage'
import { LoginPage } from './pages/LoginPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'
import type { ModalState, Preferences, Role, Row, SortConfig } from './types/hris'

const compactDate = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' } as const
const dateKeys = ['hired', 'start', 'end', 'interview', 'date']
const budgets = ['salary', 'allowances', 'deductions']
const blank = (v: string) => v.trim() || '—'
const allowedUrl = (v: string) => /^https?:\/\//i.test(v)
const headingActions: Record<string, string> = {
  'Leave Management': 'Submit leave request',
  Payroll: 'Compute payroll',
  Performance: 'Add evaluation',
  Recruitment: 'Add applicant',
  'User Management': 'Create account',
}

function HRISShell() {
  const location = useLocation()
  const navigate = useNavigate()

  const [data, setData] = useState(demo)
  const [signedIn, setSignedIn] = useState(true)
  const [role, setRole] = useState<Role>('Super Admin')
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [popover, setPopover] = useState('')
  const [global, setGlobal] = useState('')
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState<SortConfig>(null)
  const [offset, setOffset] = useState(0)
  const [date, setDate] = useState(today)
  const [month, setMonth] = useState(period)
  const [modal, setModal] = useState<ModalState | null>(null)
  const [toast, setToast] = useState('')
  const [readNotices, setReadNotices] = useState(false)
  const [prefs, setPrefs] = useState<Preferences>({ name: 'Linaheim', email: true, weekly: false })

  const searchRef = useRef<HTMLInputElement>(null)
  const headerRef = useRef<HTMLElement>(null)

  const isEmployeeDetailRoute = /^\/employees\/.+/.test(location.pathname)
  const matchedPage = isEmployeeDetailRoute
    ? 'Employee Details'
    : routeToModule[location.pathname] || 'Dashboard'
  const page =
    matchedPage === 'Employee Details'
      ? rolePages[role].includes('Employees')
        ? 'Employee Details'
        : 'Dashboard'
      : rolePages[role].includes(matchedPage)
        ? matchedPage
        : 'Dashboard'

  const adminHR = ['Super Admin', 'HR Administrator', 'HR Manager'].includes(role)
  const currentAccount = data['User Management'].find(
    (a) => a.role === role && a.status === 'Active',
  )
  const self = data.Employees.find((e) => e.email === currentAccount?.email) || data.Employees[3]
  const user = currentAccount?.name || 'Demo user'
  const scoped = data.Employees.filter((e) =>
    role === 'Employee'
      ? e.id === self.id
      : role === 'Department Manager'
        ? e.department === self.department
        : true,
  )
  const workforce = scoped.filter((e) => !['Archived', 'Inactive'].includes(e.status))
  const depts = data.Departments.filter((d) => d.status !== 'Archived')
  const person = (id: string) => data.Employees.find((e) => e.id === id)
  const scopeIds = new Set(scoped.map((e) => e.id))
  const leaves = data['Leave Management'].filter((r) => scopeIds.has(r.employee))
  const pending = leaves.filter((r) => r.status === 'Pending').length

  const canEdit = (module: string) =>
    module === 'User Management' ? role === 'Super Admin' : adminHR && !!schemas[module]
  const canCreate = (module: string) => module === 'Leave Management' || canEdit(module)
  const canReview = (r: Row) =>
    role !== 'Employee' && r.employee !== self.id && scopeIds.has(r.employee)

  const schema = page === 'Attendance' ? attendanceSchema : schemas[page]
  const attendanceRows = attendance(workforce, date, leaves)
  const onLeave = (r: Row) => r.status === 'On leave'

  const selectRows = (module: string) =>
    module === 'Attendance'
      ? attendanceRows
      : module === 'Employees'
        ? scoped
        : (data[module] || []).filter(
            (r) =>
              (!r.employee || scopeIds.has(r.employee)) &&
              (module !== 'Payroll' || role !== 'Employee' || r.status === 'Processed'),
          )

  const sourceRows = selectRows(page)
  const statuses = [...new Set(sourceRows.map((r) => r.status))].sort()

  const matching = useMemo(() => {
    const filtered = sourceRows.filter(
      (r) =>
        (!status || r.status === status) &&
        (!department || (r.department || person(r.employee)?.department) === department) &&
        (page !== 'Payroll' || !month || r.period === month) &&
        (!query ||
          [...Object.values(r), person(r.employee)?.name || '']
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase())),
    )

    if (!sort) return filtered

    return [...filtered].sort((a, b) => {
      const getVal = (r: Row): string | number => {
        if (sort.key === 'employee') return person(r.employee)?.name || r.employee || ''
        if (sort.key === 'net') return net(r)
        if (sort.key === 'count') return workforce.filter((e) => e.department === r.name).length
        if (sort.key === 'days') return daysBetween(r.start, r.end)
        if (budgets.includes(sort.key) || (sort.key === 'overtime' && page === 'Payroll')) {
          return Number(r[sort.key] || 0)
        }
        return r[sort.key] || ''
      }
      const va = getVal(a)
      const vb = getVal(b)
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), undefined, { numeric: true })
      return sort.direction === 'asc' ? cmp : -cmp
    })
  }, [sourceRows, status, department, page, month, query, sort, workforce])

  const actualOffset = Math.min(offset, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1))

  const globalItems = global.trim()
    ? [
        ...rolePages[role]
          .filter((p) => p.toLowerCase().includes(global.toLowerCase()))
          .map((p) => ({ label: p, hint: 'Page', go: () => go(p) })),
        ...scoped
          .filter((e) => `${e.name} ${e.id}`.toLowerCase().includes(global.toLowerCase()))
          .slice(0, 5)
          .map((e) => ({
            label: e.name,
            hint: e.id,
            go: () => {
              resetTable()
              setMobile(false)
              setPopover('')
              setGlobal('')
              setModal(null)
              navigate(`/employees/${e.id}`)
            },
          })),
      ].slice(0, 8)
    : []

  function resetTable() {
    setQuery('')
    setDepartment('')
    setStatus('')
    setSort(null)
    setOffset(0)
  }

  function handleSort(key: string) {
    setOffset(0)
    setSort((prev) => {
      if (prev?.key === key) {
        return prev.direction === 'asc' ? { key, direction: 'desc' } : null
      }
      return { key, direction: 'asc' }
    })
  }

  function go(next: string) {
    if (!rolePages[role].includes(next)) return
    resetTable()
    setMobile(false)
    setPopover('')
    setGlobal('')
    setModal(null)
    navigate(moduleRoutes[next] || '/dashboard')
    window.scrollTo(0, 0)
  }

  function changeRole(next: Role) {
    setRole(next)
    setSignedIn(true)
    setPopover('')
    setModal(null)
    setMobile(false)
    setReadNotices(false)
    setGlobal('')
    resetTable()
    navigate('/dashboard')
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
      if (e.key === 'Escape') {
        setPopover('')
        setMobile(false)
      }
    }
    const outside = (e: PointerEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) {
        setPopover((p) => (p === 'sidebar' ? p : ''))
      }
    }
    window.addEventListener('keydown', keyboard)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', keyboard)
      window.removeEventListener('pointerdown', outside)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3800)
    return () => clearTimeout(timer)
  }, [toast])

  const say = (message: string) => setToast(message)
  const toggle = (key: string) => setPopover((p) => (p === key ? '' : key))

  function write(module: string, row: Row) {
    setData((prev) => {
      const old = prev[module].find((r) => r.id === row.id)
      const updated = {
        ...prev,
        [module]: old ? prev[module].map((r) => (r.id === row.id ? row : r)) : [...prev[module], row],
      }
      if (old && row.name !== old.name && ['Departments', 'Positions'].includes(module)) {
        const key = module === 'Departments' ? 'department' : 'position'
        updated.Employees = updated.Employees.map((r) =>
          r[key] === old.name ? { ...r, [key]: row.name } : r,
        )
        if (module === 'Departments') {
          updated.Positions = updated.Positions.map((r) =>
            r.department === old.name ? { ...r, department: row.name } : r,
          )
        } else {
          updated.Recruitment = updated.Recruitment.map((r) =>
            r.vacancy === old.name ? { ...r, vacancy: row.name } : r,
          )
        }
      }
      return updated
    })
  }

  function save(module: string, form: Row) {
    write(module, form)
    setModal(null)
    say(
      `${schemas[module].singular[0].toUpperCase() + schemas[module].singular.slice(1)} saved in this session.`,
    )
  }

  function cell(r: Row, key: string, module: string): ReactNode {
    if (key === 'status') return <Badge value={r.status} />
    if ((key === 'name' && module === 'Employees') || key === 'employee') {
      const employee = key === 'employee' ? person(r.employee) : r
      const label = employee?.name || r.employee
      return (
        <div className="flex min-w-[156px] items-center gap-2.5">
          <Avatar
            name={label}
            tone={(Number(employee?.id.slice(-3)) || 1) % 4}
            photo={employee?.photo}
          />
          <div>
            <div className="font-semibold text-ink">{label}</div>
            <div className="text-sm text-muted">{employee?.id || 'Demo employee'}</div>
          </div>
        </div>
      )
    }
    if (key === 'net') return <strong>{money(net(r))}</strong>
    if (key === 'count') return workforce.filter((e) => e.department === r.name).length
    if (key === 'days') return daysBetween(r.start, r.end)
    if (dateKeys.includes(key)) return dateLabel(r[key])
    if (budgets.includes(key) || (key === 'overtime' && module === 'Payroll')) {
      return money(+r[key])
    }
    return blank(r[key] || '')
  }

  function signOut() {
    setSignedIn(false)
    setPopover('')
    setMobile(false)
    setModal(null)
  }

  if (!signedIn) return <LoginPage accounts={data['User Management']} enter={changeRole} />

  const modalModule = modal?.module || (page === 'Employee Details' ? 'Employees' : page)
  const modalRow = modal?.row
  const balanceFor = (id: string, type: string) =>
    Math.max(
      0,
      (type === 'Vacation Leave' ? 15 : 10) -
        leaves
          .filter(
            (r) =>
              r.employee === id &&
              r.type === type &&
              r.status === 'Approved' &&
              r.start.startsWith(today.slice(0, 4)),
          )
          .reduce((sum, r) => sum + daysBetween(r.start, r.end), 0),
    )
  const balanceId =
    role === 'Employee'
      ? self.id
      : query.trim()
        ? scoped.find((e) => `${e.name} ${e.id}`.toLowerCase().includes(query.toLowerCase()))?.id
        : leaves[0]?.employee

  const activeNavPage = page === 'Employee Details' ? 'Employees' : page

  return (
    <div className="flex min-h-dvh">
      <Sidebar
        role={role}
        user={user}
        page={activeNavPage}
        collapsed={collapsed}
        mobile={mobile}
        setMobile={setMobile}
        popover={popover}
        toggle={toggle}
        go={go}
        signOut={signOut}
      />

      <div className={`w-full min-w-0 ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-[232px]'}`}>
        <Header
          headerRef={headerRef}
          searchRef={searchRef}
          page={page}
          role={role}
          user={user}
          mobile={mobile}
          setMobile={setMobile}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          popover={popover}
          setPopover={setPopover}
          toggle={toggle}
          global={global}
          setGlobal={setGlobal}
          globalItems={globalItems}
          prefs={prefs}
          readNotices={readNotices}
          setReadNotices={setReadNotices}
          pending={pending}
          go={go}
          openHelp={() => setModal({ kind: 'help' })}
          signOut={signOut}
        />

        <main className="mx-auto max-w-[1600px] px-4 pb-8 pt-5 sm:px-6 xl:px-7">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[27px] font-bold leading-tight tracking-[-.045em] sm:text-[30px]">
                  {page}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-xs font-semibold text-muted">
                  <span className="size-1.5 rounded-full bg-brand" /> Demo workspace
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {schema?.description ||
                  (page === 'Dashboard'
                    ? 'Your HR activity and workforce insights at a glance.'
                    : page === 'Employee Details'
                      ? 'View full employee profile, contact details, and employment history.'
                      : page === 'Reports'
                        ? 'Review workforce trends and export demo reports.'
                        : 'Manage your workspace preferences and demo session.')}
              </p>
            </div>

            {page === 'Dashboard' ? (
              <button
                type="button"
                className={secondary}
                onClick={() => setModal({ kind: 'events' })}
              >
                <Icon name="calendar" size={17} className="text-brand" />
                {dateLabel(today, compactDate)}
              </button>
            ) : schema && canCreate(page) ? (
              <button
                type="button"
                className={primary}
                onClick={() => setModal({ kind: 'form', module: page })}
              >
                <Icon name="plus" size={17} />
                {headingActions[page] || `Add ${schema.singular}`}
              </button>
            ) : null}
          </div>

          <Routes>
            <Route
              path="/dashboard"
              element={
                <DashboardPage
                  people={workforce}
                  departments={depts}
                  leaves={leaves}
                  role={role}
                  user={user}
                  go={go}
                  person={person}
                  openLeave={(row) => setModal({ kind: 'view', module: 'Leave Management', row })}
                  events={() => setModal({ kind: 'events' })}
                />
              }
            />
            <Route
              path="/employees/:id"
              element={
                <EmployeeDetailPage
                  employees={scoped}
                  canEdit={canEdit('Employees')}
                  onEdit={(row) => setModal({ kind: 'form', module: 'Employees', row })}
                  onArchive={(row) =>
                    setModal({ kind: 'confirm', module: 'Employees', row, action: 'Archived' })
                  }
                />
              }
            />
            <Route
              path="/reports"
              element={
                <ReportsPage
                  people={workforce}
                  directory={scoped}
                  leaves={leaves}
                  payroll={adminHR ? selectRows('Payroll') : null}
                />
              }
            />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  prefs={prefs}
                  setPrefs={setPrefs}
                  user={user}
                  role={role}
                  say={say}
                  signOut={signOut}
                  openHelp={() => setModal({ kind: 'help' })}
                />
              }
            />
            <Route
              path="*"
              element={
                schema ? (
                  <>
                    {page === 'Attendance' && (
                      <SummaryCards
                        items={[
                          ['Present', attendanceRows.filter((r) => r.status === 'Present').length],
                          ['Late arrivals', attendanceRows.filter((r) => r.status === 'Late').length],
                          ['On leave', attendanceRows.filter(onLeave).length],
                          ['Absent', attendanceRows.filter((r) => r.status === 'Absent').length],
                        ]}
                      />
                    )}
                    {page === 'Payroll' && (
                      <SummaryCards
                        items={
                          adminHR
                            ? [
                                ['Payroll records', matching.length],
                                [
                                  'Processed',
                                  matching.filter((r) => r.status === 'Processed').length,
                                ],
                                [
                                  'Total net pay',
                                  money(matching.reduce((sum, r) => sum + net(r), 0)),
                                ],
                              ]
                            : [
                                [
                                  'My payslips',
                                  matching.filter((r) => r.status === 'Processed').length,
                                ],
                                ['Payroll period', month || 'All periods'],
                              ]
                        }
                      />
                    )}
                    {page === 'Leave Management' && (
                      <SummaryCards
                        items={[
                          [role === 'Employee' ? 'My pending requests' : 'Pending requests', pending],
                          ['Approved', leaves.filter((l) => l.status === 'Approved').length],
                          [
                            'Vacation balance',
                            balanceId ? `${balanceFor(balanceId, 'Vacation Leave')} days` : '—',
                            balanceId ? person(balanceId)?.name : undefined,
                          ],
                          [
                            'Sick leave balance',
                            balanceId ? `${balanceFor(balanceId, 'Sick Leave')} days` : '—',
                            balanceId ? person(balanceId)?.name : undefined,
                          ],
                        ]}
                      />
                    )}
                    <section className={`${card} overflow-hidden`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <label className="flex h-11 w-full max-w-72 items-center gap-2 rounded-lg border border-line px-3 sm:w-64">
                            <Icon name="search" size={16} className="text-muted" />
                            <input
                              type="search"
                              aria-label={`Search ${page.toLowerCase()}`}
                              className="min-w-0 flex-1 bg-transparent outline-none"
                              placeholder={`Search ${page === 'Employees' ? 'employees' : 'records'}...`}
                              value={query}
                              onChange={(e) => {
                                setQuery(e.target.value)
                                setOffset(0)
                              }}
                            />
                          </label>
                          {['Employees', 'Positions', 'Attendance', 'Performance'].includes(page) &&
                            role !== 'Employee' && (
                              <select
                                className={`${field} w-auto max-w-full`}
                                aria-label="Filter by department"
                                value={department}
                                onChange={(e) => {
                                  setDepartment(e.target.value)
                                  setOffset(0)
                                }}
                              >
                                <option value="">All departments</option>
                                {depts.map((d) => (
                                  <option key={d.id}>{d.name}</option>
                                ))}
                              </select>
                            )}
                          {statuses.length > 0 && (
                            <select
                              className={`${field} w-auto`}
                              aria-label="Filter by status"
                              value={status}
                              onChange={(e) => {
                                setStatus(e.target.value)
                                setOffset(0)
                              }}
                            >
                              <option value="">All statuses</option>
                              {statuses.map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </select>
                          )}
                          {page === 'Attendance' && (
                            <input
                              type="date"
                              aria-label="Attendance date"
                              className={`${field} w-auto`}
                              value={date}
                              onChange={(e) => {
                                setDate(e.target.value)
                                setOffset(0)
                                setStatus('')
                              }}
                            />
                          )}
                          {page === 'Payroll' && (
                            <input
                              type="month"
                              aria-label="Payroll period"
                              className={`${field} w-auto`}
                              value={month}
                              onChange={(e) => {
                                setMonth(e.target.value)
                                setOffset(0)
                              }}
                            />
                          )}
                        </div>
                        {page === 'Attendance' && (
                          <button
                            type="button"
                            className={secondary}
                            onClick={() => setModal({ kind: 'calendar' })}
                          >
                            <Icon name="calendar" size={16} />
                            Calendar
                          </button>
                        )}
                        {page === 'Recruitment' && (
                          <button
                            type="button"
                            className={secondary}
                            onClick={() => setModal({ kind: 'vacancies' })}
                          >
                            <Icon name="briefcase" size={16} />
                            Job vacancies
                          </button>
                        )}
                      </div>
                      <RecordsTable
                        module={page}
                        columns={schema.columns}
                        rows={matching}
                        offset={actualOffset}
                        setOffset={setOffset}
                        sort={sort}
                        onSort={handleSort}
                        cell={cell}
                        open={(row) => setModal({ kind: 'view', module: page, row })}
                      />
                    </section>
                  </>
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
          </Routes>

          <footer className="mt-6 border-t border-line pt-4 text-sm text-muted">
            HRIS-Linaheim · Demonstration data only. Changes reset when you reload.
          </footer>
        </main>
      </div>

      {modal?.kind === 'form' && (
        <Modal
          key={`${modalModule}-${modalRow?.id || 'new'}`}
          title={`${modalRow ? 'Edit' : modalModule === 'Payroll' ? 'Compute' : 'New'} ${schemas[modalModule].singular}`}
          close={() => setModal(null)}
        >
          <RecordForm
            module={modalModule}
            row={modalRow}
            people={modalModule === 'Leave Management' && role === 'Employee' ? [self] : workforce}
            departments={depts}
            positions={data.Positions.filter((p) => p.status !== 'Archived')}
            save={(r) => save(modalModule, r)}
            cancel={() => setModal(null)}
            month={month}
          />
        </Modal>
      )}

      {modal?.kind === 'view' && modalRow && (
        <Modal
          title={
            modalModule === 'Employees'
              ? modalRow.name
              : modalModule === 'Payroll'
                ? 'Payslip preview'
                : `${(schemas[modalModule] || attendanceSchema).singular[0].toUpperCase() + (schemas[modalModule] || attendanceSchema).singular.slice(1)} details`
          }
          close={() => setModal(null)}
        >
          {modalModule === 'Employees' ? (
            <EmployeeDetailContent row={modalRow} />
          ) : (
            <div data-print={modalModule === 'Payroll' ? true : undefined}>
              {modalModule === 'Payroll' && (
                <div className="mb-4">
                  <Logo />
                  <p className="mt-2 text-muted">Demo payslip · {modalRow.period}</p>
                </div>
              )}
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  ...(schemas[modalModule] || attendanceSchema).columns,
                  ...(modalModule === 'Leave Management'
                    ? ['reason']
                    : modalModule === 'Recruitment'
                      ? ['resume']
                      : []),
                ].map((k) => (
                  <div key={k} className="rounded-lg bg-canvas p-3">
                    <dt className="mb-1 text-muted">
                      {columnLabels[k] || (k === 'resume' ? 'Resume' : 'Reason')}
                    </dt>
                    <dd className="break-words">
                      {k === 'resume' ? (
                        allowedUrl(modalRow.resume) ? (
                          <a
                            href={modalRow.resume}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-brand-action underline"
                          >
                            View resume
                          </a>
                        ) : (
                          'No resume provided'
                        )
                      ) : k === 'reason' ? (
                        modalRow.reason
                      ) : (
                        cell(modalRow, k, modalModule)
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              {modalModule === 'User Management' && (
                <p className="mt-4 text-muted">
                  <strong className="text-ink">Permitted modules:</strong>{' '}
                  {rolePages[modalRow.role as Role]?.join(', ')}
                </p>
              )}
              {modalModule === 'Leave Management' && (
                <p className="mt-4 text-muted">
                  {leaveTypes
                    .slice(0, 2)
                    .map((t) => `${t}: ${balanceFor(modalRow.employee, t)} days remaining`)
                    .join(' · ')}
                </p>
              )}
              {modalModule === 'Payroll' && modalRow.status !== 'Processed' && (
                <p className="mt-4 text-muted">
                  Mark this payroll record as processed before generating its payslip.
                </p>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {modalModule === 'Employees' && (
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  const targetId = modalRow.id
                  setModal(null)
                  navigate(`/employees/${targetId}`)
                }}
              >
                Open full profile <Icon name="arrow" size={15} />
              </button>
            )}
            {modalModule === 'Payroll' && modalRow.status === 'Processed' && (
              <button type="button" className={secondary} onClick={() => window.print()}>
                <Icon name="download" size={16} />
                Generate payslip
              </button>
            )}
            {modalModule === 'Leave Management' &&
              modalRow.status === 'Pending' &&
              canReview(modalRow) && (
                <>
                  <button
                    type="button"
                    className={danger}
                    onClick={() => setModal({ ...modal, kind: 'confirm', action: 'Rejected' })}
                  >
                    Reject request
                  </button>
                  <button
                    type="button"
                    className={primary}
                    onClick={() => {
                      write(modalModule, { ...modalRow, status: 'Approved' })
                      setModal(null)
                      say('Leave request approved.')
                    }}
                  >
                    Approve request
                  </button>
                </>
              )}
            {canEdit(modalModule) &&
              modalRow.status !== 'Archived' &&
              !(modalModule === 'Leave Management' && modalRow.status !== 'Pending') && (
                <button
                  type="button"
                  className={secondary}
                  onClick={() => setModal({ ...modal, kind: 'form' })}
                >
                  Edit details
                </button>
              )}
            {canEdit(modalModule) &&
              ['Employees', 'Departments', 'Positions'].includes(modalModule) &&
              modalRow.status !== 'Archived' && (
                <button
                  type="button"
                  className={danger}
                  onClick={() => setModal({ ...modal, kind: 'confirm', action: 'Archived' })}
                >
                  Archive
                </button>
              )}
            {modalModule === 'User Management' &&
              modalRow.id !== currentAccount?.id &&
              canEdit(modalModule) && (
                <button
                  type="button"
                  className={secondary}
                  onClick={() =>
                    setModal({
                      ...modal,
                      kind: 'confirm',
                      action: modalRow.status === 'Active' ? 'Inactive' : 'Active',
                    })
                  }
                >
                  {modalRow.status === 'Active' ? 'Deactivate account' : 'Activate account'}
                </button>
              )}
          </div>
        </Modal>
      )}

      {modal?.kind === 'confirm' && modalRow && (
        <Modal title="Confirm change" close={() => setModal(null)}>
          <p>
            Set this {schemas[modalModule].singular} to{' '}
            <strong>{modal.action?.toLowerCase()}</strong>? This updates the demo workspace for this
            session.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              className={secondary}
              onClick={() => setModal({ ...modal, kind: 'view' })}
            >
              Cancel
            </button>
            <button
              type="button"
              className={modal.action === 'Active' ? primary : dangerSolid}
              onClick={() => {
                write(modalModule, { ...modalRow, status: modal.action! })
                setModal(null)
                say('Record updated.')
              }}
            >
              Confirm change
            </button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'help' && (
        <Modal title="Help with HRIS-Linaheim" close={() => setModal(null)}>
          <div className="space-y-4 text-muted">
            <p>
              Use the sidebar to open a module. Search, sort, or filter its records, and select{' '}
              <b>View</b> to see details and available actions.
            </p>
            <p>
              To explore different permissions, use <b>Switch demo role / sign out</b> in your
              profile menu.
            </p>
            <p>
              This is a frontend demonstration. All records are fictional and edits reset on reload.
            </p>
          </div>
        </Modal>
      )}

      {modal?.kind === 'events' && (
        <Modal title="Upcoming HR events" close={() => setModal(null)}>
          <ul className="divide-y divide-line">
            {calendarEvents.map(([title, desc, d]) => (
              <li key={title} className="flex gap-3 py-3">
                <Icon name="calendar" className="mt-1 text-brand" />
                <div>
                  <strong>{title}</strong>
                  <p className="text-muted">
                    {dateLabel(d)} · {desc}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {modal?.kind === 'calendar' && (
        <Modal title="Attendance calendar" close={() => setModal(null)}>
          <CalendarPicker
            value={date}
            pick={(d) => {
              setDate(d)
              setStatus('')
              setOffset(0)
              setModal(null)
            }}
          />
        </Modal>
      )}

      {modal?.kind === 'vacancies' && (
        <Modal title="Job vacancies" close={() => setModal(null)}>
          <ul className="divide-y divide-line">
            {[...new Set(data.Recruitment.map((r) => r.vacancy))].map((v) => (
              <li key={v}>
                <button
                  type="button"
                  className="flex min-h-12 w-full justify-between gap-2 rounded-lg px-2 py-3 text-left hover:bg-canvas"
                  onClick={() => {
                    setQuery(v)
                    setOffset(0)
                    setModal(null)
                  }}
                >
                  <b>{v}</b>
                  <span className="text-muted">
                    {data.Recruitment.filter((r) => r.vacancy === v).length} applicants
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      <div className="pointer-events-none fixed inset-x-4 bottom-5 z-50 flex justify-end" role="status">
        {toast && (
          <div className="flex max-w-[420px] items-center gap-2 rounded-lg bg-ink px-4 py-3 font-semibold text-white shadow-lg">
            <Icon name="check" size={17} />
            {toast}
          </div>
        )}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <HRISShell />
    </BrowserRouter>
  )
}
