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
        'id, profile_id, employee_number, full_name, first_name, middle_name, last_name, work_email, phone, hire_date, employment_status, photo_path, notes, company_id, department_id, position_id, departments!employees_department_id_fkey(name), positions(title), companies(name)',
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
      .select('id, full_name, email, phone, status, created_at, last_login_at, user_roles!user_roles_user_id_fkey(is_active, roles(name, slug))')
      .order('full_name'),
  ])

  const unwrapName = (rel: unknown, key: string): string => {
    if (!rel) return ''
    if (Array.isArray(rel)) return String((rel[0] as Record<string, unknown>)?.[key] || '')
    return String((rel as Record<string, unknown>)[key] || '')
  }

  const Employees: Row[] = (empRes.data || []).map((e) => ({
    id: e.id,
    profile_id: e.profile_id || '',
    employee_number: e.employee_number || '',
    name: e.full_name || `${e.first_name} ${e.last_name}`,
    department: unwrapName(e.departments, 'name'),
    department_id: e.department_id || '',
    company_id: e.company_id || '',
    company: unwrapName(e.companies, 'name'),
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

  if (userRes.error) {
    throw new Error(`Failed to load user accounts: ${userRes.error.message}`)
  }

  const userManagement: Row[] = (userRes.data || []).map((u) => {
    const roleList = Array.isArray(u.user_roles) ? u.user_roles : []
    const activeRoleEntry =
      roleList.find((ur) => (ur as { is_active?: boolean }).is_active !== false) || roleList[0]
    const roleObj = activeRoleEntry?.roles as { name?: string; slug?: string } | undefined
    const linkedEmp = Employees.find((e) => e.profile_id === u.id)
    return {
      id: u.id,
      name: u.full_name,
      email: u.email,
      phone: u.phone || '',
      role: roleObj?.name || 'Employee',
      role_slug: roleObj?.slug || 'employee',
      employee_id: linkedEmp?.id || '',
      linked_employee: linkedEmp ? `${linkedEmp.name} (${linkedEmp.employee_number})` : '—',
      company: linkedEmp?.company || 'All OneLGC',
      created_at: u.created_at || '',
      last_login_at: u.last_login_at || '',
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

export async function deleteModuleRecord(tableName: string, recordId: string, reason?: string) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_delete_record', {
    p_table_name: tableName,
    p_record_id: recordId,
    p_reason: reason || 'Deleted by Super Admin',
  })
  if (error) throw error
}

export async function saveAttendanceRecord(row: Row, isNew: boolean) {
  const sb = requireSupabase()
  const dateStr = row.date || new Date().toISOString().slice(0, 10)
  const toIso = (t?: string) => (t && /^\d{2}:\d{2}/.test(t) ? `${dateStr}T${t.slice(0, 5)}:00` : null)
  const timeIn = toIso(row.clockIn)
  const timeOut = toIso(row.clockOut)
  let totalMinutes = 0
  if (timeIn && timeOut) {
    totalMinutes = Math.max(0, Math.round((Date.parse(timeOut) - Date.parse(timeIn)) / 60000))
  }

  const payload = {
    employee_id: row.employee,
    attendance_date: dateStr,
    time_in: timeIn,
    time_out: timeOut,
    total_working_minutes: totalMinutes,
    status: row.status || 'Present',
    remarks: row.remarks || null,
  }
  const { error } = isNew
    ? await sb.from('attendance_records').insert(payload)
    : await sb.from('attendance_records').update(payload).eq('id', row.id)
  if (error) throw error
}

export async function saveLeaveRequestRecord(row: Row, totalDays: number, isNew: boolean) {
  const sb = requireSupabase()
  const { data: lt, error: ltError } = await sb
    .from('leave_types')
    .select('id')
    .eq('name', row.type)
    .single()
  if (ltError || !lt) throw ltError || new Error('Leave type not found')

  const payload = {
    employee_id: row.employee,
    leave_type_id: lt.id,
    start_date: row.start,
    end_date: row.end,
    total_days: totalDays,
    reason: row.reason,
  }
  const { error } = isNew
    ? await sb.from('leave_requests').insert(payload)
    : await sb.from('leave_requests').update(payload).eq('id', row.id)
  if (error) throw error
}

export async function savePayrollRecord(row: Row, isNew: boolean) {
  const sb = requireSupabase()
  const periodCode = row.period || new Date().toISOString().slice(0, 7)
  const basic = Number(row.salary || 0)
  const allowances = Number(row.allowances || 0)
  const overtime = Number(row.overtime || 0)
  const deductions = Number(row.deductions || 0)
  const gross = basic + allowances + overtime
  const netPay = gross - deductions
  const mappedStatus = row.status === 'Processed' ? 'Finalized' : 'Draft'

  if (!isNew) {
    const { error } = await sb
      .from('payroll_run_employees')
      .update({
        basic_salary: basic,
        allowances_total: allowances,
        overtime_pay: overtime,
        gross_pay: gross,
        other_deductions: deductions,
        total_deductions: deductions,
        net_pay: netPay,
        status: mappedStatus,
      })
      .eq('id', row.id)
    if (error) throw error
    return
  }

  // Find or create payroll period
  let { data: periodRow } = await sb
    .from('payroll_periods')
    .select('id')
    .eq('code', periodCode)
    .maybeSingle()

  if (!periodRow) {
    const startDate = `${periodCode}-01`
    const [y, m] = periodCode.split('-').map(Number)
    const lastDay = new Date(y, m, 0).getDate()
    const endDate = `${periodCode}-${String(lastDay).padStart(2, '0')}`
    const { data: createdPeriod, error: pErr } = await sb
      .from('payroll_periods')
      .insert({ code: periodCode, name: `Payroll ${periodCode}`, start_date: startDate, end_date: endDate, pay_date: endDate })
      .select('id')
      .single()
    if (pErr || !createdPeriod) throw pErr || new Error('Unable to create payroll period')
    periodRow = createdPeriod
  }

  // Find or create payroll run
  let { data: runRow } = await sb
    .from('payroll_runs')
    .select('id')
    .eq('payroll_period_id', periodRow.id)
    .order('run_number', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!runRow) {
    const { data: createdRun, error: rErr } = await sb
      .from('payroll_runs')
      .insert({ payroll_period_id: periodRow.id, run_number: 1, status: 'Draft' })
      .select('id')
      .single()
    if (rErr || !createdRun) throw rErr || new Error('Unable to create payroll run')
    runRow = createdRun
  }

  const { error } = await sb.from('payroll_run_employees').insert({
    payroll_run_id: runRow.id,
    payroll_period_id: periodRow.id,
    employee_id: row.employee,
    basic_salary: basic,
    allowances_total: allowances,
    overtime_pay: overtime,
    gross_pay: gross,
    other_deductions: deductions,
    total_deductions: deductions,
    net_pay: netPay,
    status: mappedStatus,
  })
  if (error) throw error
}

export async function saveRecruitmentRecord(row: Row, positions: Row[], isNew: boolean) {
  const sb = requireSupabase()
  if (!isNew) {
    const { error } = await sb
      .from('job_applications')
      .update({ status: row.status || 'Applied' })
      .eq('id', row.id)
    if (error) throw error
    return
  }

  const parts = row.name.trim().split(/\s+/)
  const first_name = parts[0] || row.name
  const last_name = parts.length > 1 ? parts.slice(1).join(' ') : '-'

  const { data: applicant, error: appErr } = await sb
    .from('applicants')
    .upsert({ first_name, last_name, email: row.email }, { onConflict: 'email' })
    .select('id')
    .single()
  if (appErr || !applicant) throw appErr || new Error('Unable to save applicant')

  let { data: posting } = await sb
    .from('job_postings')
    .select('id')
    .eq('title', row.vacancy)
    .limit(1)
    .maybeSingle()

  if (!posting) {
    const pos = positions.find((p) => p.name === row.vacancy)
    if (!pos?.department_id) {
      throw new Error('Create a department and position for this vacancy first.')
    }
    const { data: newPosting, error: postErr } = await sb
      .from('job_postings')
      .insert({
        code: `JOB-${Date.now().toString().slice(-6)}`,
        title: row.vacancy,
        department_id: pos.department_id,
        position_id: pos.id,
        status: 'Open',
      })
      .select('id')
      .single()
    if (postErr || !newPosting) throw postErr || new Error('Unable to create job posting')
    posting = newPosting
  }

  const { data: jobApp, error: jaErr } = await sb
    .from('job_applications')
    .insert({
      job_posting_id: posting.id,
      applicant_id: applicant.id,
      status: row.status || 'Applied',
    })
    .select('id')
    .single()
  if (jaErr) throw jaErr

  if (row.interview && jobApp) {
    await sb.from('interviews').insert({
      job_application_id: jobApp.id,
      scheduled_at: `${row.interview}T09:00:00Z`,
    })
  }
}

export async function savePerformanceRecord(row: Row, isNew: boolean) {
  const sb = requireSupabase()
  const payload = {
    employee_id: row.employee,
    period_label: row.period,
    overall_rating: Number(row.rating || 3),
    remarks: row.remarks || null,
    status: row.status || 'Draft',
  }
  const { error } = isNew
    ? await sb.from('performance_reviews').insert(payload)
    : await sb.from('performance_reviews').update(payload).eq('id', row.id)
  if (error) throw error
}

export async function updateUserProfile(targetUserId: string, fullName: string, phone?: string) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_update_user_profile', {
    p_target_user_id: targetUserId,
    p_full_name: fullName,
    p_phone: phone || null,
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

async function invokeProvisionUser(body: Record<string, unknown>) {
  const sb = requireSupabase()
  const {
    data: { session },
    error: sessionErr,
  } = await sb.auth.getSession()

  if (sessionErr || !session?.access_token) {
    throw new Error('Your session has expired. Please sign out and sign in again.')
  }

  const { data, error } = await sb.functions.invoke('provision-user', {
    body,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  })

  if (error) {
    // Extract structured server error from FunctionsHttpError
    const errObj = error as { name?: string; message?: string; context?: Response }
    if (errObj.name === 'FunctionsHttpError' && errObj.context) {
      let serverMsg = ''
      try {
        const parsed = (await errObj.context.json()) as { error?: string; message?: string }
        serverMsg = parsed?.error || parsed?.message || ''
      } catch {
        serverMsg = ''
      }
      const status = errObj.context.status
      console.error('Edge Function HTTP error:', { status, message: serverMsg || errObj.message })
      if (status === 404) {
        throw new Error(
          'The "provision-user" Edge Function is not deployed on this Supabase project. Deploy it with: npx supabase functions deploy provision-user',
        )
      }
      if (status === 401) {
        throw new Error(serverMsg || 'Invalid or expired session. Please sign in again.')
      }
      if (status === 403) {
        throw new Error(serverMsg || 'You are not authorized to perform this account operation.')
      }
      throw new Error(serverMsg || `Account service returned HTTP ${status}.`)
    }

    if (errObj.name === 'FunctionsFetchError') {
      console.error('Edge Function fetch/network error:', errObj.message)
      throw new Error(
        'Unable to reach the "provision-user" Edge Function. Confirm it is deployed to your Supabase project (npx supabase functions deploy provision-user) and check your network connection.',
      )
    }

    if (errObj.name === 'FunctionsRelayError') {
      console.error('Edge Function relay error:', errObj.message)
      throw new Error(
        'Supabase Edge Function relay error. Check the "provision-user" function logs in your Supabase Dashboard.',
      )
    }

    console.error('Edge Function error:', errObj.message)
    throw new Error(errObj.message || 'Unexpected error invoking account service.')
  }

  if (data?.error) {
    throw new Error(String(data.error))
  }

  return data
}

export async function updateAccountStatus(profileId: string, status: 'Active' | 'Inactive' | 'Suspended') {
  const sb = requireSupabase()
  try {
    await invokeProvisionUser({ action: 'set_status', userId: profileId, status })
  } catch {
    // Fallback to PostgreSQL RPC if Edge Function is not deployed yet
    const { error: rpcErr } = await sb.rpc('admin_set_account_status', {
      p_target_user_id: profileId,
      p_status: status,
    })
    if (rpcErr) throw rpcErr
  }
}

export async function assignUserRole(targetUserId: string, roleSlug: string) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_assign_user_role', {
    p_target_user_id: targetUserId,
    p_role_slug: roleSlug,
  })
  if (error) throw error
}

export async function createEmployeeAccount(payload: {
  email: string
  fullName: string
  roleSlug: string
  password: string
  confirmPassword: string
  status: 'Active' | 'Inactive'
  employeeId?: string
  phone?: string
}) {
  return invokeProvisionUser({ action: 'create', ...payload })
}

export async function editEmployeeAccount(payload: {
  userId: string
  fullName: string
  email: string
  roleSlug: string
  status: 'Active' | 'Inactive'
  employeeId?: string
  phone?: string
  password?: string
}) {
  return invokeProvisionUser({ action: 'update', ...payload })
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
