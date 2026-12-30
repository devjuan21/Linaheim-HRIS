// supabase/functions/provision-user/index.ts
// Privileged Edge Function for creating employee-linked accounts via inviteUserByEmail.
// Verifies caller JWT and role server-side before using SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Verify caller identity using their JWT
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser()

    if (callerError || !caller) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey)

    // Verify caller roles server-side
    const { data: callerRoles } = await adminClient
      .from('user_roles')
      .select('roles(slug)')
      .eq('user_id', caller.id)
      .eq('is_active', true)

    const slugs = (callerRoles || []).map((r: { roles: { slug: string } | null }) => r.roles?.slug)
    const isSuperAdmin = slugs.includes('super_admin')
    const isHrAdmin = slugs.includes('hr_admin')

    if (!isSuperAdmin && !isHrAdmin) {
      return new Response(JSON.stringify({ error: 'Forbidden: insufficient privileges' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { email, fullName, roleSlug, employeeId, redirectTo } = await req.json()

    if (!email || !fullName || !roleSlug) {
      return new Response(JSON.stringify({ error: 'email, fullName, and roleSlug are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const privilegedRoles = ['super_admin', 'hr_admin', 'payroll_admin']
    if (privilegedRoles.includes(roleSlug) && !isSuperAdmin) {
      return new Response(
        JSON.stringify({ error: 'Only Super Admin can provision privileged roles' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // Invite user via Supabase Auth Admin API (no default/known password)
    const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      {
        data: { full_name: fullName },
        redirectTo,
      },
    )

    if (inviteError || !invited.user) {
      return new Response(JSON.stringify({ error: inviteError?.message || 'Invite failed' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Assign requested role
    const { data: roleRow } = await adminClient
      .from('roles')
      .select('id')
      .eq('slug', roleSlug)
      .single()

    if (roleRow) {
      await adminClient.from('user_roles').update({ is_active: false }).eq('user_id', invited.user.id)
      await adminClient.from('user_roles').upsert({
        user_id: invited.user.id,
        role_id: roleRow.id,
        assigned_by: caller.id,
        is_active: true,
      })
    }

    // Link to employee record if provided
    if (employeeId) {
      await adminClient
        .from('employees')
        .update({ profile_id: invited.user.id })
        .eq('id', employeeId)
    }

    await adminClient.from('audit_logs').insert({
      actor_id: caller.id,
      action: 'INSERT',
      table_name: 'profiles',
      record_id: invited.user.id,
      new_data: { email, role_slug: roleSlug, employee_id: employeeId || null },
    })

    return new Response(JSON.stringify({ userId: invited.user.id, email }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
