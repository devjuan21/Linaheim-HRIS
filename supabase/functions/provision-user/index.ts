// supabase/functions/provision-user/index.ts
// Privileged Edge Function for direct Super Admin / HR Admin account creation, editing, and status management.
// Verifies caller JWT and role server-side before using SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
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

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Missing Authorization header' }, 401)

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser()

    if (callerError || !caller) return jsonResponse({ error: 'Invalid or expired session' }, 401)

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    const { data: callerRoles } = await adminClient
      .from('user_roles')
      .select('roles(slug)')
      .eq('user_id', caller.id)
      .eq('is_active', true)

    const slugs = (callerRoles || []).map((r: { roles: { slug: string } | null }) => r.roles?.slug)
    const isSuperAdmin = slugs.includes('super_admin')
    const isHrAdmin = slugs.includes('hr_admin') || slugs.includes('group_hr_director')

    if (!isSuperAdmin && !isHrAdmin) {
      return jsonResponse({ error: 'Forbidden: insufficient privileges' }, 403)
    }

    const body = await req.json()
    const action = body.action || 'create'

    // 1. DIRECT ACCOUNT CREATION
    if (action === 'create') {
      const { email, fullName, roleSlug, password, employeeId, status = 'Active', phone } = body

      if (!email || !fullName || !roleSlug || !password) {
        return jsonResponse({ error: 'Full name, email, role, and password are required' }, 400)
      }
      if (String(password).length < 8) {
        return jsonResponse({ error: 'Password must be at least 8 characters long' }, 400)
      }
      if (PRIVILEGED_ROLES.includes(roleSlug) && !isSuperAdmin) {
        return jsonResponse({ error: 'Only Super Admin can assign privileged roles' }, 403)
      }

      const normalizedEmail = String(email).trim().toLowerCase()

      // Check duplicate email in profiles
      const { data: existingProfile } = await adminClient
        .from('profiles')
        .select('id')
        .ilike('email', normalizedEmail)
        .maybeSingle()

      if (existingProfile) {
        return jsonResponse({ error: 'An account with this email address already exists' }, 409)
      }

      // Check duplicate employee link
      if (employeeId) {
        const { data: empRow, error: empErr } = await adminClient
          .from('employees')
          .select('id, profile_id, full_name')
          .eq('id', employeeId)
          .single()

        if (empErr || !empRow) return jsonResponse({ error: 'Selected employee record not found' }, 404)
        if (empRow.profile_id) {
          return jsonResponse(
            { error: `Employee "${empRow.full_name}" is already linked to another user account` },
            409,
          )
        }
      }

      const { data: roleRow } = await adminClient
        .from('roles')
        .select('id')
        .eq('slug', roleSlug)
        .single()
      if (!roleRow) return jsonResponse({ error: `Invalid role: ${roleSlug}` }, 400)

      // Create user directly in Supabase Auth (never store plaintext password)
      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: String(password),
        email_confirm: true,
        user_metadata: { full_name: String(fullName).trim() },
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      })

      if (createError || !created.user) {
        return jsonResponse({ error: createError?.message || 'Account creation failed' }, 400)
      }

      const newUserId = created.user.id

      await adminClient.from('profiles').upsert({
        id: newUserId,
        email: normalizedEmail,
        full_name: String(fullName).trim(),
        phone: phone ? String(phone).trim() : null,
        status: status === 'Inactive' ? 'Inactive' : 'Active',
      })

      await adminClient.from('user_roles').update({ is_active: false }).eq('user_id', newUserId)
      await adminClient.from('user_roles').upsert({
        user_id: newUserId,
        role_id: roleRow.id,
        assigned_by: caller.id,
        is_active: true,
      })

      if (employeeId) {
        await adminClient.from('employees').update({ profile_id: newUserId }).eq('id', employeeId)
      }

      await adminClient.from('audit_logs').insert({
        actor_id: caller.id,
        action: 'INSERT',
        table_name: 'profiles',
        module: 'User Management',
        record_id: newUserId,
        new_data: { email: normalizedEmail, role_slug: roleSlug, status, employee_id: employeeId || null },
      })

      return jsonResponse({ userId: newUserId, email: normalizedEmail })
    }

    // 2. EDIT EXISTING ACCOUNT
    if (action === 'update') {
      const { userId, fullName, email, roleSlug, status, employeeId, phone, password } = body

      if (!userId || !fullName || !email || !roleSlug) {
        return jsonResponse({ error: 'userId, fullName, email, and roleSlug are required' }, 400)
      }

      if (userId === caller.id && status === 'Inactive') {
        return jsonResponse({ error: 'You cannot deactivate your own account' }, 400)
      }

      const { data: roleRow } = await adminClient
        .from('roles')
        .select('id, is_privileged')
        .eq('slug', roleSlug)
        .single()
      if (!roleRow) return jsonResponse({ error: `Invalid role: ${roleSlug}` }, 400)

      if ((PRIVILEGED_ROLES.includes(roleSlug) || roleRow.is_privileged) && !isSuperAdmin) {
        return jsonResponse({ error: 'Only Super Admin can assign privileged roles' }, 403)
      }

      // Check employee linkage conflict
      if (employeeId) {
        const { data: empRow } = await adminClient
          .from('employees')
          .select('id, profile_id, full_name')
          .eq('id', employeeId)
          .single()
        if (!empRow) return jsonResponse({ error: 'Selected employee not found' }, 404)
        if (empRow.profile_id && empRow.profile_id !== userId) {
          return jsonResponse(
            { error: `Employee "${empRow.full_name}" is already linked to another user account` },
            409,
          )
        }
      }

      const normalizedEmail = String(email).trim().toLowerCase()
      const authUpdate: Record<string, unknown> = {
        email: normalizedEmail,
        email_confirm: true,
        user_metadata: { full_name: String(fullName).trim() },
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      }
      if (password && String(password).length > 0) {
        if (String(password).length < 8) {
          return jsonResponse({ error: 'New password must be at least 8 characters' }, 400)
        }
        authUpdate.password = String(password)
      }

      const { error: authErr } = await adminClient.auth.admin.updateUserById(userId, authUpdate)
      if (authErr) return jsonResponse({ error: authErr.message }, 400)

      await adminClient
        .from('profiles')
        .update({
          full_name: String(fullName).trim(),
          email: normalizedEmail,
          phone: phone ? String(phone).trim() : null,
          status: status === 'Inactive' ? 'Inactive' : 'Active',
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)

      if (userId !== caller.id) {
        await adminClient.from('user_roles').update({ is_active: false }).eq('user_id', userId)
        await adminClient.from('user_roles').upsert({
          user_id: userId,
          role_id: roleRow.id,
          assigned_by: caller.id,
          is_active: true,
        })
      }

      // Update employee link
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
        new_data: { email: normalizedEmail, full_name: fullName, role_slug: roleSlug, status, employee_id: employeeId || null },
      })

      return jsonResponse({ userId, email: normalizedEmail })
    }

    // 3. ACTIVATE / DEACTIVATE STATUS SYNC
    if (action === 'set_status') {
      const { userId, status } = body
      if (!userId || !['Active', 'Inactive'].includes(status)) {
        return jsonResponse({ error: 'userId and valid status required' }, 400)
      }
      if (userId === caller.id) {
        return jsonResponse({ error: 'You cannot change your own account status' }, 400)
      }

      const { error: banErr } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: status === 'Inactive' ? '876000h' : 'none',
      })
      if (banErr) return jsonResponse({ error: banErr.message }, 400)

      await adminClient
        .from('profiles')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', userId)

      if (status === 'Inactive') {
        await adminClient.from('user_sessions').update({ is_revoked: true }).eq('user_id', userId)
      }

      return jsonResponse({ userId, status })
    }

    return jsonResponse({ error: `Unsupported action: ${action}` }, 400)
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500)
  }
})
