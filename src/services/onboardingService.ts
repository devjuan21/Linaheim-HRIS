import { requireSupabase } from '../lib/supabase'

export type OnboardingStatus =
  | 'Draft'
  | 'Not Started'
  | 'In Progress'
  | 'Awaiting Approval'
  | 'Completed'
  | 'Archived'

export type OnboardingTaskStatus = 'Pending' | 'In Progress' | 'Completed' | 'Rejected'
export type OnboardingDocStatus = 'Requested' | 'Submitted' | 'Verified' | 'Rejected'

export type OnboardingSummaryRow = {
  id: string
  employee_id: string | null
  hire_name: string
  hire_email: string
  company_id: string | null
  company_name: string
  department_id: string | null
  department_name: string
  position_id: string | null
  position_title: string
  employment_type_id: string | null
  employment_type_name: string
  hire_date: string
  first_working_day: string
  coordinator_id: string | null
  coordinator_name: string
  manager_id: string | null
  manager_name: string
  template_id: string | null
  status: OnboardingStatus
  notes: string | null
  required_tasks_total: number
  required_tasks_completed: number
  overdue_tasks_count: number
  progress_percent: number
  created_at: string
}

export type OnboardingStageRow = {
  id: string
  onboarding_id: string
  name: string
  description: string | null
  stage_order: number
}

export type OnboardingTaskRow = {
  id: string
  onboarding_id: string
  stage_id: string
  title: string
  description: string | null
  responsible_role: string
  assigned_to: string | null
  assigned_name: string
  due_date: string | null
  status: OnboardingTaskStatus
  is_required: boolean
  requires_document: boolean
  document_path: string | null
  reviewer_comments: string | null
  completed_at: string | null
  approved_at: string | null
  task_order: number
}

export type OnboardingDocumentRow = {
  id: string
  onboarding_id: string
  task_id: string | null
  document_name: string
  category: string
  is_required: boolean
  storage_bucket: string
  storage_path: string | null
  mime_type: string | null
  file_size_bytes: number | null
  submission_status: OnboardingDocStatus
  reviewer_comments: string | null
  submitted_at: string | null
  verified_at: string | null
}

export type OnboardingApprovalRow = {
  id: string
  decision: string
  previous_status: string | null
  new_status: string
  remarks: string | null
  decided_at: string
  approver_name: string
}

export type OnboardingActivityRow = {
  id: string
  action: string
  details: string | null
  created_at: string
  actor_name: string
}

export type OnboardingTemplateRow = {
  id: string
  name: string
  description: string | null
  company_id: string | null
  company_name: string
  department_id: string | null
  position_id: string | null
  employment_type_id: string | null
  is_active: boolean
  stages: {
    id: string
    name: string
    description: string | null
    stage_order: number
    tasks: {
      id: string
      title: string
      description: string | null
      responsible_role: string
      default_due_offset_days: number
      is_required: boolean
      requires_document: boolean
      document_category: string | null
      task_order: number
    }[]
  }[]
}

export type EmploymentTypeOption = {
  id: string
  code: string
  name: string
}

function unwrap(rel: unknown, key: string): string {
  if (!rel) return ''
  if (Array.isArray(rel)) return String((rel[0] as Record<string, unknown>)?.[key] || '')
  return String((rel as Record<string, unknown>)[key] || '')
}

export async function fetchEmploymentTypes(): Promise<EmploymentTypeOption[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('employment_types')
    .select('id, code, name')
    .eq('status', 'Active')
    .order('name')
  if (error) throw error
  return data || []
}

