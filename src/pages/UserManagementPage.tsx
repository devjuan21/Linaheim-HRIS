import { useEffect, useState, type FormEvent } from 'react'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import { card, danger, field, filterField, iconButton, primary, secondary } from '../components/ui/styles'
import { dateLabel, rolePages } from '../data/hrisSchema'
import {
  createEmployeeAccount,
  editEmployeeAccount,
  fetchRolesAndPermissions,
  updateAccountStatus,
} from '../services/hrisService'
import type { Role, Row } from '../types/hris'

type RoleRow = {
  id: string
  name: string
  slug: string
  description: string | null
  is_privileged: boolean
}

export function UserManagementPage({
  accounts,
  employees,
  currentUserId,
  currentRole,
  onRefresh,
  say,
}: {
  accounts: Row[]
  employees: Row[]
  currentUserId: string
  currentRole: Role
  onRefresh: () => Promise<void>
  say: (msg: string) => void
}) {
  const [tab, setTab] = useState<'accounts' | 'permissions'>('accounts')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [pageOffset, setPageOffset] = useState(0)
  const PAGE_SIZE = 10
  const [rolesList, setRolesList] = useState<RoleRow[]>([])
  const [rolePerms, setRolePerms] = useState<Record<string, string[]>>({})

  // Create Account Modal State
  const [createOpen, setCreateOpen] = useState(false)
  const [showCreatePwd, setShowCreatePwd] = useState(false)
  const [createForm, setCreateForm] = useState({
    employeeId: '',
    fullName: '',
    email: '',
    phone: '',
    roleSlug: 'employee',
    password: '',
    confirmPassword: '',
    status: 'Active' as 'Active' | 'Inactive',
  })

  // View & Edit Account Modal State
  const [viewUser, setViewUser] = useState<Row | null>(null)
  const [editUser, setEditUser] = useState<Row | null>(null)
  const [showEditPwd, setShowEditPwd] = useState(false)
  const [editForm, setEditForm] = useState({
    userId: '',
    employeeId: '',
    fullName: '',
    email: '',
    phone: '',
    roleSlug: 'employee',
    status: 'Active' as 'Active' | 'Inactive',
    password: '',
    confirmPassword: '',
  })

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const isSuperAdmin = currentRole === 'Super Admin'

  useEffect(() => {
    fetchRolesAndPermissions()
      .then(({ roles, rolePermissions }) => {
        setRolesList(roles)
        const grouped: Record<string, string[]> = {}
        for (const rp of rolePermissions) {
          const perm = Array.isArray(rp.permissions) ? rp.permissions[0] : rp.permissions
          const code = (perm as { code?: string } | null)?.code
          if (code) {
            grouped[rp.role_id] = [...(grouped[rp.role_id] || []), code]
          }
        }
        setRolePerms(grouped)
      })
      .catch(() => {})
  }, [])

  const filtered = accounts.filter(
    (a) =>
      (!statusFilter || a.status === statusFilter) &&
      (!query ||
        `${a.name} ${a.email} ${a.role} ${a.linked_employee} ${a.company} ${a.status}`
          .toLowerCase()
          .includes(query.toLowerCase())),
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safeOffset = Math.min(pageOffset, totalPages - 1)
  const pagedAccounts = filtered.slice(safeOffset * PAGE_SIZE, (safeOffset + 1) * PAGE_SIZE)

  const assignableRoles = rolesList.filter((r) => isSuperAdmin || !r.is_privileged)

  function openCreateModal() {
    setError('')
    setShowCreatePwd(false)
    setCreateForm({
      employeeId: '',
      fullName: '',
      email: '',
      phone: '',
      roleSlug: 'employee',
      password: '',
      confirmPassword: '',
      status: 'Active',
    })
    setCreateOpen(true)
  }

  function openEditModal(acc: Row) {
    setError('')
    setShowEditPwd(false)
    setEditUser(acc)
    setEditForm({
      userId: acc.id,
      employeeId: acc.employee_id || '',
      fullName: acc.name || '',
      email: acc.email || '',
      phone: acc.phone || '',
      roleSlug: acc.role_slug || 'employee',
      status: (acc.status === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive',
      password: '',
      confirmPassword: '',
    })
  }

  async function handleCreateAccount(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (createForm.password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (createForm.password !== createForm.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await createEmployeeAccount({
        email: createForm.email.trim(),
        fullName: createForm.fullName.trim(),
        phone: createForm.phone.trim() || undefined,
        roleSlug: createForm.roleSlug,
        password: createForm.password,
        confirmPassword: createForm.confirmPassword,
        status: createForm.status,
        employeeId: createForm.employeeId || undefined,
      })
      setCreateOpen(false)
      say(`Account created for ${createForm.fullName.trim()}.`)
      await onRefresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleEditAccount(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (editForm.password && editForm.password.length < 8) {
      setError('New password must be at least 8 characters long.')
      return
    }
    if (editForm.password && editForm.password !== editForm.confirmPassword) {
      setError('New passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await editEmployeeAccount({
        userId: editForm.userId,
        fullName: editForm.fullName.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim() || undefined,
        roleSlug: editForm.roleSlug,
        status: editForm.status,
        employeeId: editForm.employeeId || undefined,
        password: editForm.password || undefined,
      })
      setEditUser(null)
      say('Account updated successfully.')
      await onRefresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-line bg-white p-1">
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
              tab === 'accounts' ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:text-ink'
            }`}
            onClick={() => setTab('accounts')}
          >
            User Accounts ({accounts.length})
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
              tab === 'permissions' ? 'bg-brand-soft text-brand-deep' : 'text-muted hover:text-ink'
            }`}
            onClick={() => setTab('permissions')}
          >
            Roles &amp; Permissions
          </button>
        </div>

        <button type="button" className={primary} onClick={openCreateModal}>
          <Icon name="plus" size={16} /> Create Account
        </button>
      </div>

      {tab === 'accounts' ? (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/40 px-3.5 py-2.5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <label className="flex h-9 w-full min-w-[200px] max-w-xs items-center gap-2 rounded-lg border border-line bg-white px-2.5 sm:w-64">
                <Icon name="search" size={15} className="text-muted" />
                <input
                  type="search"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
                  placeholder="Search accounts, emails, or roles..."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPageOffset(0)
                  }}
                />
              </label>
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
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          {!filtered.length ? (
            <Empty />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-line bg-canvas text-xs text-muted">
                  <tr>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Full Name</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Email</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Linked Employee</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Role</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Company</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Account Status</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Created Date</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 font-semibold">Last Sign In</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pagedAccounts.map((acc) => {
                    const isSelf = acc.id === currentUserId
                    return (
                      <tr key={acc.id} className="transition-colors hover:bg-canvas/70">
                        <td className="px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <Avatar name={acc.name} small />
                            <div>
                              <strong className="text-ink">{acc.name}</strong>
                              {isSelf && <span className="ml-1.5 text-xs text-muted">(You)</span>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-2 text-muted">{acc.email}</td>
                        <td className="px-3.5 py-2 text-muted">{acc.linked_employee || '—'}</td>
                        <td className="px-3.5 py-2 font-medium text-ink">{acc.role}</td>
                        <td className="px-3.5 py-2 text-muted">{acc.company || 'All OneLGC'}</td>
                        <td className="px-3.5 py-2">
                          <Badge value={acc.status} />
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-xs text-muted">
                          {acc.created_at ? dateLabel(acc.created_at.slice(0, 10)) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-xs text-muted">
                          {acc.last_login_at ? dateLabel(acc.last_login_at.slice(0, 10)) : 'Never'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2 text-right">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-soft"
                              onClick={() => setViewUser(acc)}
                            >
                              <Icon name="eye" size={13} /> View
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-ink hover:bg-neutral-soft"
                              onClick={() => openEditModal(acc)}
                            >
                              <Icon name="edit" size={13} /> Edit
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium ${
                                  acc.status === 'Active'
                                    ? 'text-brand-deep hover:bg-brand-soft'
                                    : 'text-ink hover:bg-neutral-soft'
                                }`}
                                onClick={async () => {
                                  const nextStatus = acc.status === 'Active' ? 'Inactive' : 'Active'
                                  try {
                                    await updateAccountStatus(acc.id, nextStatus)
                                    say(
                                      nextStatus === 'Active'
                                        ? `Account "${acc.name}" activated.`
                                        : `Account "${acc.name}" deactivated and sessions revoked.`,
                                    )
                                    await onRefresh()
                                  } catch (err) {
                                    say(err instanceof Error ? err.message : 'Status update failed.')
                                  }
                                }}
                              >
                                {acc.status === 'Active' ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-muted">
              <span>
                Showing {safeOffset * PAGE_SIZE + 1}–{Math.min((safeOffset + 1) * PAGE_SIZE, filtered.length)} of{' '}
                {filtered.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous page"
                  className={`${iconButton} border border-control disabled:opacity-45`}
                  disabled={safeOffset === 0}
                  onClick={() => setPageOffset(safeOffset - 1)}
                >
                  <Icon name="left" size={16} />
                </button>
                <span>
                  Page {safeOffset + 1} of {totalPages}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  className={`${iconButton} border border-control disabled:opacity-45`}
                  disabled={safeOffset + 1 >= totalPages}
                  onClick={() => setPageOffset(safeOffset + 1)}
                >
                  <Icon name="right" size={16} />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {rolesList.map((r) => (
            <div key={r.id} className={`${card} p-4`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-ink">{r.name}</h3>
                {r.is_privileged && (
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-deep">
                    Privileged
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-muted">{r.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(rolePerms[r.id] || []).length ? (
                  (rolePerms[r.id] || []).map((code) => (
                    <span
                      key={code}
                      className="rounded border border-line bg-canvas px-2 py-0.5 text-xs text-ink"
                    >
                      {code}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted">Self-service permissions enforced via RLS</span>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* CREATE EMPLOYEE ACCOUNT MODAL */}
      {createOpen && (
        <Modal title="Create Employee Account" close={() => setCreateOpen(false)}>
          <form className="space-y-3.5" onSubmit={handleCreateAccount}>
            <div>
              <h3 className="text-sm font-bold text-ink">Account Information</h3>
              <p className="text-xs text-muted">
                Create a Supabase Authentication user account and assign its HRIS role.
              </p>
            </div>

            <label className="block space-y-1 text-sm font-semibold">
              <span>Link to employee record <span className="font-normal text-muted">(optional)</span></span>
              <select
                className={field}
                value={createForm.employeeId}
                onChange={(e) => {
                  const emp = employees.find((x) => x.id === e.target.value)
                  setCreateForm((prev) => ({
                    ...prev,
                    employeeId: e.target.value,
                    fullName: emp ? emp.name : prev.fullName,
                    email: emp ? emp.email : prev.email,
                    phone: emp ? emp.phone || prev.phone : prev.phone,
                  }))
                }}
              >
                <option value="">No employee link (standalone account)</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id} disabled={Boolean(e.profile_id)}>
                    {e.name} ({e.employee_number || e.email})
                    {e.profile_id ? ' — Already linked' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Full name <span className="text-brand">*</span></span>
                <input
                  className={field}
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm((p) => ({ ...p, fullName: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Work email <span className="text-brand">*</span></span>
                <input
                  type="email"
                  className={field}
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Initial role <span className="text-brand">*</span></span>
                <select
                  className={field}
                  required
                  value={createForm.roleSlug}
                  onChange={(e) => setCreateForm((p) => ({ ...p, roleSlug: e.target.value }))}
                >
                  {assignableRoles.map((r) => (
                    <option key={r.id} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Account status <span className="text-brand">*</span></span>
                <select
                  className={field}
                  value={createForm.status}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, status: e.target.value as 'Active' | 'Inactive' }))
                  }
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Account password <span className="text-brand">*</span></span>
                <div className="relative">
                  <input
                    type={showCreatePwd ? 'text' : 'password'}
                    className={`${field} pr-9`}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={createForm.password}
                    onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                  />
                  <button
                    type="button"
                    aria-label={showCreatePwd ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                    onClick={() => setShowCreatePwd((v) => !v)}
                  >
                    <Icon name={showCreatePwd ? 'eyeOff' : 'eye'} size={15} />
                  </button>
                </div>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Confirm password <span className="text-brand">*</span></span>
                <input
                  type={showCreatePwd ? 'text' : 'password'}
                  className={field}
                  required
                  minLength={8}
                  placeholder="Re-enter password"
                  value={createForm.confirmPassword}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                />
              </label>
            </div>

            {createForm.password && createForm.password.length < 8 && (
              <p className="text-xs text-brand-deep">Password must be at least 8 characters.</p>
            )}
            {createForm.confirmPassword &&
              createForm.password !== createForm.confirmPassword && (
                <p className="text-xs text-brand-deep">Passwords do not match.</p>
              )}

            {error && (
              <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-2.5 text-sm text-brand-deep">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT ACCOUNT MODAL */}
      {editUser && (
        <Modal title={`Edit Account · ${editUser.name}`} close={() => setEditUser(null)}>
          <form className="space-y-3.5" onSubmit={handleEditAccount}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Full name <span className="text-brand">*</span></span>
                <input
                  className={field}
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Work email <span className="text-brand">*</span></span>
                <input
                  type="email"
                  className={field}
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Phone number</span>
                <input
                  type="tel"
                  className={field}
                  value={editForm.phone}
                  onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Linked employee record</span>
                <select
                  className={field}
                  value={editForm.employeeId}
                  onChange={(e) => setEditForm((p) => ({ ...p, employeeId: e.target.value }))}
                >
                  <option value="">No employee link</option>
                  {employees.map((e) => (
                    <option
                      key={e.id}
                      value={e.id}
                      disabled={Boolean(e.profile_id && e.profile_id !== editUser.id)}
                    >
                      {e.name} ({e.employee_number || e.email})
                      {e.profile_id && e.profile_id !== editUser.id ? ' — Linked to another' : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>Assigned role <span className="text-brand">*</span></span>
                <select
                  className={field}
                  disabled={editUser.id === currentUserId}
                  value={editForm.roleSlug}
                  onChange={(e) => setEditForm((p) => ({ ...p, roleSlug: e.target.value }))}
                >
                  {assignableRoles.map((r) => (
                    <option key={r.id} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Account status <span className="text-brand">*</span></span>
                <select
                  className={field}
                  disabled={editUser.id === currentUserId}
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, status: e.target.value as 'Active' | 'Inactive' }))
                  }
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-semibold">
                <span>New password <span className="font-normal text-muted">(optional)</span></span>
                <div className="relative">
                  <input
                    type={showEditPwd ? 'text' : 'password'}
                    className={`${field} pr-9`}
                    minLength={8}
                    placeholder="Leave blank to keep current"
                    value={editForm.password}
                    onChange={(e) => setEditForm((p) => ({ ...p, password: e.target.value }))}
                  />
                  <button
                    type="button"
                    aria-label={showEditPwd ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                    onClick={() => setShowEditPwd((v) => !v)}
                  >
                    <Icon name={showEditPwd ? 'eyeOff' : 'eye'} size={15} />
                  </button>
                </div>
              </label>
              <label className="block space-y-1 text-sm font-semibold">
                <span>Confirm new password</span>
                <input
                  type={showEditPwd ? 'text' : 'password'}
                  className={field}
                  minLength={8}
                  placeholder="Re-enter new password"
                  value={editForm.confirmPassword}
                  onChange={(e) => setEditForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                />
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-2.5 text-sm text-brand-deep">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={secondary} onClick={() => setEditUser(null)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* VIEW ACCOUNT MODAL */}
      {viewUser && (
        <Modal title={`Account Details · ${viewUser.name}`} close={() => setViewUser(null)}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ['Full Name', viewUser.name],
              ['Work Email', viewUser.email],
              ['Phone', viewUser.phone || '—'],
              ['Assigned Role', viewUser.role],
              ['Linked Employee', viewUser.linked_employee || '—'],
              ['Company', viewUser.company || 'All OneLGC'],
              ['Account Status', <Badge key="st" value={viewUser.status} />],
              ['Created Date', viewUser.created_at ? dateLabel(viewUser.created_at.slice(0, 10)) : '—'],
              ['Last Sign In', viewUser.last_login_at ? dateLabel(viewUser.last_login_at.slice(0, 10)) : 'Never'],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-lg bg-canvas p-3">
                <dt className="mb-0.5 text-xs text-muted">{label}</dt>
                <dd className="font-medium text-ink">{val}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">
            <strong className="text-ink">Permitted modules:</strong>{' '}
            {rolePages[viewUser.role as Role]?.join(', ') || 'Self-service'}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondary} onClick={() => setViewUser(null)}>
              Close
            </button>
            <button
              type="button"
              className={primary}
              onClick={() => {
                const target = viewUser
                setViewUser(null)
                openEditModal(target)
              }}
            >
              Edit Account
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
