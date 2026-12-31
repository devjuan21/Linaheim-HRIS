import { useEffect, useState, type FormEvent } from 'react'
import { Badge } from '../components/ui/Badge'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import { SectionTitle } from '../components/ui/SectionTitle'
import { card, danger, field, ghost, primary, secondary } from '../components/ui/styles'
import { dateLabel, today } from '../data/hrisSchema'
import { deleteModuleRecord, fetchAnnouncements, fetchRolesAndPermissions } from '../services/hrisService'
import {
  archiveOrRestoreRecord,
  createCustomRole,
  fetchAllPermissions,
  fetchApprovalWorkflows,
  fetchAuditLogs,
  fetchDocumentCategories,
  fetchHrPolicies,
  fetchSystemSettings,
  saveAnnouncementRecord,
  saveApprovalWorkflow,
  saveCompany,
  saveDocumentCategory,
  saveHrPolicy,
  saveSystemSetting,
  transferEmployeeAffiliate,
  updateRolePermissions,
  type AuditLogRow,
  type CompanyRow,
  type DocumentCategoryRow,
  type HrPolicyRow,
  type PermissionRow,
  type SystemSettingRow,
  type WorkflowRow,
} from '../services/superAdminService'
import type { Row } from '../types/hris'

type SectionTab =
  | 'monitoring'
  | 'organization'
  | 'permissions'
  | 'system'
  | 'policies'
  | 'workflows'
  | 'docs_announcements'