export async function fetchOnboardingRecords(): Promise<OnboardingSummaryRow[]> {
  const sb = requireSupabase()
  const todayIso = new Date().toISOString().slice(0, 10)

  const [{ data: records, error: recErr }, { data: tasks, error: taskErr }] = await Promise.all([
    sb
      .from('onboarding_records')
      .select(
        `id, employee_id, hire_name, hire_email, company_id, department_id, position_id,
         employment_type_id, hire_date, first_working_day, coordinator_id, manager_id,
         template_id, status, notes, created_at,
         companies(name),
         departments(name),
         positions(title),
         employment_types(name),
         coordinator:profiles!onboarding_records_coordinator_id_fkey(full_name),
         manager:employees!onboarding_records_manager_id_fkey(full_name)`,
      )
      .order('created_at', { ascending: false }),
    sb.from('onboarding_tasks').select('onboarding_id, is_required, status, due_date'),
  ])

  if (recErr) throw recErr
  if (taskErr) throw taskErr

  const taskMap = new Map<string, { reqTotal: number; reqDone: number; overdue: number }>()
  for (const t of tasks || []) {
    const entry = taskMap.get(t.onboarding_id) || { reqTotal: 0, reqDone: 0, overdue: 0 }
    if (t.is_required) {
      entry.reqTotal += 1
      if (t.status === 'Completed') entry.reqDone += 1
    }
    if (t.status !== 'Completed' && t.due_date && t.due_date < todayIso) {
      entry.overdue += 1
    }
    taskMap.set(t.onboarding_id, entry)
  }

  return (records || []).map((r) => {
    const stats = taskMap.get(r.id) || { reqTotal: 0, reqDone: 0, overdue: 0 }
    const progress = stats.reqTotal > 0 ? Math.round((stats.reqDone / stats.reqTotal) * 100) : 0
    return {
      id: r.id,
      employee_id: r.employee_id,
      hire_name: r.hire_name,
      hire_email: r.hire_email,
      company_id: r.company_id,
      company_name: unwrap(r.companies, 'name') || 'Unassigned',
      department_id: r.department_id,
      department_name: unwrap(r.departments, 'name') || 'Unassigned',
      position_id: r.position_id,
      position_title: unwrap(r.positions, 'title') || 'Unassigned',
      employment_type_id: r.employment_type_id,
      employment_type_name: unwrap(r.employment_types, 'name') || '—',
      hire_date: r.hire_date,
      first_working_day: r.first_working_day,
      coordinator_id: r.coordinator_id,
      coordinator_name: unwrap(r.coordinator, 'full_name') || 'Unassigned',
      manager_id: r.manager_id,
      manager_name: unwrap(r.manager, 'full_name') || 'Unassigned',
      template_id: r.template_id,
      status: r.status as OnboardingStatus,
      notes: r.notes,
      required_tasks_total: stats.reqTotal,
      required_tasks_completed: stats.reqDone,
      overdue_tasks_count: stats.overdue,
      progress_percent: progress,
      created_at: r.created_at,
    }
  })
}

