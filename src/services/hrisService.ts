import { requireSupabase } from '../lib/supabase'
import type { Preferences, Role, Row } from '../types/hris'

export const HRIS_MODULES = [
  'Employees',
  'Departments',
  'Positions',
  'Attendance',
  'Leave Management',
  'Payroll',
  'Recruitment',
  'Performance',
  'Training',
  'User Management',
] as const

export async function fetchAllWorkspaceData(attendanceDate: string): Promise<Record<string, Row[]>> {
  const sb = requireSupabase()

  const [
    empRes,
    deptRes,
    posRes,
    attRes,
    leaveRes,
    payrollRes,
    appRes,
    perfRes,
    trainRes,
    userRes,
  ] = await Promise.all([
    sb
      .from('employees')
      .select(
        'id, employee_number, full_name, first_name, middle_name, last_name, work_email, phone, hire_date, employment_status, photo_path, notes, company_id, department_id, position_id, departments!employees_department_id_fkey(name), positions(title)',
      )
      .order('hire_date', { ascending: false }),
    sb
      .from('departments')
      .select('id, code, name, description, status, company_id, head_employee_id, employees!fk_departments_head_employee(full_name)')
      .order('name'),
    sb
      .from('positions')
      .select('id, code, title, description, status, department_id, departments(name)')
      .order('title'),
    sb
      .from('attendance_records')
      .select('id, employee_id, company_id, attendance_date, time_in, time_out, total_working_minutes, overtime_minutes, status, remarks')
      .eq('attendance_date', attendanceDate),
    sb
      .from('leave_requests')
      .select('id, employee_id, company_id, start_date, end_date, total_days, reason, status, leave_types(name)')
      .order('created_at', { ascending: false }),
    sb
      .from('payroll_run_employees')
      .select(
        'id, employee_id, basic_salary, allowances_total, overtime_pay, bonuses_total, other_earnings_total, tax_deductions, statutory_deductions, other_deductions, net_pay, status, payroll_periods(code, name, company_id)',
      )
      .order('created_at', { ascending: false }),
    sb
      .from('job_applications')
      .select('id, status, applied_at, applicants(id, full_name, email), job_postings(title), interviews(scheduled_at)')
      .order('applied_at', { ascending: false }),
    sb
      .from('performance_reviews')
      .select('id, employee_id, period_label, overall_rating, remarks, status')
      .order('created_at', { ascending: false }),
    sb
      .from('training_programs')
      .select('id, code, title, provider, start_date, end_date, description, status, company_id')
      .order('created_at', { ascending: false }),
    sb
      .from('profiles')
      .select('id, full_name, email, status, user_roles(roles(name))')
      .order('full_name'),
  ])

  const unwrapName = (rel: unknown, key: string): string => {
    if (!rel) return ''
    if (Array.isArray(rel)) return String((rel[0] as Record<string, unknown>)?.[key] || '')
    return String((rel as Record<string, unknown>)[key] || '')
  }

  const Employees: Row[] = (empRes.data || []).map((e) => ({
    id: e.id,
    employee_number: e.employee_number || '',
    name: e.full_name || `${e.first_name} ${e.last_name}`,
    department: unwrapName(e.departments, 'name'),
    department_id: e.department_id || '',
    company_id: e.company_id || '',
    position: unwrapName(e.positions, 'title'),
    position_id: e.position_id || '',
    status: e.employment_status || 'Active',
    email: e.work_email || '',
    phone: e.phone || '',
    hired: e.hire_date || '',
    photo: e.photo_path || '',
    notes: e.notes || '',
  }))

  const Departments: Row[] = (deptRes.data || []).map((d) => ({
    id: d.id,
    code: d.code || '',
    name: d.name || '',
    company_id: d.company_id || '',
    head: unwrapName(d.employees, 'full_name') || 'Unassigned',
    description: d.description || '',
    status: d.status || 'Active',
  }))

  const Positions: Row[] = (posRes.data || []).map((p) => ({
    id: p.id,
    code: p.code || '',
    name: p.title || '',
    department: unwrapName(p.departments, 'name'),
    department_id: p.department_id || '',
    description: p.description || '',
    status: p.status || 'Active',
  }))

  const fmtTime = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—'
  const fmtMins = (mins: number) =>
    mins > 0 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : '—'

  const Attendance: Row[] = (attRes.data || []).map((a) => ({
    id: a.id,
    employee: a.employee_id,
    date: a.attendance_date,
    clockIn: fmtTime(a.time_in),
    clockOut: fmtTime(a.time_out),
    hours: fmtMins(a.total_working_minutes || 0),
    overtime: a.overtime_minutes ? fmtMins(a.overtime_minutes) : '—',
    status: a.status,
  }))

  const leaves: Row[] = (leaveRes.data || []).map((l) => ({
    id: l.id,
    employee: l.employee_id,
    type: unwrapName(l.leave_types, 'name') || 'Leave',
    start: l.start_date,
    end: l.end_date,
    days: String(l.total_days),
    reason: l.reason || '',
    status: l.status,
  }))

  const Payroll: Row[] = (payrollRes.data || []).map((p) => ({
    id: p.id,
    employee: p.employee_id,
    period: unwrapName(p.payroll_periods, 'code') || unwrapName(p.payroll_periods, 'name'),
    salary: String(p.basic_salary || 0),
    allowances: String(p.allowances_total || 0),
    overtime: String(p.overtime_pay || 0),
    deductions: String(
      Number(p.tax_deductions || 0) +
        Number(p.statutory_deductions || 0) +
        Number(p.other_deductions || 0),
    ),
    status: p.status === 'Finalized' ? 'Processed' : p.status,
  }))

  const Recruitment: Row[] = (appRes.data || []).map((app) => {
    const applicant = Array.isArray(app.applicants) ? app.applicants[0] : app.applicants
    const posting = Array.isArray(app.job_postings) ? app.job_postings[0] : app.job_postings
    const interviewList = Array.isArray(app.interviews) ? app.interviews : []
    return {
      id: app.id,
      name: String((applicant as Record<string, unknown>)?.full_name || 'Applicant'),
      vacancy: String((posting as Record<string, unknown>)?.title || ''),
      email: String((applicant as Record<string, unknown>)?.email || ''),
      resume: '',
      interview: interviewList[0]?.scheduled_at
        ? String(interviewList[0].scheduled_at).slice(0, 10)
        : '',
      status: app.status,
    }
  })

  const Performance: Row[] = (perfRes.data || []).map((r) => ({
    id: r.id,
    employee: r.employee_id,
    period: r.period_label,
    rating: String(r.overall_rating || ''),
    remarks: r.remarks || '',
    status: r.status,
  }))

  const Training: Row[] = (trainRes.data || []).map((t) => ({
    id: t.id,
    code: t.code || '',
    name: t.title,
    provider: t.provider || '',
    start: t.start_date || '',
    end: t.end_date || '',
    description: t.description || '',
    company_id: t.company_id || '',
    status: t.status,
  }))

  const userManagement: Row[] = (userRes.data || []).map((u) => {
    const roleList = Array.isArray(u.user_roles) ? u.user_roles : []
    const firstRole = roleList[0]?.roles as { name?: string } | undefined
    return {
      id: u.id,
      name: u.full_name,
      email: u.email,
      role: firstRole?.name || 'Employee',
      status: u.status,
    }
  })

  return {
    Employees,
    Departments,
    Positions,
    Attendance,
    'Leave Management': leaves,
    Payroll,
    Recruitment,
    Performance,
    Training,
    'User Management': userManagement,
  }
}

