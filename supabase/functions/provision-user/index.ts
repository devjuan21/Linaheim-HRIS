// supabase/functions/provision-user/index.ts
// Privileged Edge Function for direct Super Admin / HR Admin account creation, editing, and status management.
// Verifies caller JWT and role server-side before using SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PRIVILEGED_ROLES = [
  'super_admin',
  'group_hr_director',
  'affiliate_hr_admin',
  'hr_admin',
  'payroll_admin',
  'payroll_officer',
]

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ code: 'METHOD_NOT_ALLOWED', error: 'Only POST requests are supported.' }, 405)
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      console.error('provision-user: missing required Supabase environment variables')
      return jsonResponse(
        { code: 'SERVER_MISCONFIGURED', error: 'Edge Function environment variables are not configured.' },
        500,
      )
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ code: 'UNAUTHORIZED', error: 'Missing or invalid Authorization header.' }, 401)
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser()

    if (callerError || !caller) {
      return jsonResponse({ code: 'INVALID_SESSION', error: 'Your session is invalid or expired. Sign in again.' }, 401)
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('status')
      .eq('id', caller.id)
      .maybeSingle()

    if (callerProfile?.status && callerProfile.status !== 'Active') {
      return jsonResponse({ code: 'ACCOUNT_INACTIVE', error: 'Your administrator account is not active.' }, 403)
    }

    const { data: callerRoles } = await adminClient
      .from('user_roles')
      .select('roles(slug)')
      .eq('user_id', caller.id)
      .eq('is_active', true)

    const slugs = (callerRoles || []).map((r: { roles: { slug: string } | null }) => r.roles?.slug)
    const isSuperAdmin = slugs.includes('super_admin')
    const isHrAdmin = slugs.includes('hr_admin') || slugs.includes('group_hr_director')

    if (!isSuperAdmin && !isHrAdmin) {
      return jsonResponse(
        { code: 'FORBIDDEN', error: 'Forbidden: Super Admin or HR Admin privileges required.' },
        403,
      )
    }

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return jsonResponse({ code: 'INVALID_PAYLOAD', error: 'Request body must be valid JSON.' }, 400)
    }

    const action = String(body.action || 'create')

    // 1. DIRECT ACCOUNT CREATION
    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase()
      const fullName = String(body.fullName || '').trim()
      const roleSlug = String(body.roleSlug || '').trim()
      const password = String(body.password || '')
      const confirmPassword = body.confirmPassword !== undefined ? String(body.confirmPassword) : password
      const employeeId = body.employeeId ? String(body.employeeId).trim() : null
      const status = body.status === 'Inactive' ? 'Inactive' : 'Active'
      const phone = body.phone ? String(body.phone).trim() : null

      if (!email || !fullName || !roleSlug || !password) {
        return jsonResponse(
          { code: 'INVALID_PAYLOAD', error: 'Full name, work email, role, and password are required.' },
          400,
        )
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ code: 'INVALID_EMAIL', error: 'Enter a valid work email address.' }, 400)
      }
      if (password.length < 8) {
        return jsonResponse({ code: 'WEAK_PASSWORD', error: 'Password must be at least 8 characters long.' }, 400)
      }
      if (password !== confirmPassword) {
        return jsonResponse({ code: 'PASSWORD_MISMATCH', error: 'Passwords do not match.' }, 400)
      }
      if (PRIVILEGED_ROLES.includes(roleSlug) && !isSuperAdmin) {
        return jsonResponse(
          { code: 'FORBIDDEN_ROLE', error: 'Only Super Admin can assign privileged roles.' },
          403,
        )
      }

      // Check duplicate email in profiles
      const { data: existingProfile } = await adminClient
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .maybeSingle()

      if (existingProfile) {
        return jsonResponse(
          { code: 'DUPLICATE_EMAIL', error: 'An account with this email address already exists.' },
          409,
        )
      }

      // Check duplicate employee link
      if (employeeId) {
        const { data: empRow, error: empErr } = await adminClient
          .from('employees')
          .select('id, profile_id, full_name')
          .eq('id', employeeId)
          .single()

        if (empErr || !empRow) {
          return jsonResponse({ code: 'EMPLOYEE_NOT_FOUND', error: 'Selected employee record not found.' }, 404)
        }
        if (empRow.profile_id) {
          return jsonResponse(
            {
              code: 'EMPLOYEE_ALREADY_LINKED',
              error: `Employee "${empRow.full_name}" is already linked to another user account.`,
            },
            409,
          )
        }
      }

      const { data: roleRow } = await adminClient
        .from('roles')
        .select('id, name')
        .eq('slug', roleSlug)
        .maybeSingle()

      if (!roleRow) {
        return jsonResponse({ code: 'INVALID_ROLE', error: `Invalid role "${roleSlug}".` }, 400)
      }

      // Create user in Supabase Auth (never store plaintext password in DB or logs)
      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      })

      if (createError || !created.user) {
        const isDup = createError?.message?.toLowerCase().includes('already')
        return jsonResponse(
          {
            code: isDup ? 'DUPLICATE_EMAIL' : 'AUTH_CREATE_FAILED',
            error: createError?.message || 'Failed to create authentication user.',
          },
          isDup ? 409 : 400,
        )
      }

      const newUserId = created.user.id

      // Compensating cleanup if any PostgreSQL step fails so no orphaned Auth user remains
      try {
        const { error: profErr } = await adminClient.from('profiles').upsert({
          id: newUserId,
          email,
          full_name: fullName,
          phone,
          status,
        })
        if (profErr) throw new Error(`Profile creation failed: ${profErr.message}`)

        const { error: deactivateRoleErr } = await adminClient
          .from('user_roles')
          .update({ is_active: false })
          .eq('user_id', newUserId)
        if (deactivateRoleErr) throw new Error(`Role reset failed: ${deactivateRoleErr.message}`)

        const { error: assignRoleErr } = await adminClient.from('user_roles').upsert(
          {
            user_id: newUserId,
            role_id: roleRow.id,
            assigned_by: caller.id,
            is_active: true,
          },
          { onConflict: 'user_id,role_id' },
        )
        if (assignRoleErr) throw new Error(`Role assignment failed: ${assignRoleErr.message}`)

        if (employeeId) {
          const { error: linkErr } = await adminClient
            .from('employees')
            .update({ profile_id: newUserId })
            .eq('id', employeeId)
          if (linkErr) throw new Error(`Employee linking failed: ${linkErr.message}`)
        }
      } catch (dbErr) {
        console.error('provision-user: rolling back Auth user due to DB error:', (dbErr as Error).message)
        await adminClient.auth.admin.deleteUser(newUserId).catch(() => {})
        return jsonResponse(
          { code: 'DB_WRITE_FAILED', error: (dbErr as Error).message },
          500,
        )
      }

      await adminClient.from('audit_logs').insert({
        actor_id: caller.id,
        action: 'INSERT',
        table_name: 'profiles',
        module: 'User Management',
        record_id: newUserId,
        new_data: { email, full_name: fullName, role_slug: roleSlug, status, employee_id: employeeId },
      })

      return jsonResponse({
        userId: newUserId,
        email,
        fullName,
        role: roleRow.name,
        status,
        employeeId,
      })
    }

    // 2. EDIT EXISTING ACCOUNT
    if (action === 'update') {
      const userId = String(body.userId || '').trim()
      const fullName = String(body.fullName || '').trim()
      const email = String(body.email || '').trim().toLowerCase()
      const roleSlug = String(body.roleSlug || '').trim()
      const status = body.status === 'Inactive' ? 'Inactive' : 'Active'
      const employeeId = body.employeeId ? String(body.employeeId).trim() : null
      const phone = body.phone ? String(body.phone).trim() : null
      const password = body.password ? String(body.password) : ''

      if (!userId || !fullName || !email || !roleSlug) {
        return jsonResponse(
          { code: 'INVALID_PAYLOAD', error: 'userId, fullName, email, and roleSlug are required.' },
          400,
        )
      }

      if (userId === caller.id && status === 'Inactive') {
        return jsonResponse({ code: 'SELF_DEACTIVATE', error: 'You cannot deactivate your own account.' }, 400)
      }

      const { data: roleRow } = await adminClient
        .from('roles')
        .select('id, is_privileged')
        .eq('slug', roleSlug)
        .maybeSingle()
      if (!roleRow) return jsonResponse({ code: 'INVALID_ROLE', error: `Invalid role "${roleSlug}".` }, 400)

      if ((PRIVILEGED_ROLES.includes(roleSlug) || roleRow.is_privileged) && !isSuperAdmin) {
        return jsonResponse(
          { code: 'FORBIDDEN_ROLE', error: 'Only Super Admin can assign privileged roles.' },
          403,
        )
      }

      if (employeeId) {
        const { data: empRow } = await adminClient
          .from('employees')
          .select('id, profile_id, full_name')
          .eq('id', employeeId)
          .maybeSingle()
        if (!empRow) return jsonResponse({ code: 'EMPLOYEE_NOT_FOUND', error: 'Selected employee not found.' }, 404)
        if (empRow.profile_id && empRow.profile_id !== userId) {
          return jsonResponse(
            {
              code: 'EMPLOYEE_ALREADY_LINKED',
              error: `Employee "${empRow.full_name}" is already linked to another user account.`,
            },
            409,
          )
        }
      }

      const authUpdate: Record<string, unknown> = {
        email,
        email_confirm: true,
        user_metadata: { full_name: fullName },
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      }
      if (password.length > 0) {
        if (password.length < 8) {
          return jsonResponse({ code: 'WEAK_PASSWORD', error: 'New password must be at least 8 characters.' }, 400)
        }
        authUpdate.password = password
      }

      const { error: authErr } = await adminClient.auth.admin.updateUserById(userId, authUpdate)
      if (authErr) return jsonResponse({ code: 'AUTH_UPDATE_FAILED', error: authErr.message }, 400)

      const { error: profErr } = await adminClient
        .from('profiles')
        .update({ full_name: fullName, email, phone, status, updated_at: new Date().toISOString() })
        .eq('id', userId)
      if (profErr) return jsonResponse({ code: 'DB_WRITE_FAILED', error: profErr.message }, 500)

      if (userId !== caller.id) {
        await adminClient.from('user_roles').update({ is_active: false }).eq('user_id', userId)
        const { error: roleErr } = await adminClient.from('user_roles').upsert(
          { user_id: userId, role_id: roleRow.id, assigned_by: caller.id, is_active: true },
          { onConflict: 'user_id,role_id' },
        )
        if (roleErr) return jsonResponse({ code: 'ROLE_ASSIGN_FAILED', error: roleErr.message }, 500)
      }

      await adminClient.from('employees').update({ profile_id: null }).eq('profile_id', userId)
      if (employeeId) {
        await adminClient.from('employees').update({ profile_id: userId }).eq('id', employeeId)
      }

      if (status === 'Inactive') {
        await adminClient.from('user_sessions').update({ is_revoked: true }).eq('user_id', userId)
      }

      await adminClient.from('audit_logs').insert({
        actor_id: caller.id,
        action: 'UPDATE',
        table_name: 'profiles',
        module: 'User Management',
        record_id: userId,
        new_data: { email, full_name: fullName, role_slug: roleSlug, status, employee_id: employeeId },
      })

      return jsonResponse({ userId, email, fullName, status })
    }

    // 3. ACTIVATE / DEACTIVATE STATUS SYNC
    if (action === 'set_status') {
      const userId = String(body.userId || '').trim()
      const status = String(body.status || '')
      if (!userId || !['Active', 'Inactive'].includes(status)) {
        return jsonResponse({ code: 'INVALID_PAYLOAD', error: 'userId and valid status required.' }, 400)
      }
      if (userId === caller.id) {
        return jsonResponse({ code: 'SELF_DEACTIVATE', error: 'You cannot change your own account status.' }, 400)
      }

      const { error: banErr } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      })
      if (banErr) return jsonResponse({ code: 'AUTH_UPDATE_FAILED', error: banErr.message }, 400)

      await adminClient
        .from('profiles')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', userId)

      if (status === 'Inactive') {
        await adminClient.from('user_sessions').update({ is_revoked: true }).eq('user_id', userId)
      }

      return jsonResponse({ userId, status })
    }

    return jsonResponse({ code: 'UNSUPPORTED_ACTION', error: `Unsupported action: ${action}` }, 400)
  } catch (err) {
    console.error('provision-user: unexpected error:', (err as Error).message)
    return jsonResponse({ code: 'INTERNAL_ERROR', error: 'Unexpected server error while processing account request.' }, 500)
  }
})
