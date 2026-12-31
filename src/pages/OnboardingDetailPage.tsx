import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import { card, danger, field, filterField, ghost, primary, secondary } from '../components/ui/styles'
import { dateLabel } from '../data/hrisSchema'
import {
  convertPreboardingToEmployee,
  deleteOnboardingTask,
  fetchOnboardingDetail,
  getOnboardingDocumentSignedUrl,
  reorderOnboardingTasks,
  requestOnboardingDocument,
  reviewOnboardingDocument,
  saveOnboardingTask,
  transitionOnboardingStatus,
  updateOnboardingTaskStatus,
  uploadOnboardingDocumentFile,
  type OnboardingActivityRow,
  type OnboardingApprovalRow,
  type OnboardingDocumentRow,
  type OnboardingStageRow,
  type OnboardingStatus,
  type OnboardingSummaryRow,
  type OnboardingTaskRow,
  type OnboardingTaskStatus,
} from '../services/onboardingService'
import type { Role, Row } from '../types/hris'

export function OnboardingDetailPage({
  role,
  accounts,
  say,
}: {
  role: Role
  accounts: Row[]
  say: (msg: string) => void
}) {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [record, setRecord] = useState<OnboardingSummaryRow | null>(null)
  const [stages, setStages] = useState<OnboardingStageRow[]>([])
  const [tasks, setTasks] = useState<OnboardingTaskRow[]>([])
  const [documents, setDocuments] = useState<OnboardingDocumentRow[]>([])
  const [approvals, setApprovals] = useState<OnboardingApprovalRow[]>([])
  const [activities, setActivities] = useState<OnboardingActivityRow[]>([])
  const [tab, setTab] = useState<'checklist' | 'documents' | 'activity'>('checklist')

  // Task Modal
  const [taskModal, setTaskModal] = useState<{
    stageId: string
    editing?: OnboardingTaskRow
  } | null>(null)
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    responsible_role: 'HR Staff',
    assigned_to: '',
    due_date: '',
    is_required: true,
    requires_document: false,
  })

  // Task Review / Status Modal
  const [activeTask, setActiveTask] = useState<OnboardingTaskRow | null>(null)
  const [taskStatusDraft, setTaskStatusDraft] = useState<OnboardingTaskStatus>('Pending')
  const [taskCommentDraft, setTaskCommentDraft] = useState('')

  // Document Request Modal
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [docForm, setDocForm] = useState({
    document_name: '',
    category: 'Employment Requirement',
    is_required: true,
  })

  // Document Review Modal
  const [reviewDoc, setReviewDoc] = useState<OnboardingDocumentRow | null>(null)
  const [docReviewComments, setDocReviewComments] = useState('')

  // Status Transition Modal
  const [statusModal, setStatusModal] = useState<OnboardingStatus | null>(null)
  const [statusRemarks, setStatusRemarks] = useState('')
  const [busy, setBusy] = useState(false)

  const canManage = ['Super Admin', 'Group HR Director', 'HR Admin', 'Affiliate HR Admin', 'HR Staff'].includes(role)
  const canApprove = ['Super Admin', 'Group HR Director', 'HR Admin', 'Affiliate HR Admin'].includes(role)

  const loadDetail = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const res = await fetchOnboardingDetail(id)
      setRecord(res.record)
      setStages(res.stages)
      setTasks(res.tasks)
      setDocuments(res.documents)
      setApprovals(res.approvals)
      setActivities(res.activities)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load onboarding details.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadDetail()
  }, [loadDetail])

  if (loading) {
    return (
      <section className={`${card} p-6 text-sm text-muted`}>
        Loading onboarding profile...
      </section>
    )
  }

  if (error || !record) {
    return (
      <section className={`${card} p-6`}>
        <Empty label={error || 'Onboarding record not found'} />
        <div className="mt-4 flex justify-center">
          <button type="button" className={secondary} onClick={() => navigate('/onboarding')}>
            <Icon name="left" size={15} /> Back to Onboarding
          </button>
        </div>
      </section>
    )
  }

  async function handleSaveTask(e: FormEvent) {
    e.preventDefault()
    if (!taskModal || !record) return
    setBusy(true)
    try {
      const stageTasks = tasks.filter((t) => t.stage_id === taskModal.stageId)
      await saveOnboardingTask({
        id: taskModal.editing?.id,
        onboarding_id: record.id,
        stage_id: taskModal.stageId,
        title: taskForm.title,
        description: taskForm.description,
        responsible_role: taskForm.responsible_role,
        assigned_to: taskForm.assigned_to || null,
        due_date: taskForm.due_date || null,
        is_required: taskForm.is_required,
        requires_document: taskForm.requires_document,
        task_order: taskModal.editing?.task_order || stageTasks.length + 1,
      })
      setTaskModal(null)
      say(taskModal.editing ? 'Checklist task updated.' : 'Checklist task added.')
      await loadDetail()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to save task.')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdateTaskStatus(e: FormEvent) {
    e.preventDefault()
    if (!activeTask || !record) return
    setBusy(true)
    try {
      await updateOnboardingTaskStatus(activeTask.id, record.id, taskStatusDraft, taskCommentDraft)
      setActiveTask(null)
      say('Checklist item updated.')
      await loadDetail()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to update task.')
    } finally {
      setBusy(false)
    }
  }

  async function handleMoveTask(stageId: string, taskId: string, direction: -1 | 1) {
    const stageTasks = tasks
      .filter((t) => t.stage_id === stageId)
      .sort((a, b) => a.task_order - b.task_order)
    const idx = stageTasks.findIndex((t) => t.id === taskId)
    const targetIdx = idx + direction
    if (idx < 0 || targetIdx < 0 || targetIdx >= stageTasks.length) return
    const reordered = [...stageTasks]
    const [moved] = reordered.splice(idx, 1)
    reordered.splice(targetIdx, 0, moved)
    try {
      await reorderOnboardingTasks(reordered.map((t) => t.id))
      await loadDetail()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Unable to reorder tasks.')
    }
  }

  async function handleTransitionStatus(e: FormEvent) {
    e.preventDefault()
    if (!statusModal || !record) return
    setBusy(true)
    try {
      await transitionOnboardingStatus(record.id, statusModal, statusRemarks)
      setStatusModal(null)
      setStatusRemarks('')
      say(`Onboarding status updated to ${statusModal}.`)
      await loadDetail()
    } catch (err) {
      say(err instanceof Error ? err.message : 'Status transition failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleConvertToEmployee() {
    if (!record) return
    setBusy(true)
    try {
      const empId = await convertPreboardingToEmployee(record.id)
      say('Official employee record linked.')
      await loadDetail()
      navigate(`/employees/${empId}`)
    } catch (err) {
      say(err instanceof Error ? err.message : 'Conversion failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={secondary} onClick={() => navigate('/onboarding')}>
          <Icon name="left" size={15} /> Back to Onboarding
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && !record.employee_id && record.status !== 'Archived' && (
            <button type="button" className={secondary} disabled={busy} onClick={handleConvertToEmployee}>
              Convert to Employee
            </button>
          )}
          {record.employee_id && (
            <button
              type="button"
              className={secondary}
              onClick={() => navigate(`/employees/${record.employee_id}`)}
            >
              View Employee Profile
            </button>
          )}
          {canManage && record.status === 'Draft' && (
            <button type="button" className={primary} onClick={() => setStatusModal('Not Started')}>
              Activate Onboarding
            </button>
          )}
          {canManage && record.status === 'Not Started' && (
            <button type="button" className={primary} onClick={() => setStatusModal('In Progress')}>
              Start Onboarding
            </button>
          )}
          {canManage && record.status === 'In Progress' && (
            <button type="button" className={primary} onClick={() => setStatusModal('Awaiting Approval')}>
              Submit for Approval
            </button>
          )}
          {canApprove && record.status === 'Awaiting Approval' && (
            <>
              <button type="button" className={secondary} onClick={() => setStatusModal('In Progress')}>
                Return to In Progress
              </button>
              <button type="button" className={primary} onClick={() => setStatusModal('Completed')}>
                Approve &amp; Complete
              </button>
            </>
          )}
        </div>
      </div>

      {/* Profile Summary Header */}
      <section className={`${card} p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={record.hire_name} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-ink">{record.hire_name}</h2>
                <Badge value={record.status} />
                {!record.employee_id && (
                  <span className="rounded border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-muted">
                    Preboarding
                  </span>
                )}
              </div>
              <p className="text-sm text-muted">
                {record.hire_email} · {record.company_name} · {record.department_name} · {record.position_title}
              </p>
            </div>
          </div>

          <div className="min-w-[200px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">Required Progress</span>
              <span className="font-bold tabular-nums text-brand-deep">
                {record.required_tasks_completed}/{record.required_tasks_total} ({record.progress_percent}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-soft">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${record.progress_percent}%` }}
              />
            </div>
            {record.overdue_tasks_count > 0 && (
              <p className="mt-1 text-xs font-medium text-brand-deep">
                {record.overdue_tasks_count} overdue task(s)
              </p>
            )}
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-muted">Hiring Date</dt>
            <dd className="mt-0.5 font-semibold text-ink">{dateLabel(record.hire_date)}</dd>
          </div>
          <div>
            <dt className="text-muted">First Working Day</dt>
            <dd className="mt-0.5 font-semibold text-ink">{dateLabel(record.first_working_day)}</dd>
          </div>
          <div>
            <dt className="text-muted">HR Coordinator</dt>
            <dd className="mt-0.5 font-semibold text-ink">{record.coordinator_name}</dd>
          </div>
          <div>
            <dt className="text-muted">Reporting Manager</dt>
            <dd className="mt-0.5 font-semibold text-ink">{record.manager_name}</dd>
          </div>
        </dl>
      </section>

      {/* Detail Tabs */}
      <div className="inline-flex rounded-lg border border-line bg-surface p-1">
        {(
          [
            ['checklist', `Checklist (${tasks.length})`],
            ['documents', `Documents (${documents.length})`],
            ['activity', `Timeline & Activity (${activities.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
              tab === key ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:text-ink'
            }`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* CHECKLIST TAB */}
      {tab === 'checklist' && (
        <div className="space-y-3.5">
          {!stages.length ? (
            <div className={card}>
              <Empty label="No checklist stages configured" />
            </div>
          ) : (
            stages.map((stage) => {
              const stageTasks = tasks
                .filter((t) => t.stage_id === stage.id)
                .sort((a, b) => a.task_order - b.task_order)
              const completedCount = stageTasks.filter((t) => t.status === 'Completed').length

              return (
                <section key={stage.id} className={`${card} overflow-hidden`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/50 px-4 py-2.5">
                    <div>
                      <h3 className="text-sm font-bold text-ink">{stage.name}</h3>
                      {stage.description && (
                        <p className="text-xs text-muted">{stage.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums text-muted">
                        {completedCount}/{stageTasks.length} completed
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          className={ghost}
                          onClick={() => {
                            setTaskForm({
                              title: '',
                              description: '',
                              responsible_role: 'HR Staff',
                              assigned_to: '',
                              due_date: record.first_working_day,
                              is_required: true,
                              requires_document: false,
                            })
                            setTaskModal({ stageId: stage.id })
                          }}
                        >
                          <Icon name="plus" size={14} /> Add Task
                        </button>
                      )}
                    </div>
                  </div>

                  {!stageTasks.length ? (
                    <p className="px-4 py-4 text-xs text-muted">No tasks in this stage.</p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {stageTasks.map((t, idx) => (
                        <li
                          key={t.id}
                          onClick={() => {
                            setActiveTask(t)
                            setTaskStatusDraft(t.status)
                            setTaskCommentDraft(t.reviewer_comments || '')
                          }}
                          className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-brand-soft/40"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm text-ink">{t.title}</strong>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                  t.is_required
                                    ? 'bg-brand-soft text-brand-deep'
                                    : 'bg-neutral-soft text-muted'
                                }`}
                              >
                                {t.is_required ? 'Required' : 'Optional'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted">
                              Role: {t.responsible_role}
                              {t.assigned_name !== 'Unassigned' ? ` · Assigned: ${t.assigned_name}` : ''}
                              {t.due_date ? ` · Due: ${dateLabel(t.due_date)}` : ''}
                            </p>
                            {t.reviewer_comments && (
                              <p className="mt-1 text-xs text-muted">Note: {t.reviewer_comments}</p>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Badge value={t.status} />
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  className="inline-grid size-7 place-items-center rounded text-muted hover:bg-neutral-soft hover:text-ink disabled:opacity-35"
                                  aria-label="Move task up"
                                  disabled={idx === 0}
                                  onClick={() => void handleMoveTask(stage.id, t.id, -1)}
                                >
                                  <Icon name="left" size={13} className="rotate-90" />
                                </button>
                                <button
                                  type="button"
                                  className="inline-grid size-7 place-items-center rounded text-muted hover:bg-neutral-soft hover:text-ink disabled:opacity-35"
                                  aria-label="Move task down"
                                  disabled={idx === stageTasks.length - 1}
                                  onClick={() => void handleMoveTask(stage.id, t.id, 1)}
                                >
                                  <Icon name="right" size={13} className="rotate-90" />
                                </button>
                                <button
                                  type="button"
                                  className="inline-grid size-7 place-items-center rounded text-muted hover:bg-neutral-soft hover:text-ink"
                                  aria-label="Edit task"
                                  onClick={() => {
                                    setTaskForm({
                                      title: t.title,
                                      description: t.description || '',
                                      responsible_role: t.responsible_role,
                                      assigned_to: t.assigned_to || '',
                                      due_date: t.due_date || '',
                                      is_required: t.is_required,
                                      requires_document: t.requires_document,
                                    })
                                    setTaskModal({ stageId: stage.id, editing: t })
                                  }}
                                >
                                  <Icon name="edit" size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="inline-grid size-7 place-items-center rounded text-brand-deep hover:bg-brand-soft"
                                  aria-label="Delete task"
                                  onClick={async () => {
                                    try {
                                      await deleteOnboardingTask(t.id)
                                      say('Task removed.')
                                      await loadDetail()
                                    } catch (err) {
                                      say(err instanceof Error ? err.message : 'Unable to delete task.')
                                    }
                                  }}
                                >
                                  <Icon name="trash" size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )
            })
          )}
        </div>
      )}

      {/* DOCUMENTS TAB */}
      {tab === 'documents' && (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/40 px-4 py-2.5">
            <strong className="text-sm text-ink">Onboarding Documents (Private Storage)</strong>
            {canManage && (
              <button type="button" className={primary} onClick={() => setDocModalOpen(true)}>
                <Icon name="plus" size={15} /> Request Document
              </button>
            )}
          </div>

          {!documents.length ? (
            <Empty label="No documents requested yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-line bg-canvas text-xs text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Document</th>
                    <th className="px-4 py-2.5 font-semibold">Category</th>
                    <th className="px-4 py-2.5 font-semibold">Requirement</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Comments</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-canvas/70">
                      <td className="px-4 py-2.5 font-semibold text-ink">{doc.document_name}</td>
                      <td className="px-4 py-2.5 text-muted">{doc.category}</td>
                      <td className="px-4 py-2.5 text-xs text-muted">
                        {doc.is_required ? 'Required' : 'Optional'}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge value={doc.submission_status} />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted">
                        {doc.reviewer_comments || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2 text-xs font-medium text-ink hover:bg-canvas">
                            Upload
                            <input
                              type="file"
                              className="sr-only"
                              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                              onChange={async (e) => {
                                const file = e.target.files?.[0]
                                if (!file) return
                                try {
                                  await uploadOnboardingDocumentFile(doc.id, record.id, file)
                                  say(`Uploaded "${file.name}".`)
                                  await loadDetail()
                                } catch (err) {
                                  say(err instanceof Error ? err.message : 'Upload failed.')
                                }
                              }}
                            />
                          </label>
                          {doc.storage_path && (
                            <button
                              type="button"
                              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-brand-deep hover:bg-brand-soft"
                              onClick={async () => {
                                try {
                                  const url = await getOnboardingDocumentSignedUrl(doc.storage_path!)
                                  window.open(url, '_blank', 'noopener,noreferrer')
                                } catch (err) {
                                  say(err instanceof Error ? err.message : 'Unable to open file.')
                                }
                              }}
                            >
                              View File
                            </button>
                          )}
                          {canManage && doc.submission_status === 'Submitted' && (
                            <button
                              type="button"
                              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-ink hover:bg-neutral-soft"
                              onClick={() => {
                                setReviewDoc(doc)
                                setDocReviewComments(doc.reviewer_comments || '')
                              }}
                            >
                              Review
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
        </section>
      )}

      {/* ACTIVITY & APPROVALS TAB */}
      {tab === 'activity' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={`${card} p-4`}>
            <h3 className="text-sm font-bold text-ink">Approval History</h3>
            {!approvals.length ? (
              <p className="mt-3 text-xs text-muted">No approval decisions recorded yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {approvals.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-ink">{a.decision}</strong>
                      <span className="text-xs text-muted">{dateLabel(a.decided_at.slice(0, 10))}</span>
                    </div>
                    <p className="text-xs text-muted">
                      By {a.approver_name}
                      {a.remarks ? ` · ${a.remarks}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={`${card} p-4`}>
            <h3 className="text-sm font-bold text-ink">Activity Log</h3>
            {!activities.length ? (
              <p className="mt-3 text-xs text-muted">No activity logged yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {activities.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-ink">{a.action}</strong>
                      <span className="text-xs text-muted">{dateLabel(a.created_at.slice(0, 10))}</span>
                    </div>
                    <p className="text-xs text-muted">
                      {a.actor_name}
                      {a.details ? ` · ${a.details}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* ADD / EDIT TASK MODAL */}
      {taskModal && (
        <Modal
          title={taskModal.editing ? 'Edit Checklist Task' : 'Add Checklist Task'}
          close={() => setTaskModal(null)}
        >
          <form className="space-y-3.5" onSubmit={handleSaveTask}>
            <label className="block space-y-1 text-sm font-semibold">
              <span>Task title <span className="text-brand">*</span></span>
              <input
                className={field}
                required
                value={taskForm.title}
                onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
              />
            </label>
            <label className="block space-y-1 text-sm font-semibold">
              <span>Description</span>
              <textarea
                className={`${field} h-20 py-2`}
                value={taskForm.description}
                onChange={(e) => setTaskForm((p) => ({ ...p, description: e.target.value }))}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Responsible role</span>
                <select
                  className={field}
                  value={taskForm.responsible_role}
                  onChange={(e) => setTaskForm((p) => ({ ...p, responsible_role: e.target.value }))}
                >
                  {['HR Admin', 'HR Staff', 'Department Manager', 'Employee'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Assigned person</span>
                <select
                  className={field}
                  value={taskForm.assigned_to}
                  onChange={(e) => setTaskForm((p) => ({ ...p, assigned_to: e.target.value }))}
                >
                  <option value="">Unassigned</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-sm font-semibold">
              <span>Due date</span>
              <input
                type="date"
                className={field}
                value={taskForm.due_date}
                onChange={(e) => setTaskForm((p) => ({ ...p, due_date: e.target.value }))}
              />
            </label>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-brand"
                  checked={taskForm.is_required}
                  onChange={(e) => setTaskForm((p) => ({ ...p, is_required: e.target.checked }))}
                />
                Required for completion
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-brand"
                  checked={taskForm.requires_document}
                  onChange={(e) => setTaskForm((p) => ({ ...p, requires_document: e.target.checked }))}
                />
                Requires document attachment
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setTaskModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={busy}>
                {busy ? 'Saving...' : 'Save Task'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* UPDATE TASK STATUS MODAL */}
      {activeTask && (
        <Modal title={activeTask.title} close={() => setActiveTask(null)}>
          <form className="space-y-3.5" onSubmit={handleUpdateTaskStatus}>
            {activeTask.description && <p className="text-sm text-muted">{activeTask.description}</p>}
            <label className="block space-y-1 text-sm font-semibold">
              <span>Status</span>
              <select
                className={filterField + ' w-full'}
                value={taskStatusDraft}
                onChange={(e) => setTaskStatusDraft(e.target.value as OnboardingTaskStatus)}
              >
                {(['Pending', 'In Progress', 'Completed', 'Rejected'] as OnboardingTaskStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="block space-y-1 text-sm font-semibold">
              <span>Reviewer comments</span>
              <textarea
                className={`${field} h-20 py-2`}
                value={taskCommentDraft}
                onChange={(e) => setTaskCommentDraft(e.target.value)}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setActiveTask(null)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={busy}>
                {busy ? 'Updating...' : 'Update Task'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* REQUEST DOCUMENT MODAL */}
      {docModalOpen && (
        <Modal title="Request Onboarding Document" close={() => setDocModalOpen(false)}>
          <form
            className="space-y-3.5"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try {
                await requestOnboardingDocument({
                  onboarding_id: record.id,
                  ...docForm,
                })
                setDocModalOpen(false)
                setDocForm({ document_name: '', category: 'Employment Requirement', is_required: true })
                say('Document requirement added.')
                await loadDetail()
              } catch (err) {
                say(err instanceof Error ? err.message : 'Unable to add document.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <label className="block space-y-1 text-sm font-semibold">
              <span>Document name <span className="text-brand">*</span></span>
              <input
                className={field}
                required
                value={docForm.document_name}
                onChange={(e) => setDocForm((p) => ({ ...p, document_name: e.target.value }))}
              />
            </label>
            <label className="block space-y-1 text-sm font-semibold">
              <span>Category</span>
              <input
                className={field}
                value={docForm.category}
                onChange={(e) => setDocForm((p) => ({ ...p, category: e.target.value }))}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-brand"
                checked={docForm.is_required}
                onChange={(e) => setDocForm((p) => ({ ...p, is_required: e.target.checked }))}
              />
              Required for onboarding completion
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setDocModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={busy}>
                {busy ? 'Saving...' : 'Request Document'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* REVIEW DOCUMENT MODAL */}
      {reviewDoc && (
        <Modal title={`Review Document · ${reviewDoc.document_name}`} close={() => setReviewDoc(null)}>
          <div className="space-y-3.5">
            <label className="block space-y-1 text-sm font-semibold">
              <span>Reviewer comments</span>
              <textarea
                className={`${field} h-20 py-2`}
                value={docReviewComments}
                onChange={(e) => setDocReviewComments(e.target.value)}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setReviewDoc(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={danger}
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await reviewOnboardingDocument(reviewDoc.id, record.id, 'Rejected', docReviewComments)
                    setReviewDoc(null)
                    say('Document marked as rejected.')
                    await loadDetail()
                  } catch (err) {
                    say(err instanceof Error ? err.message : 'Review failed.')
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Reject
              </button>
              <button
                type="button"
                className={primary}
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await reviewOnboardingDocument(reviewDoc.id, record.id, 'Verified', docReviewComments)
                    setReviewDoc(null)
                    say('Document verified.')
                    await loadDetail()
                  } catch (err) {
                    say(err instanceof Error ? err.message : 'Verification failed.')
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Verify Document
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* LIFECYCLE TRANSITION MODAL */}
      {statusModal && (
        <Modal title={`Transition to ${statusModal}`} close={() => setStatusModal(null)}>
          <form className="space-y-3.5" onSubmit={handleTransitionStatus}>
            <p className="text-sm text-muted">
              Update onboarding status for <strong className="text-ink">{record.hire_name}</strong> from{' '}
              <strong>{record.status}</strong> to <strong>{statusModal}</strong>.
            </p>
            <label className="block space-y-1 text-sm font-semibold">
              <span>Remarks</span>
              <textarea
                className={`${field} h-20 py-2`}
                value={statusRemarks}
                onChange={(e) => setStatusRemarks(e.target.value)}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setStatusModal(null)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={busy}>
                {busy ? 'Updating...' : 'Confirm Status'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