export async function processLeaveDecision(
  requestId: string,
  decision: 'Approved' | 'Rejected',
  remarks?: string,
) {
  const sb = requireSupabase()
  const { data, error } = await sb.rpc('process_leave_decision', {
    p_request_id: requestId,
    p_decision: decision,
    p_remarks: remarks || null,
  })
  if (error) throw error
  return data
}

export async function createLeaveRequest(payload: {
  employeeId: string
  leaveTypeName: string
  startDate: string
  endDate: string
  totalDays: number
  reason: string
}) {
  const sb = requireSupabase()
  const { data: lt, error: ltError } = await sb
    .from('leave_types')
    .select('id')
    .eq('name', payload.leaveTypeName)
    .single()
  if (ltError || !lt) throw ltError || new Error('Leave type not found')

  const { data, error } = await sb
    .from('leave_requests')
    .insert({
      employee_id: payload.employeeId,
      leave_type_id: lt.id,
      start_date: payload.startDate,
      end_date: payload.endDate,
      total_days: payload.totalDays,
      reason: payload.reason,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function saveDepartmentRecord(row: Row, isNew: boolean) {
  const sb = requireSupabase()
  const payload = {
    code: row.code || `DEP-${row.name.slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-4)}`,
    name: row.name,
    description: row.description,
    status: row.status || 'Active',
  }
  const { error } = isNew
    ? await sb.from('departments').insert(payload)
    : await sb.from('departments').update(payload).eq('id', row.id)
  if (error) throw error
}

export async function deleteDepartmentRecord(departmentId: string, reason?: string) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_delete_department', {
    p_department_id: departmentId,
    p_reason: reason || 'Deleted by Super Admin',
  })
  if (error) throw error
}