export async function fetchOnboardingDetail(id: string) {
  const sb = requireSupabase()
  const [recRes, stagesRes, tasksRes, docsRes, approvalsRes, activityRes] = await Promise.all([
    sb
      .from('onboarding_records')
      .select(
        `id, employee_id, hire_name, hire_email, company_id, department_id, position_id,
         employment_type_id, hire_date, first_working_day, coordinator_id, manager_id,
         template_id, status, notes, approved_at, completed_at, created_at,
         companies(name),
         departments(name),
         positions(title),
         employment_types(name),
         coordinator:profiles!onboarding_records_coordinator_id_fkey(full_name),
         manager:employees!onboarding_records_manager_id_fkey(full_name)`,
      )
      .eq('id', id)
      .single(),
    sb
      .from('onboarding_stages')
      .select('id, onboarding_id, name, description, stage_order')
      .eq('onboarding_id', id)
      .order('stage_order', { ascending: true }),
    sb
      .from('onboarding_tasks')
      .select(
        `id, onboarding_id, stage_id, title, description, responsible_role, assigned_to,
         due_date, status, is_required, requires_document, document_path, reviewer_comments,
         completed_at, approved_at, task_order,
         assignee:profiles!onboarding_tasks_assigned_to_fkey(full_name)`,
      )
      .eq('onboarding_id', id)
      .order('task_order', { ascending: true }),
    sb
      .from('onboarding_documents')
      .select(
        `id, onboarding_id, task_id, document_name, category, is_required, storage_bucket,
         storage_path, mime_type, file_size_bytes, submission_status, reviewer_comments,
         submitted_at, verified_at`,
      )
      .eq('onboarding_id', id)
      .order('created_at', { ascending: true }),
    sb
      .from('onboarding_approvals')
      .select(
        `id, decision, previous_status, new_status, remarks, decided_at,
         approver:profiles!onboarding_approvals_approver_id_fkey(full_name)`,
      )
      .eq('onboarding_id', id)
      .order('decided_at', { ascending: false }),
    sb
      .from('onboarding_activity_logs')
      .select(
        `id, action, details, created_at,
         actor:profiles!onboarding_activity_logs_actor_id_fkey(full_name)`,
      )
      .eq('onboarding_id', id)
      .order('created_at', { ascending: false }),
  ])

  if (recRes.error) throw recRes.error
  if (stagesRes.error) throw stagesRes.error
  if (tasksRes.error) throw tasksRes.error
  if (docsRes.error) throw docsRes.error

  const r = recRes.data
  const tasks: OnboardingTaskRow[] = (tasksRes.data || []).map((t) => ({
    id: t.id,
    onboarding_id: t.onboarding_id,
    stage_id: t.stage_id,
    title: t.title,
    description: t.description,
    responsible_role: t.responsible_role,
    assigned_to: t.assigned_to,
    assigned_name: unwrap(t.assignee, 'full_name') || 'Unassigned',
    due_date: t.due_date,
    status: t.status as OnboardingTaskStatus,
    is_required: t.is_required,
    requires_document: t.requires_document,
    document_path: t.document_path,
    reviewer_comments: t.reviewer_comments,
    completed_at: t.completed_at,
    approved_at: t.approved_at,
    task_order: t.task_order,
  }))

  const reqTotal = tasks.filter((t) => t.is_required).length
  const reqDone = tasks.filter((t) => t.is_required && t.status === 'Completed').length
  const todayIso = new Date().toISOString().slice(0, 10)
  const overdue = tasks.filter((t) => t.status !== 'Completed' && t.due_date && t.due_date < todayIso).length

  const record: OnboardingSummaryRow = {
    id: r.id,
    employee_id: r.employee_id,
    hire_name: r.hire_name,
    hire_email: r.hire_email,
    company_id: r.company_id,
    company_name: unwrap(r.companies, 'name') || 'Unassigned',
    department_id: r.department_id,
    department_name: unwrap(r.departments, 'name') || 'Unassigned',
    position_id: r.position_id,
    position_title: unwrap(r.positions, 'title') || 'Unassigned',
    employment_type_id: r.employment_type_id,
    employment_type_name: unwrap(r.employment_types, 'name') || '—',
    hire_date: r.hire_date,
    first_working_day: r.first_working_day,
    coordinator_id: r.coordinator_id,
    coordinator_name: unwrap(r.coordinator, 'full_name') || 'Unassigned',
    manager_id: r.manager_id,
    manager_name: unwrap(r.manager, 'full_name') || 'Unassigned',
    template_id: r.template_id,
    status: r.status as OnboardingStatus,
    notes: r.notes,
    required_tasks_total: reqTotal,
    required_tasks_completed: reqDone,
    overdue_tasks_count: overdue,
    progress_percent: reqTotal > 0 ? Math.round((reqDone / reqTotal) * 100) : 0,
    created_at: r.created_at,
  }

  const approvals: OnboardingApprovalRow[] = (approvalsRes.data || []).map((a) => ({
    id: a.id,
    decision: a.decision,
    previous_status: a.previous_status,
    new_status: a.new_status,
    remarks: a.remarks,
    decided_at: a.decided_at,
    approver_name: unwrap(a.approver, 'full_name') || 'System',
  }))

  const activities: OnboardingActivityRow[] = (activityRes.data || []).map((a) => ({
    id: a.id,
    action: a.action,
    details: a.details,
    created_at: a.created_at,
    actor_name: unwrap(a.actor, 'full_name') || 'System',
  }))

  return {
    record,
    stages: (stagesRes.data || []) as OnboardingStageRow[],
    tasks,
    documents: (docsRes.data || []) as OnboardingDocumentRow[],
    approvals,
    activities,
  }
}

