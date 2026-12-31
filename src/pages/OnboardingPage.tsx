import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import {
  card,
  danger,
  field,
  filterField,
  ghost,
  iconButton,
  primary,
  secondary,
} from '../components/ui/styles'
import { dateLabel, today } from '../data/hrisSchema'
import {
  createOnboardingRecord,
  deleteDraftOnboardingRecord,
  deleteOnboardingTemplate,
  fetchEmploymentTypes,
  fetchOnboardingRecords,
  fetchOnboardingTemplates,
  saveOnboardingTemplate,
  transitionOnboardingStatus,
  updateOnboardingRecord,
  type EmploymentTypeOption,
  type OnboardingSummaryRow,
  type OnboardingTemplateRow,
} from '../services/onboardingService'
import type { CompanyRow } from '../services/superAdminService'
import type { Role, Row } from '../types/hris'

const PAGE_SIZE = 10

const DEFAULT_TEMPLATE_STAGES = [
  {
    name: 'Stage 1 — Preboarding',
    description: 'Preparation prior to first working day.',
    tasks: [
      { title: 'Prepare employment documents', responsible_role: 'HR Staff', default_due_offset_days: -5, is_required: true, requires_document: false, document_category: '' },
      { title: 'Complete contract signing', responsible_role: 'Employee', default_due_offset_days: -1, is_required: true, requires_document: true, document_category: 'Employment Contract' },
    ],
  },
  {
    name: 'Stage 2 — First Day',
    description: 'Orientation and workplace introduction.',
    tasks: [
      { title: 'Conduct company orientation', responsible_role: 'HR Staff', default_due_offset_days: 0, is_required: true, requires_document: false, document_category: '' },
      { title: 'Introduce department and team', responsible_role: 'Department Manager', default_due_offset_days: 0, is_required: true, requires_document: false, document_category: '' },
    ],
  },
  {
    name: 'Stage 3 — Documentation',
    description: 'Statutory and company-required documentation.',
    tasks: [
      { title: 'Submit government identification and requirements', responsible_role: 'Employee', default_due_offset_days: 5, is_required: true, requires_document: true, document_category: 'Government ID' },
      { title: 'Submit SSS, PhilHealth, Pag-IBIG, and BIR details', responsible_role: 'Employee', default_due_offset_days: 7, is_required: true, requires_document: true, document_category: 'Statutory' },
    ],
  },
  {
    name: 'Stage 4 — Training and Integration',
    description: 'Role orientation and initial training.',
    tasks: [
      { title: 'Conduct job orientation', responsible_role: 'Department Manager', default_due_offset_days: 3, is_required: true, requires_document: false, document_category: '' },
      { title: 'Complete initial training requirements', responsible_role: 'Employee', default_due_offset_days: 14, is_required: true, requires_document: false, document_category: '' },
    ],
  },
  {
    name: 'Stage 5 — Completion',
    description: 'Final HR review and approval.',
    tasks: [
      { title: 'HR reviews onboarding requirements', responsible_role: 'HR Staff', default_due_offset_days: 15, is_required: true, requires_document: false, document_category: '' },
      { title: 'Final HR approval', responsible_role: 'HR Admin', default_due_offset_days: 20, is_required: true, requires_document: false, document_category: '' },
    ],
  },
]

