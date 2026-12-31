import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
import { card, danger, dangerSolid, filterField, primary, secondary } from './components/ui/styles'
import {
  attendanceSchema,
  columnLabels,
  dateLabel,
  daysBetween,
  emptyWorkspaceData,
  leaveTypes,
  moduleRoutes,
  moduleTableMap,
  money,
  net,
  period,
  rolePages,
  routeToModule,
  schemas,
  today,
} from './data/hrisSchema'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { DashboardPage, type AnnouncementItem } from './pages/DashboardPage'
import { EmployeeDetailPage } from './pages/EmployeeDetailPage'
import { LoginPage } from './pages/LoginPage'
import { OnboardingDetailPage } from './pages/OnboardingDetailPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ReportsPage } from './pages/ReportsPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SettingsPage } from './pages/SettingsPage'
import { SuperAdminControlCenterPage } from './pages/SuperAdminControlCenterPage'
import { UserManagementPage } from './pages/UserManagementPage'
import { defaultRouteForRole, fetchCurrentUserContext, signOutUser } from './services/authService'
import {
  deleteModuleRecord,
  fetchAllWorkspaceData,
  fetchAnnouncements,
  fetchNotifications,
  markNotificationsRead,
  processLeaveDecision,
  saveAttendanceRecord,
  saveDepartmentRecord,
  saveEmployeeRecord,
  saveLeaveRequestRecord,
  savePayrollRecord,
  savePerformanceRecord,
  savePositionRecord,
  saveRecruitmentRecord,
  saveUserPreferences,
  updateAccountStatus,
} from './services/hrisService'
import {
  archiveOrRestoreRecord,
  fetchCompanies,
  saveTrainingProgram,
  type CompanyRow,
} from './services/superAdminService'
import type { AuthUserContext, ModalState, Preferences, Role, Row, SortConfig } from './types/hris'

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

  const [authUser, setAuthUser] = useState<AuthUserContext | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState('')
  const [data, setData] = useState<Record<string, Row[]>>(emptyWorkspaceData)
  const [companies, setCompanies] = useState<CompanyRow[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState('')
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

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
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [readNotices, setReadNotices] = useState(false)
  const [prefs, setPrefs] = useState<Preferences>({ name: 'HRIS-Linaheim', email: true, weekly: false })

  const searchRef = useRef<HTMLInputElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate
  const authUserRef = useRef(authUser)
  authUserRef.current = authUser

  const loadWorkspace = useCallback(
    async (ctx: AuthUserContext, targetDate: string) => {
      setDataLoading(true)
      setDataError('')
      try {
        const [workspaceData, annList, notifList, companyList] = await Promise.all([
          fetchAllWorkspaceData(targetDate),
          fetchAnnouncements().catch(() => []),
          fetchNotifications(ctx.userId).catch(() => []),
          fetchCompanies().catch(() => []),
        ])
        setData(workspaceData)
        setAnnouncements(annList)
        setUnreadCount(notifList.filter((n) => !n.is_read).length)
        setCompanies(companyList)
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Failed to load workspace data from Supabase.')
      } finally {
        setDataLoading(false)
      }
    },
    [],
  )

  const syncAuth = useCallback(async (showLoader = false) => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false)
      setAuthUser(null)
      return
    }
    if (showLoader) setAuthLoading(true)
    setAuthError('')
    try {
      const ctx = await fetchCurrentUserContext()
      setAuthUser(ctx)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication check failed.')
      setAuthUser(null)
    } finally {
      if (showLoader) setAuthLoading(false)
    }
  }, [])

  // Run initial session restoration once on mount and subscribe to auth state changes without route-change re-runs
  useEffect(() => {
    void syncAuth(true)
    if (!supabase) return
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        navigateRef.current('/reset-password', { replace: true })
        return
      }
      if (event === 'SIGNED_OUT') {
        setAuthUser(null)
        setData(emptyWorkspaceData)
        return
      }
      if (event === 'SIGNED_IN' && session?.user?.id !== authUserRef.current?.userId) {
        void syncAuth(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [syncAuth])

  // Fetch workspace data when authenticated user changes or attendance date changes (without blocking shell)
  useEffect(() => {
    if (authUser) {
      void loadWorkspace(authUser, date)
    }
  }, [authUser?.userId, date, loadWorkspace])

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

  const role: Role = authUser?.role || 'Employee'
  const user = authUser?.fullName || 'User'

  const isEmployeeDetailRoute = /^\/employees\/.+/.test(location.pathname)
  const isOnboardingDetailRoute = /^\/onboarding\/.+/.test(location.pathname)
  const matchedPage = isEmployeeDetailRoute
    ? 'Employee Details'
    : isOnboardingDetailRoute
      ? 'Onboarding Details'
      : routeToModule[location.pathname] || 'Dashboard'
  const page =
    matchedPage === 'Employee Details'
      ? rolePages[role].includes('Employees')
        ? 'Employee Details'
        : 'Dashboard'
      : matchedPage === 'Onboarding Details'
        ? rolePages[role].includes('Onboarding')
          ? 'Onboarding Details'
          : 'Dashboard'
        : rolePages[role].includes(matchedPage)
          ? matchedPage
          : 'Dashboard'

  const adminHR = ['Super Admin', 'HR Admin', 'HR Staff'].includes(role)
  const payrollAuthorized = ['Super Admin', 'Payroll Admin'].includes(role)
  const scopedByCompany = <T extends Row>(rows: T[]): T[] =>
    selectedCompanyId ? rows.filter((r) => !r.company_id || r.company_id === selectedCompanyId) : rows
  const scoped = scopedByCompany(data.Employees)
  const workforce = scoped.filter((e) => !['Archived', 'Inactive'].includes(e.status))
  const depts = scopedByCompany(data.Departments).filter((d) => d.status !== 'Archived')
  const person = (id: string) => data.Employees.find((e) => e.id === id)
  const leaves = scopedByCompany(data['Leave Management'])
  const pending = leaves.filter((r) => r.status === 'Pending').length

  const canEdit = (module: string) => {
    if (role === 'Super Admin') return Boolean(schemas[module] || module === 'Attendance')
    if (module === 'User Management') return false
    if (module === 'Payroll') return payrollAuthorized
    return adminHR && Boolean(schemas[module] || module === 'Attendance')
  }
  const canCreate = (module: string) => module === 'Leave Management' || canEdit(module)
  const canReview = (r: Row) =>
    role !== 'Employee' && r.employee !== authUser?.employeeId

  const schema = page === 'Attendance' ? attendanceSchema : schemas[page]
  const attendanceRows = data.Attendance
  const onLeave = (r: Row) => r.status === 'On leave'

  const sourceRows = page === 'Attendance' ? attendanceRows : data[page] || []
  const statuses = [...new Set(sourceRows.map((r) => r.status).filter(Boolean))].sort()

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
          .filter((e) => `${e.name} ${e.employee_number}`.toLowerCase().includes(global.toLowerCase()))
          .slice(0, 5)
          .map((e) => ({
            label: e.name,
            hint: e.employee_number || e.id.slice(0, 8),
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
    setSelectedIds([])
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

  const say = (message: string) => setToast(message)
  const toggle = (key: string) => setPopover((p) => (p === key ? '' : key))

  async function save(module: string, form: Row) {
    if (!authUser) return
    const isNew = !data[module]?.some((r) => r.id === form.id)
    const activeSchema = module === 'Attendance' ? attendanceSchema : schemas[module]
    try {
      if (module === 'Departments') {
        await saveDepartmentRecord(form, isNew)
      } else if (module === 'Positions') {
        await savePositionRecord(form, depts, isNew)
      } else if (module === 'Employees') {
        await saveEmployeeRecord(form, depts, data.Positions, isNew)
      } else if (module === 'Attendance') {
        await saveAttendanceRecord(form, isNew)
      } else if (module === 'Leave Management') {
        await saveLeaveRequestRecord(form, Math.max(1, daysBetween(form.start, form.end)), isNew)
      } else if (module === 'Payroll') {
        await savePayrollRecord(form, isNew)
      } else if (module === 'Recruitment') {
        await saveRecruitmentRecord(form, data.Positions, isNew)
      } else if (module === 'Performance') {
        await savePerformanceRecord(form, isNew)
      } else if (module === 'Training') {
        await saveTrainingProgram(form, isNew)
      } else {
        throw new Error(`Unsupported module: ${module}`)
      }
      setModal(null)
      say(
        `${activeSchema.singular[0].toUpperCase() + activeSchema.singular.slice(1)} saved to Supabase.`,
      )
      await loadWorkspace(authUser, date)
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to save record.')
    }
  }

  function exportTableCsv(moduleName: string, columns: string[], rows: Row[]) {
    const csvCell = (val: string) => `"${String(val ?? '').replaceAll('"', '""')}"`
    const header = columns.map((c) => csvCell(columnLabels[c] || c)).join(',')
    const lines = rows.map((r) =>
      columns
        .map((c) => {
          if (c === 'employee') return csvCell(person(r.employee)?.name || r.employee || '')
          if (c === 'net') return csvCell(String(net(r)))
          if (c === 'count') return csvCell(String(workforce.filter((e) => e.department === r.name).length))
          return csvCell(r[c] || '')
        })
        .join(','),
    )
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `HRIS-Linaheim-${moduleName.toLowerCase().replaceAll(' ', '-')}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function handleConfirmAction() {
    if (!modal?.row || !modal.action || !authUser) return
    const targetModule = modal.module || page
    try {
      if (targetModule === 'Leave Management' && (modal.action === 'Approved' || modal.action === 'Rejected')) {
        await processLeaveDecision(modal.row.id, modal.action)
      } else if (targetModule === 'User Management' && (modal.action === 'Active' || modal.action === 'Inactive')) {
        await updateAccountStatus(modal.row.id, modal.action)
      } else if (targetModule === 'Employees' && (modal.action === 'Archived' || modal.action === 'Active')) {
        await archiveOrRestoreRecord('employees', modal.row.id, modal.action === 'Archived')
      } else if (targetModule === 'Departments' && (modal.action === 'Archived' || modal.action === 'Active')) {
        await archiveOrRestoreRecord('departments', modal.row.id, modal.action === 'Archived')
      } else if (targetModule === 'Positions' && (modal.action === 'Archived' || modal.action === 'Active')) {
        await archiveOrRestoreRecord('positions', modal.row.id, modal.action === 'Archived')
      } else if (targetModule === 'Training' && (modal.action === 'Archived' || modal.action === 'Active')) {
        await archiveOrRestoreRecord('training_programs', modal.row.id, modal.action === 'Archived')
      }
      setModal(null)
      say('Record updated in Supabase.')
      await loadWorkspace(authUser, date)
    } catch (err) {
      say(err instanceof Error ? err.message : 'Update failed.')
    }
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
            tone={(Number(employee?.employee_number?.slice(-3)) || 1) % 4}
            photo={employee?.photo}
          />
          <div>
            <div className="font-semibold text-ink transition-colors group-hover:text-brand-deep group-hover:underline decoration-brand-line underline-offset-2">
              {label}
            </div>
            <div className="text-sm text-muted">
              {employee?.employee_number || employee?.id?.slice(0, 8) || 'Employee'}
            </div>
          </div>
        </div>
      )
    }
    if (key === 'net') return <strong>{money(net(r))}</strong>
    if (key === 'count') return workforce.filter((e) => e.department === r.name).length
    if (key === 'days') return r.days || daysBetween(r.start, r.end)
    if (dateKeys.includes(key)) return dateLabel(r[key])
    if (budgets.includes(key) || (key === 'overtime' && module === 'Payroll')) {
      return money(+r[key])
    }
    return blank(r[key] || '')
  }

  async function signOut() {
    await signOutUser()
    setAuthUser(null)
    setData(emptyWorkspaceData)
    setPopover('')
    setMobile(false)
    setModal(null)
  }

  if (authLoading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas p-6">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface px-5 py-4 shadow-panel">
          <Logo compact />
          <span className="font-semibold text-ink">Connecting to HRIS-Linaheim...</span>
        </div>
      </main>
    )
  }

  if (location.pathname === '/reset-password') {
    return <ResetPasswordPage onComplete={syncAuth} />
  }

  if (!authUser) {
    if (location.pathname !== '/login') {
      return <Navigate to="/login" replace />
    }
    return <LoginPage onSignedIn={syncAuth} externalError={authError} />
  }

  if (location.pathname === '/login') {
    return <Navigate to={defaultRouteForRole(authUser.role)} replace />
  }

  const modalModule = modal?.module || (page === 'Employee Details' ? 'Employees' : page)
  const modalRow = modal?.row
  const activeNavPage =
    page === 'Employee Details'
      ? 'Employees'
      : page === 'Onboarding Details'
        ? 'Onboarding'
        : page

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
        signOut={() => void signOut()}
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
          setReadNotices={(v) => {
            setReadNotices(v)
            if (v && authUser) void markNotificationsRead(authUser.userId)
          }}
          pending={unreadCount || pending}
          go={go}
          openHelp={() => setModal({ kind: 'help' })}
          signOut={() => void signOut()}
          companies={companies.filter((c) => c.status !== 'Archived')}
          selectedCompanyId={selectedCompanyId}
          onSelectCompany={setSelectedCompanyId}
        />

        <main className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold leading-tight tracking-[-.03em] text-ink sm:text-2xl">
                  {page}
                </h1>
                {dataLoading && (
                  <span className="text-xs text-muted">Syncing...</span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                {schema?.description ||
                  (page === 'Dashboard'
                    ? 'Your HR activity and workforce insights at a glance.'
                    : page === 'Employee Details'
                      ? 'View full employee profile, contact details, and employment history.'
                      : page === 'Onboarding' || page === 'Onboarding Details'
                        ? 'Manage new hire preboarding, checklists, documents, and HR approvals.'
                      : page === 'Reports'
                        ? 'Review workforce trends and export reports from Supabase.'
                        : 'Manage your workspace preferences and account.')}
              </p>
            </div>

            {page === 'Dashboard' ? (
              <button
                type="button"
                className={secondary}
                onClick={() => setModal({ kind: 'events' })}
              >
                <Icon name="calendar" size={16} className="text-brand" />
                {dateLabel(today, compactDate)}
              </button>
            ) : schema && canCreate(page) && page !== 'User Management' ? (
              <button
                type="button"
                className={primary}
                onClick={() => setModal({ kind: 'form', module: page })}
              >
                <Icon name="plus" size={16} />
                {headingActions[page] || `Add ${schema.singular}`}
              </button>
            ) : null}
          </div>

          {dataError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-brand-line bg-brand-soft p-4 text-sm text-brand-deep"
            >
              <strong>Database error:</strong> {dataError}
            </div>
          )}

          <Routes>
            <Route
              path="/dashboard"
              element={
                <DashboardPage
                  people={workforce}
                  departments={depts}
                  leaves={leaves}
                  attendanceRows={attendanceRows}
                  announcements={announcements}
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
              path="/onboarding"
              element={
                rolePages[role].includes('Onboarding') ? (
                  <OnboardingPage
                    role={role}
                    companies={companies.filter((c) => c.status !== 'Archived')}
                    departments={depts}
                    positions={data.Positions.filter((p) => p.status !== 'Archived')}
                    employees={scoped}
                    accounts={data['User Management']}
                    selectedCompanyId={selectedCompanyId}
                    say={say}
                  />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
            <Route
              path="/onboarding/:id"
              element={
                rolePages[role].includes('Onboarding') ? (
                  <OnboardingDetailPage
                    role={role}
                    accounts={data['User Management']}
                    say={say}
                  />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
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
                  attendanceRows={attendanceRows}
                  payroll={payrollAuthorized ? data.Payroll : null}
                />
              }
            />
            <Route
              path="/control-center"
              element={
                role === 'Super Admin' ? (
                  <SuperAdminControlCenterPage
                    companies={companies}
                    employees={data.Employees}
                    departments={data.Departments}
                    positions={data.Positions}
                    accounts={data['User Management']}
                    onRefresh={() => loadWorkspace(authUser, date)}
                    say={say}
                  />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
            <Route
              path="/user-management"
              element={
                role === 'Super Admin' ? (
                  <UserManagementPage
                    accounts={data['User Management']}
                    currentUserId={authUser.userId}
                    currentRole={role}
                    onRefresh={() => loadWorkspace(authUser, date)}
                    say={say}
                  />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  prefs={prefs}
                  onSavePrefs={async (next) => {
                    try {
                      await saveUserPreferences(authUser.userId, next)
                      setPrefs(next)
                      say('Preferences saved.')
                    } catch (err) {
                      say(err instanceof Error ? err.message : 'Could not save preferences.')
                    }
                  }}
                  user={user}
                  role={role}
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
                          payrollAuthorized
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
                          ['Rejected', leaves.filter((l) => l.status === 'Rejected').length],
                          ['Total requests', leaves.length],
                        ]}
                      />
                    )}
                    <section className={`${card} overflow-hidden`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/40 px-3.5 py-2.5">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <label className="flex h-9 w-full min-w-[200px] max-w-xs items-center gap-2 rounded-lg border border-line bg-surface px-2.5 transition-colors focus-within:border-brand-action hover:border-control sm:w-64">
                            <Icon name="search" size={15} className="text-muted" />
                            <input
                              type="search"
                              aria-label={`Search ${page.toLowerCase()}`}
                              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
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
                                className={filterField}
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
                              className={filterField}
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
                              className={filterField}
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
                              className={filterField}
                              value={month}
                              onChange={(e) => {
                                setMonth(e.target.value)
                                setOffset(0)
                              }}
                            />
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {role === 'Super Admin' && selectedIds.length > 0 && (
                            <button
                              type="button"
                              className={danger}
                              onClick={() => setBulkConfirmOpen(true)}
                            >
                              <Icon name="trash" size={14} /> Delete ({selectedIds.length})
                            </button>
                          )}
                          {role === 'Super Admin' && matching.length > 0 && (
                            <button
                              type="button"
                              className={secondary}
                              onClick={() => exportTableCsv(page, schema.columns, matching)}
                            >
                              <Icon name="download" size={14} /> Export CSV
                            </button>
                          )}
                          {page === 'Attendance' && (
                            <button
                              type="button"
                              className={secondary}
                              onClick={() => setModal({ kind: 'calendar' })}
                            >
                              <Icon name="calendar" size={15} />
                              Calendar
                            </button>
                          )}
                          {page === 'Recruitment' && (
                            <button
                              type="button"
                              className={secondary}
                              onClick={() => setModal({ kind: 'vacancies' })}
                            >
                              <Icon name="briefcase" size={15} />
                              Job vacancies
                            </button>
                          )}
                        </div>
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
                        open={(row) =>
                          page === 'Employees'
                            ? navigate(`/employees/${row.id}`)
                            : setModal({ kind: 'view', module: page, row })
                        }
                        selectedIds={role === 'Super Admin' && moduleTableMap[page] ? selectedIds : undefined}
                        onToggleSelect={(id) =>
                          setSelectedIds((prev) =>
                            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                          )
                        }
                        onToggleAll={(pageIds) =>
                          setSelectedIds((prev) =>
                            pageIds.every((id) => prev.includes(id))
                              ? prev.filter((id) => !pageIds.includes(id))
                              : [...new Set([...prev, ...pageIds])],
                          )
                        }
                        renderActions={
                          role === 'Super Admin' && moduleTableMap[page]
                            ? (r) => (
                                <div className="inline-flex items-center justify-end gap-0.5">
                                  <button
                                    type="button"
                                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink transition-colors hover:bg-neutral-soft"
                                    onClick={() => setModal({ kind: 'view', module: page, row: r })}
                                    aria-label={`View ${r.name || r.id}`}
                                  >
                                    <Icon name="eye" size={13} /> View
                                  </button>
                                  <button
                                    type="button"
                                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink transition-colors hover:bg-neutral-soft"
                                    onClick={() => setModal({ kind: 'form', module: page, row: r })}
                                    aria-label={`Edit ${r.name || r.id}`}
                                  >
                                    <Icon name="edit" size={13} /> Edit
                                  </button>
                                  {r.status === 'Archived' &&
                                    ['Employees', 'Departments', 'Positions', 'Training'].includes(page) && (
                                      <button
                                        type="button"
                                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink transition-colors hover:bg-neutral-soft"
                                        onClick={() =>
                                          setModal({ kind: 'confirm', module: page, row: r, action: 'Active' })
                                        }
                                        aria-label={`Restore ${r.name || r.id}`}
                                      >
                                        <Icon name="restore" size={13} /> Restore
                                      </button>
                                    )}
                                  <button
                                    type="button"
                                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-brand-deep transition-colors hover:bg-brand-soft"
                                    onClick={() => {
                                      setDeleteError('')
                                      setModal({ kind: 'delete', module: page, row: r })
                                    }}
                                    aria-label={`Delete ${r.name || r.id}`}
                                  >
                                    <Icon name="trash" size={13} /> Delete
                                  </button>
                                </div>
                              )
                            : undefined
                        }
                      />
                    </section>
                  </>
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />
          </Routes>
        </main>
      </div>

      {modal?.kind === 'form' && (
        <Modal
          key={`${modalModule}-${modalRow?.id || 'new'}`}
          title={`${modalRow ? 'Edit' : modalModule === 'Payroll' ? 'Compute' : 'New'} ${(modalModule === 'Attendance' ? attendanceSchema : schemas[modalModule]).singular}`}
          close={() => setModal(null)}
        >
          <RecordForm
            module={modalModule}
            row={modalRow}
            people={
              modalModule === 'Leave Management' && role === 'Employee'
                ? workforce.filter((e) => e.id === authUser.employeeId)
                : workforce
            }
            departments={depts}
            positions={data.Positions.filter((p) => p.status !== 'Archived')}
            save={(r) => void save(modalModule, r)}
            cancel={() => setModal(null)}
            month={month}
          />
          {modalRow && role === 'Super Admin' && moduleTableMap[modalModule] && (
            <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-4">
              <span className="text-xs text-muted">
                Restricted Super Admin action
              </span>
              <button
                type="button"
                className={danger}
                onClick={() => {
                  setDeleteError('')
                  setModal({ kind: 'delete', module: modalModule, row: modalRow })
                }}
              >
                <Icon name="trash" size={15} /> Delete{' '}
                {(modalModule === 'Attendance' ? attendanceSchema : schemas[modalModule]).singular}
              </button>
            </div>
          )}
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
                  <p className="mt-2 text-muted">Payslip · {modalRow.period}</p>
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
              {modalModule === 'Payroll' && modalRow.status !== 'Processed' && (
                <p className="mt-4 text-muted">
                  Finalize this payroll run before generating its official payslip.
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
                    onClick={async () => {
                      try {
                        await processLeaveDecision(modalRow.id, 'Approved')
                        setModal(null)
                        say('Leave request approved.')
                        await loadWorkspace(authUser, date)
                      } catch (err) {
                        say(err instanceof Error ? err.message : 'Unable to approve leave request.')
                      }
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
              ['Employees', 'Departments', 'Positions', 'Training'].includes(modalModule) && (
                <button
                  type="button"
                  className={modalRow.status === 'Archived' ? secondary : danger}
                  onClick={() =>
                    setModal({
                      ...modal,
                      kind: 'confirm',
                      action: modalRow.status === 'Archived' ? 'Active' : 'Archived',
                    })
                  }
                >
                  {modalRow.status === 'Archived' ? 'Restore' : 'Archive'}
                </button>
              )}
            {modalModule === 'User Management' &&
              modalRow.id !== authUser.userId &&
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
            <strong>{modal.action?.toLowerCase()}</strong>?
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
              onClick={() => void handleConfirmAction()}
            >
              Confirm change
            </button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'delete' && modalRow && moduleTableMap[modalModule] && (
        <Modal
          title={`Delete ${(modalModule === 'Attendance' ? attendanceSchema : schemas[modalModule]).singular.replace(/^\w/, (c) => c.toUpperCase())}?`}
          close={() => {
            setDeleteError('')
            setModal(null)
          }}
        >
          <p className="text-ink">
            Are you sure you want to delete{' '}
            <strong>
              {modalRow.name || person(modalRow.employee)?.name || modalRow.id}
            </strong>
            ? This action will permanently remove the record if no protected dependencies exist.
          </p>

          {deleteError && (
            <div
              role="alert"
              className="mt-4 space-y-3 rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-deep"
            >
              <p>{deleteError}</p>
              {modalRow.status !== 'Archived' &&
                ['Employees', 'Departments', 'Positions', 'Training'].includes(modalModule) && (
                  <button
                    type="button"
                    className={secondary}
                    onClick={async () => {
                      const archiveTable = moduleTableMap[modalModule] as
                        | 'employees'
                        | 'departments'
                        | 'positions'
                        | 'training_programs'
                      try {
                        await archiveOrRestoreRecord(
                          archiveTable,
                          modalRow.id,
                          true,
                          'Archived instead of delete due to dependent records',
                        )
                        setDeleteError('')
                        setModal(null)
                        say(`Record archived.`)
                        await loadWorkspace(authUser, date)
                      } catch (err) {
                        setDeleteError(err instanceof Error ? err.message : 'Unable to archive record.')
                      }
                    }}
                  >
                    Archive Instead
                  </button>
                )}
            </div>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              className={secondary}
              disabled={deleting}
              onClick={() => {
                setDeleteError('')
                setModal(null)
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className={dangerSolid}
              disabled={deleting}
              onClick={async () => {
                setDeleteError('')
                setDeleting(true)
                try {
                  await deleteModuleRecord(moduleTableMap[modalModule], modalRow.id)
                  setModal(null)
                  say('Record deleted from Supabase.')
                  await loadWorkspace(authUser, date)
                } catch (err) {
                  setDeleteError(err instanceof Error ? err.message : 'Unable to delete record.')
                } finally {
                  setDeleting(false)
                }
              }}
            >
              {deleting
                ? 'Deleting...'
                : `Delete ${(modalModule === 'Attendance' ? attendanceSchema : schemas[modalModule]).singular.replace(/^\w/, (c) => c.toUpperCase())}`}
            </button>
          </div>
        </Modal>
      )}

      {bulkConfirmOpen && moduleTableMap[page] && (
        <Modal title="Confirm bulk deletion" close={() => setBulkConfirmOpen(false)}>
          <p className="text-ink">
            Delete <strong>{selectedIds.length}</strong> selected record(s) from{' '}
            <strong>{page}</strong>? Records with protected dependencies or finalized payroll locks
            will be skipped.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              className={secondary}
              disabled={deleting}
              onClick={() => setBulkConfirmOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={dangerSolid}
              disabled={deleting}
              onClick={async () => {
                setDeleting(true)
                let deleted = 0
                let skipped = 0
                for (const id of selectedIds) {
                  try {
                    await deleteModuleRecord(moduleTableMap[page], id, 'Bulk deleted by Super Admin')
                    deleted++
                  } catch {
                    skipped++
                  }
                }
                setDeleting(false)
                setBulkConfirmOpen(false)
                setSelectedIds([])
                say(
                  skipped > 0
                    ? `Deleted ${deleted} record(s); ${skipped} protected record(s) skipped.`
                    : `Deleted ${deleted} record(s).`,
                )
                await loadWorkspace(authUser, date)
              }}
            >
              {deleting ? 'Processing...' : `Delete ${selectedIds.length} record(s)`}
            </button>
          </div>
        </Modal>
      )}

      {modal?.kind === 'help' && (
        <Modal title="Help with HRIS-Linaheim" close={() => setModal(null)}>
          <div className="space-y-4 text-muted">
            <p>
              Use the sidebar to open a module. Search, sort, or filter records, and select{' '}
              <b>View</b> to see details and available actions.
            </p>
            <p>
              Access is enforced by Supabase Authentication and PostgreSQL Row Level Security based
              on your assigned role.
            </p>
          </div>
        </Modal>
      )}

      {modal?.kind === 'events' && (
        <Modal title="Announcements & Events" close={() => setModal(null)}>
          {announcements.length ? (
            <ul className="divide-y divide-line">
              {announcements.map((item) => (
                <li key={item.id} className="flex gap-3 py-3">
                  <Icon name="calendar" className="mt-1 text-brand" />
                  <div>
                    <strong>{item.title}</strong>
                    <p className="text-muted">
                      {item.event_date ? `${dateLabel(item.event_date)} · ` : ''}
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No announcements published yet.</p>
          )}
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
            {[...new Set(data.Recruitment.map((r) => r.vacancy).filter(Boolean))].map((v) => (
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