export async function savePositionRecord(row: Row, departments: Row[], isNew: boolean) {
  const sb = requireSupabase()
  const dept = departments.find((d) => d.name === row.department)
  const payload = {
    code: row.code || `POS-${row.name.slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-4)}`,
    title: row.name,
    department_id: dept?.id || null,
    description: row.description,
    status: row.status || 'Active',
  }
  const { error } = isNew
    ? await sb.from('positions').insert(payload)
    : await sb.from('positions').update(payload).eq('id', row.id)
  if (error) throw error
}

export async function saveEmployeeRecord(
  row: Row,
  departments: Row[],
  positions: Row[],
  isNew: boolean,
) {
  const sb = requireSupabase()
  const dept = departments.find((d) => d.name === row.department)
  const pos = positions.find((p) => p.name === row.position)
  const parts = row.name.trim().split(/\s+/)
  const first_name = parts[0] || row.name
  const last_name = parts.length > 1 ? parts[parts.length - 1] : '-'
  const middle_name = parts.length > 2 ? parts.slice(1, -1).join(' ') : null

  const payload = {
    first_name,
    middle_name,
    last_name,
    work_email: row.email,
    phone: row.phone,
    department_id: dept?.id,
    position_id: pos?.id,
    employment_status: row.status || 'Active',
    hire_date: row.hired,
    notes: row.notes || null,
  }
  const { error } = isNew
    ? await sb.from('employees').insert(payload)
    : await sb.from('employees').update(payload).eq('id', row.id)
  if (error) throw error
}

export async function updateAccountStatus(profileId: string, status: 'Active' | 'Inactive' | 'Suspended') {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_set_account_status', {
    p_target_user_id: profileId,
    p_status: status,
  })
  if (error) throw error
}

export async function assignUserRole(targetUserId: string, roleSlug: string) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_assign_user_role', {
    p_target_user_id: targetUserId,
    p_role_slug: roleSlug,
  })
  if (error) throw error
}

export async function provisionEmployeeAccount(payload: {
  email: string
  fullName: string
  roleSlug: string
  employeeId?: string
}) {
  const sb = requireSupabase()
  const { data, error } = await sb.functions.invoke('provision-user', {
    body: {
      ...payload,
      redirectTo: `${window.location.origin}/reset-password`,
    },
  })
  if (error) throw error
  if (data?.error) throw new Error(data.error)
  return data
}

export async function fetchRolesAndPermissions() {
  const sb = requireSupabase()
  const [{ data: roles, error: rErr }, { data: perms, error: pErr }] = await Promise.all([
    sb.from('roles').select('id, name, slug, description, is_privileged').order('name'),
    sb.from('role_permissions').select('role_id, permissions(code, module, description)'),
  ])
  if (rErr) throw rErr
  if (pErr) throw pErr
  return { roles: roles || [], rolePermissions: perms || [] }
}

export async function fetchAnnouncements() {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('announcements')
    .select('id, title, body, event_date, category')
    .eq('is_published', true)
    .order('event_date', { ascending: true })
    .limit(5)
  if (error) throw error
  return data || []
}

export async function fetchNotifications(userId: string) {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('notifications')
    .select('id, title, message, module, is_read, created_at')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data || []
}

export async function markNotificationsRead(userId: string) {
  const sb = requireSupabase()
  const { error } = await sb
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .eq('is_read', false)
  if (error) throw error
}

export async function saveUserPreferences(userId: string, prefs: Preferences) {
  const sb = requireSupabase()
  const { error } = await sb.from('notification_preferences').upsert({
    user_id: userId,
    in_app_enabled: prefs.email,
    weekly_digest_enabled: prefs.weekly,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function getSignedStorageUrl(bucket: string, path: string) {
  const sb = requireSupabase()
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 300)
  if (error) throw error
  return data.signedUrl
}

export async function uploadPrivateDocument(
  bucket: 'employee-profiles' | 'employee-documents' | 'applicant-documents',
  ownerId: string,
  file: File,
) {
  const sb = requireSupabase()
  const ext = file.name.split('.').pop() || 'bin'
  const path = `${ownerId}/${crypto.randomUUID()}.${ext}`
  const { error } = await sb.storage.from(bucket).upload(path, file, { upsert: false })
  if (error) throw error
  return path
}

export type { Role }