export async function createOnboardingRecord(payload: {
  employee_id?: string | null
  hire_name: string
  hire_email: string
  company_id?: string | null
  department_id?: string | null
  position_id?: string | null
  employment_type_id?: string | null
  hire_date: string
  first_working_day: string
  coordinator_id?: string | null
  manager_id?: string | null
  template_id?: string | null
  status: 'Draft' | 'Not Started'
  notes?: string | null
}) {
  const sb = requireSupabase()
  const { data: userRes } = await sb.auth.getUser()

  const { data, error } = await sb
    .from('onboarding_records')
    .insert({
      employee_id: payload.employee_id || null,
      hire_name: payload.hire_name.trim(),
      hire_email: payload.hire_email.trim().toLowerCase(),
      company_id: payload.company_id || null,
      department_id: payload.department_id || null,
      position_id: payload.position_id || null,
      employment_type_id: payload.employment_type_id || null,
      hire_date: payload.hire_date,
      first_working_day: payload.first_working_day,
      coordinator_id: payload.coordinator_id || null,
      manager_id: payload.manager_id || null,
      template_id: payload.template_id || null,
      status: payload.status,
      notes: payload.notes?.trim() || null,
      created_by: userRes.user?.id || null,
    })
    .select('id')
    .single()

  if (error || !data) throw error || new Error('Failed to create onboarding record.')

  const { error: initErr } = await sb.rpc('initialize_onboarding_from_template', {
    p_onboarding_id: data.id,
    p_template_id: payload.template_id || null,
  })
  if (initErr) throw initErr

  return data.id as string
}

