import { requireSupabase, supabase } from '../lib/supabase'
import type { AuthUserContext, Role } from '../types/hris'

export async function signInWithPassword(email: string, password: string) {
  const client = requireSupabase()
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function requestPasswordReset(email: string) {
  const client = requireSupabase()
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })
  if (error) throw error
}

export async function updateAccountPassword(newPassword: string) {
  const client = requireSupabase()
  const { error } = await client.auth.updateUser({ password: newPassword })
  if (error) throw error
}

export async function signOutUser() {
  if (!supabase) return
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function fetchCurrentUserContext(): Promise<AuthUserContext | null> {
  if (!supabase) return null
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession()
  if (sessionError) throw sessionError
  if (!session?.user) return null

  const userId = session.user.id
  await supabase.rpc('ensure_current_user_profile')
  const [{ data: profile }, { data: userRoles }, { data: employee }] = await Promise.all([
    supabase.from('profiles').select('full_name, email, status').eq('id', userId).maybeSingle(),
    supabase
      .from('user_roles')
      .select('roles(name)')
      .eq('user_id', userId)
      .eq('is_active', true),
    supabase
      .from('employees')
      .select('id, department_id')
      .eq('profile_id', userId)
      .maybeSingle(),
  ])

  if (profile?.status && profile.status !== 'Active') {
    await supabase.auth.signOut()
    throw new Error(`Your account is ${profile.status.toLowerCase()}. Contact an administrator.`)
  }

  const rolePriority: Role[] = [
    'Super Admin',
    'Group HR Director',
    'Affiliate HR Admin',
    'HR Admin',
    'Payroll Officer',
    'Payroll Admin',
    'HR Staff',
    'Department Manager',
    'Supervisor',
    'Employee',
  ]
  const assignedNames = (userRoles || [])
    .map((ur) => {
      const r = ur.roles as { name?: string } | { name?: string }[] | null
      return Array.isArray(r) ? r[0]?.name : r?.name
    })
    .filter((n): n is Role => Boolean(n))

  const resolvedRole = rolePriority.find((r) => assignedNames.includes(r)) || 'Employee'

  return {
    userId,
    email: profile?.email || session.user.email || '',
    fullName: profile?.full_name || session.user.email?.split('@')[0] || 'User',
    role: resolvedRole,
    employeeId: employee?.id || null,
    departmentId: employee?.department_id || null,
  }
}

export function defaultRouteForRole(role: Role): string {
  switch (role) {
    case 'Payroll Admin':
    case 'Payroll Officer':
      return '/payroll'
    default:
      return '/dashboard'
  }
}