export function SuperAdminControlCenterPage({
  companies,
  employees,
  departments,
  positions,
  accounts,
  onRefresh,
  say,
}: {
  companies: CompanyRow[]
  employees: Row[]
  departments: Row[]
  positions: Row[]
  accounts: Row[]
  onRefresh: () => Promise<void>
  say: (msg: string) => void
}) {
  const [tab, setTab] = useState<SectionTab>('monitoring')
  const [loading, setLoading] = useState(true)
  const [permissions, setPermissions] = useState<PermissionRow[]>([])
  const [rolesList, setRolesList] = useState<{ id: string; name: string; slug: string; is_custom?: boolean; is_privileged?: boolean }[]>([])
  const [rolePerms, setRolePerms] = useState<Record<string, string[]>>({})
  const [settings, setSettings] = useState<SystemSettingRow[]>([])
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({})
  const [policies, setPolicies] = useState<HrPolicyRow[]>([])
  const [workflows, setWorkflows] = useState<WorkflowRow[]>([])
  const [docCategories, setDocCategories] = useState<DocumentCategoryRow[]>([])
  const [announcements, setAnnouncements] = useState<
    { id: string; title: string; body: string; event_date: string | null; category: string }[]
  >([])
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([])
  const [auditQuery, setAuditQuery] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<{
    table: string
    id: string
    label: string
  } | null>(null)
  const [docCatModal, setDocCatModal] = useState<Partial<DocumentCategoryRow> | null>(null)
  const [annModal, setAnnModal] = useState<{
    id?: string
    title: string
    body: string
    event_date: string
    category: string
  } | null>(null)

  // Modals
  const [companyModal, setCompanyModal] = useState<Partial<CompanyRow> | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferForm, setTransferForm] = useState({
    employeeId: '',
    toCompanyId: '',
    toDepartmentId: '',
    toPositionId: '',
    effectiveDate: today,
    reason: '',
  })
  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    scopeType: 'all_companies' as 'all_companies' | 'selected_companies' | 'selected_departments' | 'assigned_employees',
    permissionCodes: [] as string[],
  })
  const [policyModal, setPolicyModal] = useState<Partial<HrPolicyRow> | null>(null)
  const [workflowModal, setWorkflowModal] = useState<Partial<WorkflowRow> | null>(null)

  async function loadControlData() {
    setLoading(true)
    try {
      const [permsData, rolesData, settingsData, policiesData, wfData, logsData, docCatData, annData] =
        await Promise.all([
          fetchAllPermissions().catch(() => []),
          fetchRolesAndPermissions().catch(() => ({ roles: [], rolePermissions: [] })),
          fetchSystemSettings().catch(() => []),
          fetchHrPolicies().catch(() => []),
          fetchApprovalWorkflows().catch(() => []),
          fetchAuditLogs(60).catch(() => []),
          fetchDocumentCategories().catch(() => []),
          fetchAnnouncements().catch(() => []),
        ])
      setPermissions(permsData)
      setRolesList(rolesData.roles)
      const grouped: Record<string, string[]> = {}
      for (const rp of rolesData.rolePermissions) {
        const perm = Array.isArray(rp.permissions) ? rp.permissions[0] : rp.permissions
        const code = (perm as { code?: string } | null)?.code
        if (code) grouped[rp.role_id] = [...(grouped[rp.role_id] || []), code]
      }
      setRolePerms(grouped)
      setSettings(settingsData)
      const drafts: Record<string, string> = {}
      for (const s of settingsData) {
        drafts[s.setting_key] = typeof s.setting_value === 'string' ? s.setting_value : JSON.stringify(s.setting_value)
      }
      setSettingDrafts(drafts)
      setPolicies(policiesData)
      setWorkflows(wfData)
      setAuditLogs(logsData)
      setDocCategories(docCatData)
      setAnnouncements(annData)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadControlData()
  }, [])

  const hasUnsavedSettings = settings.some((s) => {
    const orig = typeof s.setting_value === 'string' ? s.setting_value : JSON.stringify(s.setting_value)
    return settingDrafts[s.setting_key] !== orig
  })

  const filteredLogs = auditLogs.filter(
    (l) =>
      !auditQuery ||
      `${l.action} ${l.table_name} ${l.module || ''} ${l.reason || ''}`
        .toLowerCase()
        .includes(auditQuery.toLowerCase()),
  )

  const tabs: [SectionTab, string][] = [
    ['monitoring', 'System Monitoring'],
    ['organization', 'Affiliates & Transfers'],
    ['permissions', 'Role & Permission Builder'],
    ['system', 'System Configuration'],
    ['policies', 'HR Policies'],
    ['workflows', 'Approval Workflows'],
    ['docs_announcements', 'Documents & Announcements'],
  ]

  async function handleSaveCompany(e: FormEvent) {
    e.preventDefault()
    if (!companyModal?.code || !companyModal?.name) return
    try {
      await saveCompany(
        {
          code: companyModal.code.trim(),
          name: companyModal.name.trim(),
          legal_name: companyModal.legal_name || null,
          tax_id: companyModal.tax_id || null,
          is_primary: Boolean(companyModal.is_primary),
          status: companyModal.status || 'Active',
        },
        companyModal.id,
      )
      setCompanyModal(null)
      say('Affiliate company saved.')
      await onRefresh()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to save affiliate company.')
    }
  }

  async function handleTransfer(e: FormEvent) {
    e.preventDefault()
    try {
      await transferEmployeeAffiliate(transferForm)
      setTransferOpen(false)
      say('Employee transferred across affiliates.')
      await Promise.all([onRefresh(), loadControlData()])
    } catch (err) {
      say(err instanceof Error ? err.message : 'Transfer failed.')
    }
  }

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault()
    try {
      await createCustomRole(roleForm)
      setRoleModalOpen(false)
      setRoleForm({ name: '', description: '', scopeType: 'all_companies', permissionCodes: [] })
      say('Custom role created.')
      await loadControlData()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to create custom role.')
    }
  }

  async function handleSaveAllSettings(e: FormEvent) {
    e.preventDefault()
    try {
      for (const s of settings) {
        const raw = settingDrafts[s.setting_key] ?? ''
        let parsed: unknown = raw
        try {
          if (raw === 'true' || raw === 'false' || /^\d+$/.test(raw)) {
            parsed = JSON.parse(raw)
          }
        } catch {
          parsed = raw
        }
        await saveSystemSetting(s.setting_key, parsed, s.description || undefined)
      }
      say('System settings saved.')
      await loadControlData()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to save system settings.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-line bg-surface p-1.5 shadow-panel">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              tab === key ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:bg-canvas hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'monitoring' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className={`${card} p-4`}>
              <p className="text-muted">Registered Users</p>
              <strong className="mt-1 block text-2xl">{accounts.length}</strong>
              <p className="mt-1 text-xs text-muted">
                {accounts.filter((a) => a.status === 'Active').length} active accounts
              </p>
            </div>
            <div className={`${card} p-4`}>
              <p className="text-muted">Affiliate Companies</p>
              <strong className="mt-1 block text-2xl">{companies.length}</strong>
              <p className="mt-1 text-xs text-muted">OneLGC enterprise scope</p>
            </div>
            <div className={`${card} p-4`}>
              <p className="text-muted">Total Employees</p>
              <strong className="mt-1 block text-2xl">{employees.length}</strong>
              <p className="mt-1 text-xs text-muted">
                {employees.filter((e) => e.status === 'Archived').length} archived
              </p>
            </div>
            <div className={`${card} p-4`}>
              <p className="text-muted">Audit Events</p>
              <strong className="mt-1 block text-2xl">{auditLogs.length}</strong>
              <p className="mt-1 text-xs text-muted">Immutable trail</p>
            </div>
          </div>

          <section className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
              <SectionTitle
                title="Immutable Audit Logs"
                subtitle="Read-only record of administrative and sensitive system mutations"
              />
              <label className="flex h-10 w-64 items-center gap-2 rounded-lg border border-line px-3">
                <Icon name="search" size={15} className="text-muted" />
                <input
                  type="search"
                  className="min-w-0 flex-1 bg-transparent outline-none"
                  placeholder="Filter audit logs..."
                  value={auditQuery}
                  onChange={(e) => setAuditQuery(e.target.value)}
                />
              </label>
            </div>
            {loading ? (
              <p className="p-6 text-muted">Loading audit logs...</p>
            ) : !filteredLogs.length ? (
              <Empty label="No audit events recorded yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-canvas text-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Table / Module</th>
                      <th className="px-4 py-3 font-semibold">Reason / Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-canvas">
                        <td className="whitespace-nowrap px-4 py-2.5 text-muted">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge value={log.action} />
                        </td>
                        <td className="px-4 py-2.5 font-medium text-ink">
                          {log.module || log.table_name}
                        </td>
                        <td className="max-w-md truncate px-4 py-2.5 text-muted">
                          {log.reason || (log.new_data ? JSON.stringify(log.new_data) : '—')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'organization' && (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <SectionTitle
              title="OneLGC Affiliate Companies"
              subtitle="Create, edit, archive, restore affiliates and transfer employees across companies"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondary}
                onClick={() => setTransferOpen(true)}
                disabled={!employees.length || !companies.length}
              >
                Transfer employee
              </button>
              <button
                type="button"
                className={primary}
                onClick={() => setCompanyModal({ code: '', name: '', status: 'Active', is_primary: false })}
              >
                <Icon name="plus" size={16} /> Add affiliate company
              </button>
            </div>
          </div>

          {!companies.length ? (
            <Empty label="No affiliate companies configured" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-canvas text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Company Name</th>
                    <th className="px-4 py-3 font-semibold">Employees</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {companies.map((c) => (
                    <tr key={c.id} className="hover:bg-canvas">
                      <td className="px-4 py-2.5 font-semibold text-ink">{c.code}</td>
                      <td className="px-4 py-2.5">
                        <strong>{c.name}</strong>
                        {c.is_primary && (
                          <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-deep">
                            Primary
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-muted">
                        {employees.filter((e) => e.company_id === c.id).length}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge value={c.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button type="button" className={ghost} onClick={() => setCompanyModal(c)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className={c.status === 'Archived' ? secondary : ghost}
                            onClick={async () => {
                              try {
                                await archiveOrRestoreRecord('companies', c.id, c.status !== 'Archived')
                                say(c.status === 'Archived' ? 'Affiliate restored.' : 'Affiliate archived.')
                                await onRefresh()
                              } catch (err) {
                                say(err instanceof Error ? err.message : 'Action failed.')
                              }
                            }}
                          >
                            {c.status === 'Archived' ? 'Restore' : 'Archive'}
                          </button>
                          <button
                            type="button"
                            className={danger}
                            onClick={() =>
                              setConfirmDelete({ table: 'companies', id: c.id, label: c.name })
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'permissions' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle
              title="Custom Role & Permission Builder"
              subtitle="Create custom roles and assign action-level permissions across OneLGC"
            />
            <button type="button" className={primary} onClick={() => setRoleModalOpen(true)}>
              <Icon name="plus" size={16} /> Create custom role
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {rolesList.map((r) => {
              const assigned = rolePerms[r.id] || []
              const isSuper = r.slug === 'super_admin'
              return (
                <div key={r.id} className={`${card} p-4`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-ink">{r.name}</h3>
                      <span className="text-xs text-muted">{r.slug}</span>
                    </div>
                    {isSuper ? (
                      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-deep">
                        Unrestricted
                      </span>
                    ) : r.is_custom ? (
                      <button
                        type="button"
                        className={danger}
                        onClick={() =>
                          setConfirmDelete({ table: 'roles', id: r.id, label: r.name })
                        }
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    {permissions.map((p) => {
                      const checked = isSuper || assigned.includes(p.code)
                      return (
                        <label key={p.id} className="flex items-center gap-2 text-xs text-ink">
                          <input
                            type="checkbox"
                            className="size-4 accent-brand"
                            checked={checked}
                            disabled={isSuper}
                            onChange={async () => {
                              const next = checked
                                ? assigned.filter((c) => c !== p.code)
                                : [...assigned, p.code]
                              try {
                                await updateRolePermissions(r.id, next, 'all_companies')
                                setRolePerms((prev) => ({ ...prev, [r.id]: next }))
                                say(`Updated permissions for ${r.name}.`)
                              } catch (err) {
                                say(err instanceof Error ? err.message : 'Update failed.')
                              }
                            }}
                          />
                          <span className="truncate" title={p.description || p.code}>
                            {p.code}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {tab === 'system' && (
        <form className={`${card} space-y-4 p-5`} onSubmit={handleSaveAllSettings}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle
              title="System Configuration"
              subtitle="Global branding, localization, numbering formats, and operational defaults"
            />
            {hasUnsavedSettings && (
              <span className="rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-deep">
                Unsaved changes
              </span>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {settings.map((s) => (
              <label key={s.id} className="block space-y-1.5 font-semibold">
                <span>{s.setting_key}</span>
                <input
                  className={field}
                  value={settingDrafts[s.setting_key] ?? ''}
                  onChange={(e) =>
                    setSettingDrafts((prev) => ({ ...prev, [s.setting_key]: e.target.value }))
                  }
                />
                {s.description && <span className="block text-xs font-normal text-muted">{s.description}</span>}
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button type="submit" className={primary}>
              Save configuration
            </button>
          </div>
        </form>
      )}

      {tab === 'policies' && (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <SectionTitle
              title="Data-Driven HR Policies"
              subtitle="Configure attendance, leave, overtime, payroll, and document retention rules"
            />
            <button
              type="button"
              className={primary}
              onClick={() =>
                setPolicyModal({
                  module: 'Attendance',
                  policy_key: '',
                  policy_name: '',
                  policy_value: {},
                  is_active: true,
                })
              }
            >
              <Icon name="plus" size={16} /> Add HR policy
            </button>
          </div>
          {!policies.length ? (
            <Empty label="No custom HR policies configured" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-canvas text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Module</th>
                    <th className="px-4 py-3 font-semibold">Policy Name</th>
                    <th className="px-4 py-3 font-semibold">Rule Value</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {policies.map((p) => (
                    <tr key={p.id} className="hover:bg-canvas">
                      <td className="px-4 py-2.5 font-medium text-ink">{p.module}</td>
                      <td className="px-4 py-2.5">{p.policy_name}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-muted">
                        {JSON.stringify(p.policy_value)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge value={p.is_active ? 'Active' : 'Inactive'} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button type="button" className={ghost} onClick={() => setPolicyModal(p)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className={danger}
                            onClick={() =>
                              setConfirmDelete({ table: 'hr_policies', id: p.id, label: p.policy_name })
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'workflows' && (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <SectionTitle
              title="Approval Workflows"
              subtitle="Activate or configure multi-level approval workflows across HRIS modules"
            />
            <button
              type="button"
              className={primary}
              onClick={() => setWorkflowModal({ module: '', name: '', is_active: true })}
            >
              <Icon name="plus" size={16} /> Add workflow
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-canvas text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Module</th>
                  <th className="px-4 py-3 font-semibold">Workflow Name</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {workflows.map((wf) => (
                  <tr key={wf.id} className="hover:bg-canvas">
                    <td className="px-4 py-2.5 font-semibold text-ink">{wf.module}</td>
                    <td className="px-4 py-2.5 text-muted">{wf.name}</td>
                    <td className="px-4 py-2.5">
                      <Badge value={wf.is_active ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button type="button" className={ghost} onClick={() => setWorkflowModal(wf)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className={secondary}
                          onClick={async () => {
                            try {
                              await saveApprovalWorkflow({ ...wf, is_active: !wf.is_active })
                              say('Workflow updated.')
                              await loadControlData()
                            } catch (err) {
                              say(err instanceof Error ? err.message : 'Update failed.')
                            }
                          }}
                        >
                          {wf.is_active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className={danger}
                          onClick={() =>
                            setConfirmDelete({ table: 'approval_workflows', id: wf.id, label: wf.name })
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'docs_announcements' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
              <SectionTitle title="HR Announcements" subtitle="Publish, edit, and delete announcements" />
              <button
                type="button"
                className={primary}
                onClick={() => setAnnModal({ title: '', body: '', event_date: today, category: 'General' })}
              >
                <Icon name="plus" size={16} /> New announcement
              </button>
            </div>
            {!announcements.length ? (
              <Empty label="No announcements published" />
            ) : (
              <ul className="divide-y divide-line">
                {announcements.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 p-4">
                    <div>
                      <strong className="text-ink">{a.title}</strong>
                      <p className="mt-0.5 text-sm text-muted">{a.body}</p>
                      {a.event_date && (
                        <span className="mt-1 inline-block text-xs text-muted">
                          {dateLabel(a.event_date)}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        className={ghost}
                        onClick={() =>
                          setAnnModal({
                            id: a.id,
                            title: a.title,
                            body: a.body,
                            event_date: a.event_date || '',
                            category: a.category,
                          })
                        }
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={danger}
                        onClick={() =>
                          setConfirmDelete({ table: 'announcements', id: a.id, label: a.title })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
              <SectionTitle title="Document Categories" subtitle="Manage HR document requirements & retention" />
              <button
                type="button"
                className={primary}
                onClick={() =>
                  setDocCatModal({ code: '', name: '', is_required: false, retention_years: 7, status: 'Active' })
                }
              >
                <Icon name="plus" size={16} /> Add category
              </button>
            </div>
            {!docCategories.length ? (
              <Empty label="No document categories configured" />
            ) : (
              <ul className="divide-y divide-line">
                {docCategories.map((dc) => (
                  <li key={dc.id} className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <strong className="text-ink">{dc.name}</strong>
                      <p className="text-xs text-muted">
                        {dc.code} · {dc.retention_years} yr retention
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button type="button" className={ghost} onClick={() => setDocCatModal(dc)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={danger}
                        onClick={() =>
                          setConfirmDelete({ table: 'document_categories', id: dc.id, label: dc.name })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {confirmDelete && (
        <Modal title="Confirm deletion" close={() => setConfirmDelete(null)}>
          <p className="text-ink">
            Are you sure you want to delete <strong>{confirmDelete.label}</strong>?
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={secondary} onClick={() => setConfirmDelete(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={danger}
              onClick={async () => {
                try {
                  await deleteModuleRecord(confirmDelete.table, confirmDelete.id)
                  setConfirmDelete(null)
                  say(`"${confirmDelete.label}" deleted.`)
                  await Promise.all([onRefresh(), loadControlData()])
                } catch (err) {
                  say(err instanceof Error ? err.message : 'Unable to delete record.')
                  setConfirmDelete(null)
                }
              }}
            >
              Delete
            </button>
          </div>
        </Modal>
      )}

      {annModal && (
        <Modal title={annModal.id ? 'Edit announcement' : 'New announcement'} close={() => setAnnModal(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await saveAnnouncementRecord({
                  ...annModal,
                  event_date: annModal.event_date || null,
                  is_published: true,
                })
                setAnnModal(null)
                say('Announcement saved.')
                await Promise.all([onRefresh(), loadControlData()])
              } catch (err) {
                say(err instanceof Error ? err.message : 'Unable to save announcement.')
              }
            }}
          >
            <label className="block space-y-1.5 font-semibold">
              Title
              <input
                className={field}
                required
                value={annModal.title}
                onChange={(e) => setAnnModal((p) => (p ? { ...p, title: e.target.value } : p))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Event date (optional)
              <input
                type="date"
                className={field}
                value={annModal.event_date}
                onChange={(e) => setAnnModal((p) => (p ? { ...p, event_date: e.target.value } : p))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Message
              <textarea
                className={`${field} min-h-24 py-2`}
                required
                value={annModal.body}
                onChange={(e) => setAnnModal((p) => (p ? { ...p, body: e.target.value } : p))}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setAnnModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save announcement
              </button>
            </div>
          </form>
        </Modal>
      )}

      {docCatModal && (
        <Modal
          title={docCatModal.id ? 'Edit document category' : 'New document category'}
          close={() => setDocCatModal(null)}
        >
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await saveDocumentCategory({
                  id: docCatModal.id,
                  code: docCatModal.code || '',
                  name: docCatModal.name || '',
                  is_required: Boolean(docCatModal.is_required),
                  retention_years: Number(docCatModal.retention_years || 7),
                  status: docCatModal.status || 'Active',
                })
                setDocCatModal(null)
                say('Document category saved.')
                await loadControlData()
              } catch (err) {
                say(err instanceof Error ? err.message : 'Unable to save category.')
              }
            }}
          >
            <label className="block space-y-1.5 font-semibold">
              Code
              <input
                className={field}
                required
                value={docCatModal.code || ''}
                onChange={(e) => setDocCatModal((p) => ({ ...p, code: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Name
              <input
                className={field}
                required
                value={docCatModal.name || ''}
                onChange={(e) => setDocCatModal((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Retention (years)
              <input
                type="number"
                min={1}
                className={field}
                value={docCatModal.retention_years ?? 7}
                onChange={(e) => setDocCatModal((p) => ({ ...p, retention_years: Number(e.target.value) }))}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setDocCatModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save category
              </button>
            </div>
          </form>
        </Modal>
      )}

      {companyModal && (
        <Modal
          title={companyModal.id ? 'Edit affiliate company' : 'New affiliate company'}
          close={() => setCompanyModal(null)}
        >
          <form className="space-y-4" onSubmit={handleSaveCompany}>
            <label className="block space-y-1.5 font-semibold">
              Company code
              <input
                className={field}
                required
                value={companyModal.code || ''}
                onChange={(e) => setCompanyModal((p) => ({ ...p, code: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Company name
              <input
                className={field}
                required
                value={companyModal.name || ''}
                onChange={(e) => setCompanyModal((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Legal name (optional)
              <input
                className={field}
                value={companyModal.legal_name || ''}
                onChange={(e) => setCompanyModal((p) => ({ ...p, legal_name: e.target.value }))}
              />
            </label>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                className="size-4 accent-brand"
                checked={Boolean(companyModal.is_primary)}
                onChange={(e) => setCompanyModal((p) => ({ ...p, is_primary: e.target.checked }))}
              />
              Primary OneLGC entity
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setCompanyModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save affiliate
              </button>
            </div>
          </form>
        </Modal>
      )}

      {transferOpen && (
        <Modal title="Transfer employee across affiliates" close={() => setTransferOpen(false)}>
          <form className="space-y-4" onSubmit={handleTransfer}>
            <label className="block space-y-1.5 font-semibold">
              Employee
              <select
                className={field}
                required
                value={transferForm.employeeId}
                onChange={(e) => setTransferForm((p) => ({ ...p, employeeId: e.target.value }))}
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.employee_number})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 font-semibold">
              Target affiliate company
              <select
                className={field}
                required
                value={transferForm.toCompanyId}
                onChange={(e) => setTransferForm((p) => ({ ...p, toCompanyId: e.target.value }))}
              >
                <option value="">Select affiliate</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 font-semibold">
              Target department (optional)
              <select
                className={field}
                value={transferForm.toDepartmentId}
                onChange={(e) => setTransferForm((p) => ({ ...p, toDepartmentId: e.target.value }))}
              >
                <option value="">Keep current department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 font-semibold">
              Target position (optional)
              <select
                className={field}
                value={transferForm.toPositionId}
                onChange={(e) => setTransferForm((p) => ({ ...p, toPositionId: e.target.value }))}
              >
                <option value="">Keep current position</option>
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 font-semibold">
              Effective date
              <input
                type="date"
                className={field}
                required
                value={transferForm.effectiveDate}
                onChange={(e) => setTransferForm((p) => ({ ...p, effectiveDate: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Transfer reason
              <textarea
                className={`${field} min-h-20 py-2`}
                required
                value={transferForm.reason}
                onChange={(e) => setTransferForm((p) => ({ ...p, reason: e.target.value }))}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setTransferOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Confirm transfer
              </button>
            </div>
          </form>
        </Modal>
      )}

      {roleModalOpen && (
        <Modal title="Create custom role" close={() => setRoleModalOpen(false)}>
          <form className="space-y-4" onSubmit={handleCreateRole}>
            <label className="block space-y-1.5 font-semibold">
              Role name
              <input
                className={field}
                required
                value={roleForm.name}
                onChange={(e) => setRoleForm((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Permission scope
              <select
                className={field}
                value={roleForm.scopeType}
                onChange={(e) =>
                  setRoleForm((p) => ({
                    ...p,
                    scopeType: e.target.value as typeof roleForm.scopeType,
                  }))
                }
              >
                <option value="all_companies">All companies (OneLGC)</option>
                <option value="selected_companies">Selected companies</option>
                <option value="selected_departments">Selected departments</option>
                <option value="assigned_employees">Assigned employees only</option>
              </select>
            </label>
            <div className="space-y-2">
              <span className="block font-semibold">Permissions</span>
              <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-line p-3">
                {permissions.map((perm) => (
                  <label key={perm.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="size-4 accent-brand"
                      checked={roleForm.permissionCodes.includes(perm.code)}
                      onChange={() =>
                        setRoleForm((p) => ({
                          ...p,
                          permissionCodes: p.permissionCodes.includes(perm.code)
                            ? p.permissionCodes.filter((c) => c !== perm.code)
                            : [...p.permissionCodes, perm.code],
                        }))
                      }
                    />
                    <span>{perm.code}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setRoleModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Create role
              </button>
            </div>
          </form>
        </Modal>
      )}

      {policyModal && (
        <Modal title="Add HR policy" close={() => setPolicyModal(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await saveHrPolicy({
                  id: policyModal.id,
                  module: policyModal.module || 'Attendance',
                  policy_key: policyModal.policy_key || '',
                  policy_name: policyModal.policy_name || '',
                  policy_value: policyModal.policy_value || {},
                  is_active: policyModal.is_active ?? true,
                })
                setPolicyModal(null)
                say('HR policy saved.')
                await loadControlData()
              } catch (err) {
                say(err instanceof Error ? err.message : 'Unable to save policy.')
              }
            }}
          >
            <label className="block space-y-1.5 font-semibold">
              Module
              <select
                className={field}
                value={policyModal.module || 'Attendance'}
                onChange={(e) => setPolicyModal((p) => ({ ...p, module: e.target.value }))}
              >
                {['Attendance', 'Leave Management', 'Overtime', 'Payroll', 'Performance', 'Documents'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 font-semibold">
              Policy key
              <input
                className={field}
                required
                placeholder="e.g. grace_period_minutes"
                value={policyModal.policy_key || ''}
                onChange={(e) => setPolicyModal((p) => ({ ...p, policy_key: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Policy name
              <input
                className={field}
                required
                placeholder="e.g. Standard Grace Period"
                value={policyModal.policy_name || ''}
                onChange={(e) => setPolicyModal((p) => ({ ...p, policy_name: e.target.value }))}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setPolicyModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save policy
              </button>
            </div>
          </form>
        </Modal>
      )}

      {workflowModal && (
        <Modal title="Add approval workflow" close={() => setWorkflowModal(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await saveApprovalWorkflow({
                  id: workflowModal.id,
                  module: workflowModal.module || '',
                  name: workflowModal.name || '',
                  is_active: workflowModal.is_active ?? true,
                })
                setWorkflowModal(null)
                say('Workflow added.')
                await loadControlData()
              } catch (err) {
                say(err instanceof Error ? err.message : 'Unable to save workflow.')
              }
            }}
          >
            <label className="block space-y-1.5 font-semibold">
              Module
              <input
                className={field}
                required
                value={workflowModal.module || ''}
                onChange={(e) => setWorkflowModal((p) => ({ ...p, module: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Workflow name
              <input
                className={field}
                required
                value={workflowModal.name || ''}
                onChange={(e) => setWorkflowModal((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setWorkflowModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save workflow
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
