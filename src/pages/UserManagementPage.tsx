import { useEffect, useState, type FormEvent } from 'react'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'
import { SectionTitle } from '../components/ui/SectionTitle'
import { card, danger, field, ghost, primary, secondary } from '../components/ui/styles'
import { requestPasswordReset } from '../services/authService'
import {
  assignUserRole,
  fetchRolesAndPermissions,
  provisionEmployeeAccount,
  updateAccountStatus,
  updateUserProfile,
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
  const [rolesList, setRolesList] = useState<RoleRow[]>([])
  const [rolePerms, setRolePerms] = useState<Record<string, string[]>>({})
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editProfileUser, setEditProfileUser] = useState<Row | null>(null)
  const [editProfileName, setEditProfileName] = useState('')
  const [roleModalUser, setRoleModalUser] = useState<Row | null>(null)
  const [selectedRoleSlug, setSelectedRoleSlug] = useState('employee')
  const [inviteForm, setInviteForm] = useState({
    employeeId: '',
    fullName: '',
    email: '',
    roleSlug: 'employee',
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
      !query ||
      `${a.name} ${a.email} ${a.role} ${a.status}`.toLowerCase().includes(query.toLowerCase()),
  )

  const assignableRoles = rolesList.filter((r) => isSuperAdmin || !r.is_privileged)

  async function handleProvision(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await provisionEmployeeAccount({
        email: inviteForm.email.trim(),
        fullName: inviteForm.fullName.trim(),
        roleSlug: inviteForm.roleSlug,
        employeeId: inviteForm.employeeId || undefined,
      })
      setInviteOpen(false)
      setInviteForm({ employeeId: '', fullName: '', email: '', roleSlug: 'employee' })
      say('Invitation sent and employee account provisioned.')
      await onRefresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to provision account.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRoleChange(e: FormEvent) {
    e.preventDefault()
    if (!roleModalUser) return
    setError('')
    setSubmitting(true)
    try {
      await assignUserRole(roleModalUser.id, selectedRoleSlug)
      setRoleModalUser(null)
      say('User role updated.')
      await onRefresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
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

        <button
          type="button"
          className={primary}
          onClick={() => {
            setError('')
            setInviteOpen(true)
          }}
        >
          <Icon name="plus" size={16} /> Provision user account
        </button>
      </div>

      {tab === 'accounts' ? (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <label className="flex h-11 w-full max-w-72 items-center gap-2 rounded-lg border border-line px-3">
              <Icon name="search" size={16} className="text-muted" />
              <input
                type="search"
                className="min-w-0 flex-1 bg-transparent outline-none"
                placeholder="Search accounts or roles..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>

          {!filtered.length ? (
            <Empty />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-canvas text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Account</th>
                    <th className="px-4 py-3 font-semibold">Email</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((acc) => {
                    const isSelf = acc.id === currentUserId
                    return (
                      <tr key={acc.id} className="hover:bg-canvas">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={acc.name} small />
                            <div>
                              <strong className="text-ink">{acc.name}</strong>
                              {isSelf && <span className="ml-2 text-xs text-muted">(You)</span>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-muted">{acc.email}</td>
                        <td className="px-4 py-2.5 font-medium text-ink">{acc.role}</td>
                        <td className="px-4 py-2.5">
                          <Badge value={acc.status} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              className={ghost}
                              onClick={() => {
                                setEditProfileUser(acc)
                                setEditProfileName(acc.name)
                              }}
                            >
                              Edit profile
                            </button>
                            <button
                              type="button"
                              className={ghost}
                              disabled={isSelf}
                              title={isSelf ? 'Cannot modify your own role' : 'Change role'}
                              onClick={() => {
                                const matched = rolesList.find((r) => r.name === acc.role)
                                setSelectedRoleSlug(matched?.slug || 'employee')
                                setError('')
                                setRoleModalUser(acc)
                              }}
                            >
                              Change role
                            </button>
                            <button
                              type="button"
                              className={ghost}
                              onClick={async () => {
                                try {
                                  await requestPasswordReset(acc.email)
                                  say(`Password reset email sent to ${acc.email}.`)
                                } catch (err) {
                                  say(err instanceof Error ? err.message : 'Reset failed.')
                                }
                              }}
                            >
                              Reset access
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                className={acc.status === 'Active' ? danger : secondary}
                                onClick={async () => {
                                  try {
                                    await updateAccountStatus(
                                      acc.id,
                                      acc.status === 'Active' ? 'Inactive' : 'Active',
                                    )
                                    say('Account status updated.')
                                    await onRefresh()
                                  } catch (err) {
                                    say(err instanceof Error ? err.message : 'Action failed.')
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

      {inviteOpen && (
        <Modal title="Provision employee account" close={() => setInviteOpen(false)}>
          <form className="space-y-4" onSubmit={handleProvision}>
            <SectionTitle
              title="Invite & link user"
              subtitle="Sends a secure Supabase Auth invitation email. No default passwords are created."
            />
            <label className="block space-y-1.5 font-semibold">
              Link to employee record (optional)
              <select
                className={field}
                value={inviteForm.employeeId}
                onChange={(e) => {
                  const emp = employees.find((x) => x.id === e.target.value)
                  setInviteForm((prev) => ({
                    ...prev,
                    employeeId: e.target.value,
                    fullName: emp ? emp.name : prev.fullName,
                    email: emp ? emp.email : prev.email,
                  }))
                }}
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.employee_number || e.email})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 font-semibold">
              Full name
              <input
                className={field}
                required
                value={inviteForm.fullName}
                onChange={(e) => setInviteForm((p) => ({ ...p, fullName: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Work email
              <input
                type="email"
                className={field}
                required
                value={inviteForm.email}
                onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Initial role
              <select
                className={field}
                value={inviteForm.roleSlug}
                onChange={(e) => setInviteForm((p) => ({ ...p, roleSlug: e.target.value }))}
              >
                {assignableRoles.map((r) => (
                  <option key={r.id} value={r.slug}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>

            {error && (
              <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-deep">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setInviteOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Provisioning...' : 'Send invitation'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editProfileUser && (
        <Modal title={`Edit profile · ${editProfileUser.email}`} close={() => setEditProfileUser(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                await updateUserProfile(editProfileUser.id, editProfileName)
                setEditProfileUser(null)
                say('User profile updated.')
                await onRefresh()
              } catch (err) {
                say(err instanceof Error ? err.message : 'Unable to update profile.')
              }
            }}
          >
            <label className="block space-y-1.5 font-semibold">
              Full name
              <input
                className={field}
                required
                value={editProfileName}
                onChange={(e) => setEditProfileName(e.target.value)}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setEditProfileUser(null)}>
                Cancel
              </button>
              <button type="submit" className={primary}>
                Save profile
              </button>
            </div>
          </form>
        </Modal>
      )}

      {roleModalUser && (
        <Modal title={`Assign role · ${roleModalUser.name}`} close={() => setRoleModalUser(null)}>
          <form className="space-y-4" onSubmit={handleRoleChange}>
            <label className="block space-y-1.5 font-semibold">
              Assigned role
              <select
                className={field}
                value={selectedRoleSlug}
                onChange={(e) => setSelectedRoleSlug(e.target.value)}
              >
                {assignableRoles.map((r) => (
                  <option key={r.id} value={r.slug}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-deep">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setRoleModalUser(null)}>
                Cancel
              </button>
              <button type="submit" className={primary} disabled={submitting}>
                {submitting ? 'Saving...' : 'Update role'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