export async function updateOnboardingRecord(
  id: string,
  payload: Partial<{
    hire_name: string
    hire_email: string
    company_id: string | null
    department_id: string | null
    position_id: string | null
    employment_type_id: string | null
    hire_date: string
    first_working_day: string
    coordinator_id: string | null
    manager_id: string | null
    notes: string | null
  }>,
) {
  const sb = requireSupabase()
  const { error } = await sb
    .from('onboarding_records')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteDraftOnboardingRecord(id: string) {
  const sb = requireSupabase()
  const { error } = await sb.from('onboarding_records').delete().eq('id', id).eq('status', 'Draft')
  if (error) throw error
}

export async function transitionOnboardingStatus(
  onboardingId: string,
  nextStatus: OnboardingStatus,
  remarks?: string,
) {
  const sb = requireSupabase()
  const { data, error } = await sb.rpc('transition_onboarding_status', {
    p_onboarding_id: onboardingId,
    p_next_status: nextStatus,
    p_remarks: remarks || null,
  })
  if (error) throw error
  return data
}

export async function convertPreboardingToEmployee(onboardingId: string): Promise<string> {
  const sb = requireSupabase()
  const { data, error } = await sb.rpc('convert_preboarding_to_employee', {
    p_onboarding_id: onboardingId,
  })
  if (error) throw error
  return String(data)
}

export async function saveOnboardingTask(payload: {
  id?: string
  onboarding_id: string
  stage_id: string
  title: string
  description?: string | null
  responsible_role: string
  assigned_to?: string | null
  due_date?: string | null
  is_required: boolean
  requires_document: boolean
  task_order: number
}) {
  const sb = requireSupabase()
  if (payload.id) {
    const { error } = await sb
      .from('onboarding_tasks')
      .update({
        title: payload.title.trim(),
        description: payload.description?.trim() || null,
        responsible_role: payload.responsible_role,
        assigned_to: payload.assigned_to || null,
        due_date: payload.due_date || null,
        is_required: payload.is_required,
        requires_document: payload.requires_document,
        updated_at: new Date().toISOString(),
      })
      .eq('id', payload.id)
    if (error) throw error
  } else {
    const { error } = await sb.from('onboarding_tasks').insert({
      onboarding_id: payload.onboarding_id,
      stage_id: payload.stage_id,
      title: payload.title.trim(),
      description: payload.description?.trim() || null,
      responsible_role: payload.responsible_role,
      assigned_to: payload.assigned_to || null,
      due_date: payload.due_date || null,
      is_required: payload.is_required,
      requires_document: payload.requires_document,
      task_order: payload.task_order,
    })
    if (error) throw error
  }
}

export async function updateOnboardingTaskStatus(
  taskId: string,
  onboardingId: string,
  status: OnboardingTaskStatus,
  reviewerComments?: string,
) {
  const sb = requireSupabase()
  const { data: userRes } = await sb.auth.getUser()
  const now = new Date().toISOString()

  const { error } = await sb
    .from('onboarding_tasks')
    .update({
      status,
      reviewer_comments: reviewerComments !== undefined ? reviewerComments.trim() || null : undefined,
      completed_at: status === 'Completed' ? now : null,
      completed_by: status === 'Completed' ? userRes.user?.id || null : null,
      updated_at: now,
    })
    .eq('id', taskId)
  if (error) throw error

  await sb.from('onboarding_activity_logs').insert({
    onboarding_id: onboardingId,
    actor_id: userRes.user?.id || null,
    action: `Task marked ${status}`,
    details: reviewerComments?.trim() || null,
  })
}

export async function deleteOnboardingTask(taskId: string) {
  const sb = requireSupabase()
  const { error } = await sb.from('onboarding_tasks').delete().eq('id', taskId)
  if (error) throw error
}

export async function reorderOnboardingTasks(orderedTaskIds: string[]) {
  const sb = requireSupabase()
  await Promise.all(
    orderedTaskIds.map((id, idx) =>
      sb.from('onboarding_tasks').update({ task_order: idx + 1 }).eq('id', id),
    ),
  )
}

export async function requestOnboardingDocument(payload: {
  onboarding_id: string
  document_name: string
  category: string
  is_required: boolean
}) {
  const sb = requireSupabase()
  const { error } = await sb.from('onboarding_documents').insert({
    onboarding_id: payload.onboarding_id,
    document_name: payload.document_name.trim(),
    category: payload.category.trim() || 'Employment Requirement',
    is_required: payload.is_required,
    submission_status: 'Requested',
  })
  if (error) throw error
}

export async function uploadOnboardingDocumentFile(
  docId: string,
  onboardingId: string,
  file: File,
) {
  const sb = requireSupabase()
  const { data: userRes } = await sb.auth.getUser()
  const ext = file.name.split('.').pop() || 'bin'
  const path = `${onboardingId}/${docId}-${Date.now()}.${ext}`

  const { error: uploadErr } = await sb.storage
    .from('onboarding-documents')
    .upload(path, file, { upsert: true })
  if (uploadErr) throw uploadErr

  const now = new Date().toISOString()
  const { error: updateErr } = await sb
    .from('onboarding_documents')
    .update({
      storage_bucket: 'onboarding-documents',
      storage_path: path,
      mime_type: file.type || null,
      file_size_bytes: file.size,
      submission_status: 'Submitted',
      submitted_by: userRes.user?.id || null,
      submitted_at: now,
      updated_at: now,
    })
    .eq('id', docId)
  if (updateErr) throw updateErr

  await sb.from('onboarding_activity_logs').insert({
    onboarding_id: onboardingId,
    actor_id: userRes.user?.id || null,
    action: 'Document Submitted',
    details: file.name,
  })
}

export async function reviewOnboardingDocument(
  docId: string,
  onboardingId: string,
  decision: 'Verified' | 'Rejected',
  comments?: string,
) {
  const sb = requireSupabase()
  const { data: userRes } = await sb.auth.getUser()
  const now = new Date().toISOString()

  const { error } = await sb
    .from('onboarding_documents')
    .update({
      submission_status: decision,
      reviewer_comments: comments?.trim() || null,
      verified_by: userRes.user?.id || null,
      verified_at: decision === 'Verified' ? now : null,
      updated_at: now,
    })
    .eq('id', docId)
  if (error) throw error

  await sb.from('onboarding_activity_logs').insert({
    onboarding_id: onboardingId,
    actor_id: userRes.user?.id || null,
    action: `Document ${decision}`,
    details: comments?.trim() || null,
  })
}

export async function getOnboardingDocumentSignedUrl(storagePath: string) {
  const sb = requireSupabase()
  const { data, error } = await sb.storage
    .from('onboarding-documents')
    .createSignedUrl(storagePath, 300)
  if (error) throw error
  return data.signedUrl
}

export async function fetchOnboardingTemplates(): Promise<OnboardingTemplateRow[]> {
  const sb = requireSupabase()
  const [{ data: tpls, error: tErr }, { data: stages, error: sErr }, { data: tasks, error: kErr }] =
    await Promise.all([
      sb
        .from('onboarding_templates')
        .select('id, name, description, company_id, department_id, position_id, employment_type_id, is_active, companies(name)')
        .order('name'),
      sb
        .from('onboarding_template_stages')
        .select('id, template_id, name, description, stage_order')
        .order('stage_order'),
      sb
        .from('onboarding_template_tasks')
        .select('id, template_stage_id, title, description, responsible_role, default_due_offset_days, is_required, requires_document, document_category, task_order')
        .order('task_order'),
    ])

  if (tErr) throw tErr
  if (sErr) throw sErr
  if (kErr) throw kErr

  return (tpls || []).map((tpl) => ({
    id: tpl.id,
    name: tpl.name,
    description: tpl.description,
    company_id: tpl.company_id,
    company_name: unwrap(tpl.companies, 'name') || 'All Companies',
    department_id: tpl.department_id,
    position_id: tpl.position_id,
    employment_type_id: tpl.employment_type_id,
    is_active: tpl.is_active,
    stages: (stages || [])
      .filter((s) => s.template_id === tpl.id)
      .map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        stage_order: s.stage_order,
        tasks: (tasks || []).filter((k) => k.template_stage_id === s.id),
      })),
  }))
}