export function OnboardingPage({
  role,
  companies,
  departments,
  positions,
  employees,
  accounts,
  selectedCompanyId,
  say,
}: {
  role: Role
  companies: CompanyRow[]
  departments: Row[]
  positions: Row[]
  employees: Row[]
  accounts: Row[]
  selectedCompanyId: string
  say: (msg: string) => void
}) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<'overview' | 'templates'>('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [records, setRecords] = useState<OnboardingSummaryRow[]>([])
  const [templates, setTemplates] = useState<OnboardingTemplateRow[]>([])
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentTypeOption[]>([])

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [sort, setSort] = useState<{ key: keyof OnboardingSummaryRow; direction: 'asc' | 'desc' } | null>(null)
  const [pageOffset, setPageOffset] = useState(0)

  // Create / Edit Onboarding Modal
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    employee_id: '',
    hire_name: '',
    hire_email: '',
    company_id: '',
    department_id: '',
    position_id: '',
    employment_type_id: '',
    hire_date: today,
    first_working_day: today,
    coordinator_id: '',
    manager_id: '',
    template_id: '',
    notes: '',
  })

  // Template Modal
  const [tplModalOpen, setTplModalOpen] = useState(false)
  const [editingTplId, setEditingTplId] = useState<string | null>(null)
  const [tplForm, setTplForm] = useState({
    name: '',
    description: '',
    company_id: '',
    department_id: '',
    position_id: '',
    employment_type_id: '',
    stages: DEFAULT_TEMPLATE_STAGES,
  })

  const canManage = ['Super Admin', 'Group HR Director', 'HR Admin', 'Affiliate HR Admin', 'HR Staff'].includes(role)
  const canManageTemplates = ['Super Admin', 'Group HR Director', 'HR Admin', 'Affiliate HR Admin'].includes(role)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [recs, tpls, empTypes] = await Promise.all([
        fetchOnboardingRecords(),
        canManage ? fetchOnboardingTemplates().catch(() => []) : Promise.resolve([]),
        fetchEmploymentTypes().catch(() => []),
      ])
      setRecords(recs)
      setTemplates(tpls)
      setEmploymentTypes(empTypes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load onboarding records.')
    } finally {
      setLoading(false)
    }
  }, [canManage])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const scopedRecords = useMemo(
    () =>
      records.filter((r) => {
        if (selectedCompanyId && r.company_id && r.company_id !== selectedCompanyId) return false
        return true
      }),
    [records, selectedCompanyId],
  )

  // Dashboard metrics strictly from actual DB records
  const metrics = useMemo(() => {
    const active = scopedRecords.filter((r) => r.status !== 'Archived')
    return {
      total: active.length,
      notStarted: active.filter((r) => r.status === 'Not Started' || r.status === 'Draft').length,
      inProgress: active.filter((r) => r.status === 'In Progress').length,
      awaitingApproval: active.filter((r) => r.status === 'Awaiting Approval').length,
      completed: active.filter((r) => r.status === 'Completed').length,
      overdueTasks: active.reduce((sum, r) => sum + r.overdue_tasks_count, 0),
    }
  }, [scopedRecords])

  const filtered = useMemo(() => {
    const list = scopedRecords.filter(
      (r) =>
        (!statusFilter || r.status === statusFilter) &&
        (!deptFilter || r.department_name === deptFilter) &&
        (!query ||
          `${r.hire_name} ${r.hire_email} ${r.company_name} ${r.department_name} ${r.position_title} ${r.coordinator_name} ${r.status}`
            .toLowerCase()
            .includes(query.toLowerCase())),
    )
    if (!sort) return list
    return [...list].sort((a, b) => {
      const va = a[sort.key] ?? ''
      const vb = b[sort.key] ?? ''
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), undefined, { numeric: true })
      return sort.direction === 'asc' ? cmp : -cmp
    })
  }, [scopedRecords, statusFilter, deptFilter, query, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safeOffset = Math.min(pageOffset, totalPages - 1)
  const pageRows = filtered.slice(safeOffset * PAGE_SIZE, (safeOffset + 1) * PAGE_SIZE)

  function handleSort(key: keyof OnboardingSummaryRow) {
    setPageOffset(0)
    setSort((prev) =>
      prev?.key === key
        ? prev.direction === 'asc'
          ? { key, direction: 'desc' }
          : null
        : { key, direction: 'asc' },
    )
  }

  function openCreateModal() {
    setEditingId(null)
    setFormError('')
    setForm({
      employee_id: '',
      hire_name: '',
      hire_email: '',
      company_id: selectedCompanyId || companies[0]?.id || '',
      department_id: '',
      position_id: '',
      employment_type_id: employmentTypes[0]?.id || '',
      hire_date: today,
      first_working_day: today,
      coordinator_id: '',
      manager_id: '',
      template_id: templates[0]?.id || '',
      notes: '',
    })
    setFormOpen(true)
  }

  function openEditModal(r: OnboardingSummaryRow) {
    setEditingId(r.id)
    setFormError('')
    setForm({
      employee_id: r.employee_id || '',
      hire_name: r.hire_name,
      hire_email: r.hire_email,
      company_id: r.company_id || '',
      department_id: r.department_id || '',
      position_id: r.position_id || '',
      employment_type_id: r.employment_type_id || '',
      hire_date: r.hire_date,
      first_working_day: r.first_working_day,
      coordinator_id: r.coordinator_id || '',
      manager_id: r.manager_id || '',
      template_id: r.template_id || '',
      notes: r.notes || '',
    })
    setFormOpen(true)
  }

  async function submitOnboarding(mode: 'Draft' | 'Not Started') {
    setFormError('')
    if (!form.hire_name.trim() || !form.hire_email.trim()) {
      setFormError('New hire name and email are required.')
      return
    }
    if (form.first_working_day < form.hire_date) {
      setFormError('First working day must be on or after the hiring date.')
      return
    }
    setSubmitting(true)
    try {
      if (editingId) {
        await updateOnboardingRecord(editingId, {
          hire_name: form.hire_name.trim(),
          hire_email: form.hire_email.trim().toLowerCase(),
          company_id: form.company_id || null,
          department_id: form.department_id || null,
          position_id: form.position_id || null,
          employment_type_id: form.employment_type_id || null,
          hire_date: form.hire_date,
          first_working_day: form.first_working_day,
          coordinator_id: form.coordinator_id || null,
          manager_id: form.manager_id || null,
          notes: form.notes.trim() || null,
        })
        say('Onboarding record updated.')
      } else {
        const newId = await createOnboardingRecord({
          employee_id: form.employee_id || null,
          hire_name: form.hire_name,
          hire_email: form.hire_email,
          company_id: form.company_id || null,
          department_id: form.department_id || null,
          position_id: form.position_id || null,
          employment_type_id: form.employment_type_id || null,
          hire_date: form.hire_date,
          first_working_day: form.first_working_day,
          coordinator_id: form.coordinator_id || null,
          manager_id: form.manager_id || null,
          template_id: form.template_id || null,
          status: mode,
          notes: form.notes,
        })
        say(mode === 'Draft' ? 'Onboarding saved as draft.' : 'Onboarding process activated.')
        setFormOpen(false)
        await loadData()
        navigate(`/onboarding/${newId}`)
        return
      }
      setFormOpen(false)
      await loadData()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save onboarding record.')
    } finally {
      setSubmitting(false)
    }
  }

  function openNewTemplateModal() {
    setEditingTplId(null)
    setFormError('')
    setTplForm({
      name: '',
      description: '',
      company_id: selectedCompanyId || '',
      department_id: '',
      position_id: '',
      employment_type_id: '',
      stages: DEFAULT_TEMPLATE_STAGES.map((s) => ({
        ...s,
        tasks: s.tasks.map((t) => ({ ...t })),
      })),
    })
    setTplModalOpen(true)
  }

  function openEditTemplateModal(tpl: OnboardingTemplateRow) {
    setEditingTplId(tpl.id)
    setFormError('')
    setTplForm({
      name: tpl.name,
      description: tpl.description || '',
      company_id: tpl.company_id || '',
      department_id: tpl.department_id || '',
      position_id: tpl.position_id || '',
      employment_type_id: tpl.employment_type_id || '',
      stages: tpl.stages.map((s) => ({
        name: s.name,
        description: s.description || '',
        tasks: s.tasks.map((t) => ({
          title: t.title,
          responsible_role: t.responsible_role,
          default_due_offset_days: t.default_due_offset_days,
          is_required: t.is_required,
          requires_document: t.requires_document,
          document_category: t.document_category || '',
        })),
      })),
    })
    setTplModalOpen(true)
  }

  async function handleSaveTemplate(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    if (!tplForm.name.trim()) {
      setFormError('Template name is required.')
      return
    }
    setSubmitting(true)
    try {
      await saveOnboardingTemplate({
        id: editingTplId || undefined,
        name: tplForm.name,
        description: tplForm.description,
        company_id: tplForm.company_id || null,
        department_id: tplForm.department_id || null,
        position_id: tplForm.position_id || null,
        employment_type_id: tplForm.employment_type_id || null,
        stages: tplForm.stages,
      })
      setTplModalOpen(false)
      say(editingTplId ? 'Onboarding template updated.' : 'Onboarding template created.')
      await loadData()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save template.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-line bg-surface p-1">
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
              tab === 'overview' ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:text-ink'
            }`}
            onClick={() => setTab('overview')}
          >
            Onboarding Records ({scopedRecords.length})
          </button>
          {canManageTemplates && (
            <button
              type="button"
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                tab === 'templates' ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:text-ink'
              }`}
              onClick={() => setTab('templates')}
            >
              Templates ({templates.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'overview' && canManage && (
            <button type="button" className={primary} onClick={openCreateModal}>
              <Icon name="plus" size={16} /> Create Onboarding
            </button>
          )}
          {tab === 'templates' && canManageTemplates && (
            <button type="button" className={primary} onClick={openNewTemplateModal}>
              <Icon name="plus" size={16} /> New Template
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-brand-line bg-brand-soft px-4 py-3 text-sm text-brand-deep"
        >
          {error}
        </div>
      )}

      {tab === 'overview' ? (
        <>
          {/* Compact KPI Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {[
              ['Total Onboarding', metrics.total, 'Active records'],
              ['Not Started', metrics.notStarted, 'Draft / queued'],
              ['In Progress', metrics.inProgress, 'Active checklist'],
              ['Awaiting Approval', metrics.awaitingApproval, 'Pending HR sign-off'],
              ['Completed', metrics.completed, 'Finalized'],
              ['Overdue Tasks', metrics.overdueTasks, 'Past due date'],
            ].map(([label, val, sub]) => (
              <div key={String(label)} className={`${card} p-3`}>
                <p className="text-xs font-medium text-muted">{label}</p>
                <strong
                  className={`mt-1 block text-2xl font-bold tracking-tight tabular-nums ${
                    label === 'Overdue Tasks' && Number(val) > 0 ? 'text-brand-deep' : 'text-ink'
                  }`}
                >
                  {val}
                </strong>
                <span className="text-xs text-muted">{sub}</span>
              </div>
            ))}
          </div>

          <section className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/40 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <label className="flex h-9 w-full min-w-[200px] max-w-xs items-center gap-2 rounded-lg border border-line bg-surface px-2.5 sm:w-64">
                  <Icon name="search" size={15} className="text-muted" />
                  <input
                    type="search"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
                    placeholder="Search new hires, departments, coordinators..."
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setPageOffset(0)
                    }}
                  />
                </label>
                <select
                  aria-label="Filter by department"
                  className={filterField}
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value)
                    setPageOffset(0)
                  }}
                >
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  className={filterField}
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    setPageOffset(0)
                  }}
                >
                  <option value="">All statuses</option>
                  {['Draft', 'Not Started', 'In Progress', 'Awaiting Approval', 'Completed', 'Archived'].map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ),
                  )}
                </select>
              </div>
              {loading && <span className="text-xs text-muted">Loading...</span>}
            </div>

            {!loading && !pageRows.length ? (
              <Empty label="No onboarding records found" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="border-b border-line bg-canvas text-xs text-muted">
                    <tr>
                      {(
                        [
                          ['hire_name', 'New Hire'],
                          ['company_name', 'Company'],
                          ['department_name', 'Department'],
                          ['position_title', 'Position'],
                          ['first_working_day', 'First Working Day'],
                          ['coordinator_name', 'Coordinator'],
                          ['progress_percent', 'Progress'],
                          ['status', 'Status'],
                        ] as [keyof OnboardingSummaryRow, string][]
                      ).map(([key, label]) => {
                        const active = sort?.key === key
                        return (
                          <th key={key} scope="col" className="whitespace-nowrap px-3.5 py-2.5 font-semibold">
                            <button
                              type="button"
                              onClick={() => handleSort(key)}
                              className={`inline-flex items-center gap-1 rounded py-0.5 text-left font-semibold hover:text-ink ${
                                active ? 'text-brand-deep' : 'text-muted'
                              }`}
                            >
                              <span>{label}</span>
                              <Icon
                                name="sort"
                                size={12}
                                className={active ? 'text-brand-action' : 'opacity-40'}
                              />
                            </button>
                          </th>
                        )
                      })}
                      <th scope="col" className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {pageRows.map((r) => (
                      <tr
                        key={r.id}
                        tabIndex={0}
                        onClick={() => navigate(`/onboarding/${r.id}`)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            navigate(`/onboarding/${r.id}`)
                          }
                        }}
                        className="group cursor-pointer transition-colors hover:bg-brand-soft/45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-action"
                      >
                        <td className="px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <Avatar name={r.hire_name} small />
                            <div className="min-w-0">
                              <strong className="block truncate text-ink group-hover:text-brand-deep group-hover:underline decoration-brand-line underline-offset-2">
                                {r.hire_name}
                              </strong>
                              <span className="block truncate text-xs text-muted">{r.hire_email}</span>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-muted">{r.company_name}</td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-muted">{r.department_name}</td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-muted">{r.position_title}</td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-xs text-muted tabular-nums">
                          {dateLabel(r.first_working_day)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-muted">{r.coordinator_name}</td>
                        <td className="whitespace-nowrap px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-neutral-soft">
                              <div
                                className="h-full rounded-full bg-brand"
                                style={{ width: `${r.progress_percent}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold tabular-nums text-ink">
                              {r.progress_percent}%
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2">
                          <Badge value={r.status} />
                        </td>
                        <td
                          className="whitespace-nowrap px-3.5 py-2 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-soft"
                              onClick={() => navigate(`/onboarding/${r.id}`)}
                            >
                              <Icon name="eye" size={13} /> Open
                            </button>
                            {canManage && r.status !== 'Archived' && (
                              <button
                                type="button"
                                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-soft"
                                onClick={() => openEditModal(r)}
                              >
                                <Icon name="edit" size={13} /> Edit
                              </button>
                            )}
                            {canManage && r.status === 'Draft' && (
                              <button
                                type="button"
                                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-brand-deep hover:bg-brand-soft"
                                onClick={async () => {
                                  try {
                                    await deleteDraftOnboardingRecord(r.id)
                                    say('Draft onboarding deleted.')
                                    await loadData()
                                  } catch (err) {
                                    say(err instanceof Error ? err.message : 'Unable to delete draft.')
                                  }
                                }}
                              >
                                <Icon name="trash" size={13} /> Delete
                              </button>
                            )}
                            {canManage && r.status !== 'Draft' && r.status !== 'Archived' && (
                              <button
                                type="button"
                                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted hover:bg-neutral-soft hover:text-ink"
                                onClick={async () => {
                                  try {
                                    await transitionOnboardingStatus(r.id, 'Archived', 'Archived from list')
                                    say('Onboarding archived.')
                                    await loadData()
                                  } catch (err) {
                                    say(err instanceof Error ? err.message : 'Unable to archive.')
                                  }
                                }}
                              >
                                Archive
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {filtered.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas/30 px-3.5 py-2 text-xs text-muted">
                <span className="tabular-nums">
                  Showing {safeOffset * PAGE_SIZE + 1}–
                  {Math.min((safeOffset + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous page"
                    className={`${iconButton} border border-line bg-surface disabled:opacity-45`}
                    disabled={safeOffset === 0}
                    onClick={() => setPageOffset(safeOffset - 1)}
                  >
                    <Icon name="left" size={14} />
                  </button>
                  <span className="px-1.5 font-medium text-ink tabular-nums">
                    Page {safeOffset + 1} of {totalPages}
                  </span>
                  <button
                    type="button"
                    aria-label="Next page"
                    className={`${iconButton} border border-line bg-surface disabled:opacity-45`}
                    disabled={safeOffset + 1 >= totalPages}
                    onClick={() => setPageOffset(safeOffset + 1)}
                  >
                    <Icon name="right" size={14} />
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : (
        /* TEMPLATES TAB */
        <section className="grid gap-4 md:grid-cols-2">
          {!templates.length ? (
            <div className={`${card} md:col-span-2`}>
              <Empty label="No onboarding templates configured" />
            </div>
          ) : (
            templates.map((tpl) => {
              const totalTasks = tpl.stages.reduce((s, st) => s + st.tasks.length, 0)
              return (
                <div key={tpl.id} className={`${card} flex flex-col justify-between p-4`}>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-ink">{tpl.name}</h3>
                        <p className="mt-0.5 text-xs text-muted">
                          {tpl.company_name} · {tpl.stages.length} stages · {totalTasks} checklist tasks
                        </p>
                      </div>
                      <Badge value={tpl.is_active ? 'Active' : 'Inactive'} />
                    </div>
                    {tpl.description && (
                      <p className="mt-2 text-sm text-muted">{tpl.description}</p>
                    )}
                    <ul className="mt-3 space-y-1 border-t border-line pt-2.5 text-xs text-muted">
                      {tpl.stages.map((st) => (
                        <li key={st.id} className="flex justify-between gap-2">
                          <span className="font-medium text-ink">{st.name}</span>
                          <span>{st.tasks.length} tasks</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-4 flex justify-end gap-2 border-t border-line pt-3">
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => openEditTemplateModal(tpl)}
                    >
                      <Icon name="edit" size={14} /> Edit Template
                    </button>
                    <button
                      type="button"
                      className={danger}
                      onClick={async () => {
                        try {
                          await deleteOnboardingTemplate(tpl.id)
                          say('Template deleted.')
                          await loadData()
                        } catch (err) {
                          say(err instanceof Error ? err.message : 'Unable to delete template.')
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </section>
      )}

      {/* CREATE / EDIT ONBOARDING MODAL */}
      {formOpen && (
        <Modal
          title={editingId ? 'Edit Onboarding Record' : 'Create Onboarding Process'}
          close={() => setFormOpen(false)}
        >
          <form
            className="space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault()
              void submitOnboarding('Not Started')
            }}
          >
            {!editingId && (
              <label className="block space-y-1 text-sm font-semibold">
                <span>
                  Existing Employee <span className="font-normal text-muted">(optional — leave blank for preboarding)</span>
                </span>
                <select
                  className={field}
                  value={form.employee_id}
                  onChange={(e) => {
                    const emp = employees.find((x) => x.id === e.target.value)
                    setForm((prev) => ({
                      ...prev,
                      employee_id: e.target.value,
                      hire_name: emp ? emp.name : prev.hire_name,
                      hire_email: emp ? emp.email : prev.hire_email,
                      company_id: emp?.company_id || prev.company_id,
                      department_id: emp?.department_id || prev.department_id,
                      position_id: emp?.position_id || prev.position_id,
                    }))
                  }}
                >
                  <option value="">New hire (preboarding record)</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.employee_number || e.email})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>New hire full name <span className="text-brand">*</span></span>
                <input
                  className={field}
                  required
                  value={form.hire_name}
                  onChange={(e) => setForm((p) => ({ ...p, hire_name: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Personal / work email <span className="text-brand">*</span></span>
                <input
                  type="email"
                  className={field}
                  required
                  value={form.hire_email}
                  onChange={(e) => setForm((p) => ({ ...p, hire_email: e.target.value }))}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Company</span>
                <select
                  className={field}
                  value={form.company_id}
                  onChange={(e) => setForm((p) => ({ ...p, company_id: e.target.value }))}
                >
                  <option value="">Select company</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Department</span>
                <select
                  className={field}
                  value={form.department_id}
                  onChange={(e) => setForm((p) => ({ ...p, department_id: e.target.value, position_id: '' }))}
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Position</span>
                <select
                  className={field}
                  value={form.position_id}
                  onChange={(e) => setForm((p) => ({ ...p, position_id: e.target.value }))}
                >
                  <option value="">Select position</option>
                  {positions
                    .filter((pos) => !form.department_id || pos.department_id === form.department_id)
                    .map((pos) => (
                      <option key={pos.id} value={pos.id}>
                        {pos.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Employment type</span>
                <select
                  className={field}
                  value={form.employment_type_id}
                  onChange={(e) => setForm((p) => ({ ...p, employment_type_id: e.target.value }))}
                >
                  <option value="">Select employment type</option>
                  {employmentTypes.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Hiring date <span className="text-brand">*</span></span>
                <input
                  type="date"
                  className={field}
                  required
                  value={form.hire_date}
                  onChange={(e) => setForm((p) => ({ ...p, hire_date: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>First working day <span className="text-brand">*</span></span>
                <input
                  type="date"
                  className={field}
                  required
                  value={form.first_working_day}
                  onChange={(e) => setForm((p) => ({ ...p, first_working_day: e.target.value }))}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Assigned HR coordinator</span>
                <select
                  className={field}
                  value={form.coordinator_id}
                  onChange={(e) => setForm((p) => ({ ...p, coordinator_id: e.target.value }))}
                >
                  <option value="">Select coordinator</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.role})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Reporting manager</span>
                <select
                  className={field}
                  value={form.manager_id}
                  onChange={(e) => setForm((p) => ({ ...p, manager_id: e.target.value }))}
                >
                  <option value="">Select reporting manager</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!editingId && (
              <label className="block space-y-1 text-sm font-semibold">
                <span>Onboarding template</span>
                <select
                  className={field}
                  value={form.template_id}
                  onChange={(e) => setForm((p) => ({ ...p, template_id: e.target.value }))}
                >
                  <option value="">Default active template</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.company_name})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1 text-sm font-semibold">
              <span>Additional notes</span>
              <textarea
                className={`${field} h-20 py-2`}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </label>

            {formError && (
              <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-2.5 text-sm text-brand-deep">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              {!editingId && (
                <button
                  type="button"
                  className={secondary}
                  disabled={submitting}
                  onClick={() => void submitOnboarding('Draft')}
                >
                  Save as Draft
                </button>
              )}
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Activate Onboarding'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* CREATE / EDIT TEMPLATE MODAL */}
      {tplModalOpen && (
        <Modal
          title={editingTplId ? 'Edit Onboarding Template' : 'New Onboarding Template'}
          close={() => setTplModalOpen(false)}
        >
          <form className="space-y-3.5" onSubmit={handleSaveTemplate}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Template name <span className="text-brand">*</span></span>
                <input
                  className={field}
                  required
                  value={tplForm.name}
                  onChange={(e) => setTplForm((p) => ({ ...p, name: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Applicable company</span>
                <select
                  className={field}
                  value={tplForm.company_id}
                  onChange={(e) => setTplForm((p) => ({ ...p, company_id: e.target.value }))}
                >
                  <option value="">All Companies</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-sm font-semibold">
              <span>Description</span>
              <textarea
                className={`${field} h-16 py-2`}
                value={tplForm.description}
                onChange={(e) => setTplForm((p) => ({ ...p, description: e.target.value }))}
              />
            </label>

            <div className="space-y-2.5 border-t border-line pt-3">
              <div className="flex items-center justify-between">
                <strong className="text-sm text-ink">Checklist Stages ({tplForm.stages.length})</strong>
                <button
                  type="button"
                  className={ghost}
                  onClick={() =>
                    setTplForm((p) => ({
                      ...p,
                      stages: [
                        ...p.stages,
                        { name: `Stage ${p.stages.length + 1}`, description: '', tasks: [] },
                      ],
                    }))
                  }
                >
                  <Icon name="plus" size={14} /> Add Stage
                </button>
              </div>
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {tplForm.stages.map((st, sIdx) => (
                  <div key={sIdx} className="rounded-lg border border-line bg-canvas p-3">
                    <div className="flex items-center gap-2">
                      <input
                        className={field}
                        value={st.name}
                        onChange={(e) =>
                          setTplForm((p) => ({
                            ...p,
                            stages: p.stages.map((item, i) =>
                              i === sIdx ? { ...item, name: e.target.value } : item,
                            ),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className={ghost}
                        onClick={() =>
                          setTplForm((p) => ({
                            ...p,
                            stages: p.stages.map((item, i) =>
                              i === sIdx
                                ? {
                                    ...item,
                                    tasks: [
                                      ...item.tasks,
                                      {
                                        title: 'New checklist task',
                                        responsible_role: 'HR Staff',
                                        default_due_offset_days: 0,
                                        is_required: true,
                                        requires_document: false,
                                        document_category: '',
                                      },
                                    ],
                                  }
                                : item,
                            ),
                          }))
                        }
                      >
                        <Icon name="plus" size={13} /> Task
                      </button>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {st.tasks.map((t, tIdx) => (
                        <div key={tIdx} className="flex flex-wrap items-center gap-1.5">
                          <input
                            className={`${field} flex-1 min-w-[160px]`}
                            value={t.title}
                            onChange={(e) =>
                              setTplForm((p) => ({
                                ...p,
                                stages: p.stages.map((item, i) =>
                                  i === sIdx
                                    ? {
                                        ...item,
                                        tasks: item.tasks.map((tk, j) =>
                                          j === tIdx ? { ...tk, title: e.target.value } : tk,
                                        ),
                                      }
                                    : item,
                                ),
                              }))
                            }
                          />
                          <select
                            className={`${filterField} text-xs`}
                            value={t.responsible_role}
                            onChange={(e) =>
                              setTplForm((p) => ({
                                ...p,
                                stages: p.stages.map((item, i) =>
                                  i === sIdx
                                    ? {
                                        ...item,
                                        tasks: item.tasks.map((tk, j) =>
                                          j === tIdx ? { ...tk, responsible_role: e.target.value } : tk,
                                        ),
                                      }
                                    : item,
                                ),
                              }))
                            }
                          >
                            {['HR Admin', 'HR Staff', 'Department Manager', 'Employee'].map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="inline-grid size-8 place-items-center rounded text-brand-deep hover:bg-brand-soft"
                            aria-label="Remove task"
                            onClick={() =>
                              setTplForm((p) => ({
                                ...p,
                                stages: p.stages.map((item, i) =>
                                  i === sIdx
                                    ? { ...item, tasks: item.tasks.filter((_, j) => j !== tIdx) }
                                    : item,
                                ),
                              }))
                            }
                          >
                            <Icon name="trash" size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {formError && (
              <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-2.5 text-sm text-brand-deep">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setTplModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Template'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
