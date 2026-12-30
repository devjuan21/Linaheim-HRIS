-- 016_rbac_account_provisioning.sql
-- Secure server-side RBAC role assignment, account status management, employee linking, and permissions matrix

CREATE OR REPLACE FUNCTION public.admin_assign_user_role(
  p_target_user_id UUID,
  p_role_slug TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.roles;
  v_caller_is_super BOOLEAN;
  v_caller_is_hr_admin BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Users cannot change their own role or privilege level';
  END IF;

  v_caller_is_super := public.has_any_role(ARRAY['super_admin']);
  v_caller_is_hr_admin := public.has_any_role(ARRAY['hr_admin']);

  IF NOT (v_caller_is_super OR v_caller_is_hr_admin) THEN
    RAISE EXCEPTION 'Not authorized to assign roles';
  END IF;

  SELECT * INTO v_role FROM public.roles WHERE slug = p_role_slug LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid role: %', p_role_slug;
  END IF;

  IF v_role.is_privileged AND NOT v_caller_is_super THEN
    RAISE EXCEPTION 'Only Super Admin can assign privileged roles';
  END IF;

  UPDATE public.user_roles
  SET is_active = FALSE
  WHERE user_id = p_target_user_id;

  INSERT INTO public.user_roles (user_id, role_id, assigned_by, is_active, assigned_at)
  VALUES (p_target_user_id, v_role.id, auth.uid(), TRUE, NOW())
  ON CONFLICT (user_id, role_id)
  DO UPDATE SET
    is_active = TRUE,
    assigned_by = auth.uid(),
    assigned_at = NOW();

  INSERT INTO public.audit_logs (actor_id, action, table_name, record_id, new_data)
  VALUES (
    auth.uid(),
    'UPDATE',
    'user_roles',
    p_target_user_id,
    jsonb_build_object('assigned_role', v_role.slug, 'assigned_by', auth.uid())
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_account_status(
  p_target_user_id UUID,
  p_status public.account_status
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_is_super BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Users cannot change their own account status';
  END IF;

  IF NOT public.has_any_role(ARRAY['super_admin', 'hr_admin']) THEN
    RAISE EXCEPTION 'Not authorized to manage account status';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = p_target_user_id AND ur.is_active = TRUE AND r.slug = 'super_admin'
  ) INTO v_target_is_super;

  IF v_target_is_super AND NOT public.has_any_role(ARRAY['super_admin']) THEN
    RAISE EXCEPTION 'Only Super Admin can modify a Super Admin account';
  END IF;

  UPDATE public.profiles
  SET status = p_status,
      updated_at = NOW()
  WHERE id = p_target_user_id;

  IF p_status IN ('Inactive', 'Suspended') THEN
    UPDATE public.user_sessions
    SET is_revoked = TRUE
    WHERE user_id = p_target_user_id AND is_revoked = FALSE;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, table_name, record_id, new_data)
  VALUES (
    auth.uid(),
    'UPDATE',
    'profiles',
    p_target_user_id,
    jsonb_build_object('status', p_status)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_link_employee_profile(
  p_employee_id UUID,
  p_profile_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'hr_admin']) THEN
    RAISE EXCEPTION 'Not authorized to link employee accounts';
  END IF;

  UPDATE public.employees
  SET profile_id = p_profile_id,
      updated_at = NOW()
  WHERE id = p_employee_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Employee record not found';
  END IF;
END;
$$;