export async function saveOnboardingTemplate(payload: {
  id?: string
  name: string
  description?: string | null
  company_id?: string | null
  department_id?: string | null
  position_id?: string | null
  employment_type_id?: string | null
  stages: {
    name: string
    description?: string
    tasks: {
      title: string
      responsible_role: string
      default_due_offset_days: number
      is_required: boolean
      requires_document: boolean
      document_category?: string
    }[]
  }[]
}) {
  const sb = requireSupabase()
  const { data: userRes } = await sb.auth.getUser()
  let templateId = payload.id

  if (templateId) {
    const { error } = await sb
      .from('onboarding_templates')
      .update({
        name: payload.name.trim(),
        description: payload.description?.trim() || null,
        company_id: payload.company_id || null,
        department_id: payload.department_id || null,
        position_id: payload.position_id || null,
        employment_type_id: payload.employment_type_id || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', templateId)
    if (error) throw error
    await sb.from('onboarding_template_stages').delete().eq('template_id', templateId)
  } else {
    const { data, error } = await sb
      .from('onboarding_templates')
      .insert({
        name: payload.name.trim(),
        description: payload.description?.trim() || null,
        company_id: payload.company_id || null,
        department_id: payload.department_id || null,
        position_id: payload.position_id || null,
        employment_type_id: payload.employment_type_id || null,
        created_by: userRes.user?.id || null,
      })
      .select('id')
      .single()
    if (error || !data) throw error || new Error('Failed to create template')
    templateId = data.id
  }

  for (let sIdx = 0; sIdx < payload.stages.length; sIdx++) {
    const st = payload.stages[sIdx]
    const { data: stageRow, error: sErr } = await sb
      .from('onboarding_template_stages')
      .insert({
        template_id: templateId,
        name: st.name.trim(),
        description: st.description?.trim() || null,
        stage_order: sIdx + 1,
      })
      .select('id')
      .single()
    if (sErr || !stageRow) throw sErr || new Error('Failed to save template stage')

    if (st.tasks.length > 0) {
      const { error: tErr } = await sb.from('onboarding_template_tasks').insert(
        st.tasks.map((t, tIdx) => ({
          template_stage_id: stageRow.id,
          title: t.title.trim(),
          responsible_role: t.responsible_role || 'HR Staff',
          default_due_offset_days: Number(t.default_due_offset_days || 0),
          is_required: t.is_required,
          requires_document: t.requires_document,
          document_category: t.document_category?.trim() || null,
          task_order: tIdx + 1,
        })),
      )
      if (tErr) throw tErr
    }
  }

  return templateId
}

export async function deleteOnboardingTemplate(id: string) {
  const sb = requireSupabase()
  const { error } = await sb.from('onboarding_templates').delete().eq('id', id)
  if (error) throw error
}
