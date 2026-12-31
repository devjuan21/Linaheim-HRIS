import { requireSupabase } from '../lib/supabase'
import type { Row } from '../types/hris'

export type CompanyRow = {
  id: string
  code: string
  name: string
  legal_name: string | null
  tax_id: string | null
  is_primary: boolean
  status: string
}

export type PermissionRow = {
  id: string
  code: string
  module: string
  description: string | null
}

export type SystemSettingRow = {
  id: string
  setting_key: string
  setting_value: unknown
  description: string | null
  is_public: boolean
}

export type HrPolicyRow = {
  id: string
  company_id: string | null
  module: string
  policy_key: string
  policy_name: string
  policy_value: unknown
  description: string | null
  is_active: boolean
}

export type WorkflowRow = {
  id: string
  module: string
  name: string
  is_active: boolean
}

export type AuditLogRow = {
  id: string
  actor_id: string | null
  action: string
  table_name: string
  module: string | null
  record_id: string | null
  reason: string | null
  old_data: unknown
  new_data: unknown
  created_at: string
}

export async function fetchCompanies(): Promise<CompanyRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('companies')
    .select('id, code, name, legal_name, tax_id, is_primary, status')
    .order('is_primary', { ascending: false })
    .order('name')
  if (error) throw error
  return data || []
}

export async function saveCompany(payload: Partial<CompanyRow> & { code: string; name: string }, id?: string) {
  const sb = requireSupabase()
  const { error } = id
    ? await sb.from('companies').update(payload).eq('id', id)
    : await sb.from('companies').insert(payload)
  if (error) throw error
}

export async function archiveOrRestoreRecord(
  tableName: 'companies' | 'departments' | 'positions' | 'employees' | 'training_programs',
  recordId: string,
  archive: boolean,
  reason?: string,
) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_archive_or_restore', {
    p_table_name: tableName,
    p_record_id: recordId,
    p_archive: archive,
    p_reason: reason || (archive ? 'Archived by Super Admin' : 'Restored by Super Admin'),
  })
  if (error) throw error
}

export async function transferEmployeeAffiliate(payload: {
  employeeId: string
  toCompanyId: string
  toDepartmentId?: string
  toPositionId?: string
  effectiveDate: string
  reason: string
}) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_transfer_employee', {
    p_employee_id: payload.employeeId,
    p_to_company_id: payload.toCompanyId,
    p_to_department_id: payload.toDepartmentId || null,
    p_to_position_id: payload.toPositionId || null,
    p_effective_date: payload.effectiveDate,
    p_reason: payload.reason,
  })
  if (error) throw error
}

export async function fetchAllPermissions(): Promise<PermissionRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb.from('permissions').select('id, code, module, description').order('module').order('code')
  if (error) throw error
  return data || []
}

export async function createCustomRole(payload: {
  name: string
  description: string
  permissionCodes: string[]
  scopeType: 'all_companies' | 'selected_companies' | 'selected_departments' | 'assigned_employees'
}) {
  const sb = requireSupabase()
  const { data, error } = await sb.rpc('admin_create_custom_role', {
    p_name: payload.name,
    p_description: payload.description || null,
    p_permission_codes: payload.permissionCodes,
    p_scope_type: payload.scopeType,
  })
  if (error) throw error
  return data
}

export async function updateRolePermissions(
  roleId: string,
  permissionCodes: string[],
  scopeType: string,
) {
  const sb = requireSupabase()
  const { error } = await sb.rpc('admin_set_role_permissions', {
    p_role_id: roleId,
    p_permission_codes: permissionCodes,
    p_scope_type: scopeType,
  })
  if (error) throw error
}

export async function fetchSystemSettings(): Promise<SystemSettingRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb.from('system_settings').select('*').order('setting_key')
  if (error) throw error
  return data || []
}

export async function saveSystemSetting(key: string, value: unknown, description?: string) {
  const sb = requireSupabase()
  const { error } = await sb.from('system_settings').upsert(
    {
      setting_key: key,
      setting_value: value,
      description: description || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  )
  if (error) throw error
}

export async function fetchHrPolicies(): Promise<HrPolicyRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb.from('hr_policies').select('*').order('module').order('policy_name')
  if (error) throw error
  return data || []
}

export async function saveHrPolicy(payload: {
  id?: string
  module: string
  policy_key: string
  policy_name: string
  policy_value: unknown
  description?: string
  is_active: boolean
}) {
  const sb = requireSupabase()
  const row = {
    module: payload.module,
    policy_key: payload.policy_key,
    policy_name: payload.policy_name,
    policy_value: payload.policy_value,
    description: payload.description || null,
    is_active: payload.is_active,
    updated_at: new Date().toISOString(),
  }
  const { error } = payload.id
    ? await sb.from('hr_policies').update(row).eq('id', payload.id)
    : await sb.from('hr_policies').insert(row)
  if (error) throw error
}

export async function fetchApprovalWorkflows(): Promise<WorkflowRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb.from('approval_workflows').select('id, module, name, is_active').order('module')
  if (error) throw error
  return data || []
}

export async function saveApprovalWorkflow(payload: { id?: string; module: string; name: string; is_active: boolean }) {
  const sb = requireSupabase()
  const { error } = payload.id
    ? await sb.from('approval_workflows').update(payload).eq('id', payload.id)
    : await sb.from('approval_workflows').insert(payload)
  if (error) throw error
}

export async function fetchAuditLogs(limit = 50): Promise<AuditLogRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('audit_logs')
    .select('id, actor_id, action, table_name, module, record_id, reason, old_data, new_data, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

export async function saveTrainingProgram(row: Row, isNew: boolean) {
  const sb = requireSupabase()
  const payload = {
    code: row.code || `TRN-${Date.now().toString().slice(-6)}`,
    title: row.name,
    provider: row.provider || null,
    start_date: row.start || null,
    end_date: row.end || null,
    description: row.description || null,
    status: row.status || 'Active',
  }
  const { error } = isNew
    ? await sb.from('training_programs').insert(payload)
    : await sb.from('training_programs').update(payload).eq('id', row.id)
  if (error) throw error
}

export type DocumentCategoryRow = {
  id: string
  code: string
  name: string
  is_required: boolean
  retention_years: number
  status: string
}

export async function fetchDocumentCategories(): Promise<DocumentCategoryRow[]> {
  const sb = requireSupabase()
  const { data, error } = await sb.from('document_categories').select('*').order('name')
  if (error) throw error
  return data || []
}

export async function saveDocumentCategory(
  payload: { id?: string; code: string; name: string; is_required: boolean; retention_years: number; status: string },
) {
  const sb = requireSupabase()
  const row = {
    code: payload.code,
    name: payload.name,
    is_required: payload.is_required,
    retention_years: payload.retention_years,
    status: payload.status,
  }
  const { error } = payload.id
    ? await sb.from('document_categories').update(row).eq('id', payload.id)
    : await sb.from('document_categories').insert(row)
  if (error) throw error
}

export async function saveAnnouncementRecord(payload: {
  id?: string
  title: string
  body: string
  event_date: string | null
  category: string
  is_published: boolean
}) {
  const sb = requireSupabase()
  const row = {
    title: payload.title,
    body: payload.body,
    event_date: payload.event_date || null,
    category: payload.category || 'General',
    is_published: payload.is_published,
  }
  const { error } = payload.id
    ? await sb.from('announcements').update(row).eq('id', payload.id)
    : await sb.from('announcements').insert(row)
  if (error) throw error
}
