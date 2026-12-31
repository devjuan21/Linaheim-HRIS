-- 022_sync_missing_profiles_and_user_management_rls.sql
-- Backfill missing profiles/user_roles from auth.users, add safe self-sync RPC, and ensure Super Admin RLS visibility.

-- 1. Backfill any auth.users missing a public.profiles row
INSERT INTO public.profiles (id, email, full_name, status)
SELECT
  u.id,
  LOWER(COALESCE(u.email, u.id::text || '@unknown.local')),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), split_part(COALESCE(u.email, 'User'), '@', 1)),
  'Active'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 2. Ensure every profile has notification_preferences
INSERT INTO public.notification_preferences (user_id)
SELECT p.id FROM public.profiles p
ON CONFLICT (user_id) DO NOTHING;

-- 3. Ensure every profile without an active role gets default 'employee' role
INSERT INTO public.user_roles (user_id, role_id, is_active)
SELECT p.id, r.id, TRUE
FROM public.profiles p
CROSS JOIN LATERAL (SELECT id FROM public.roles WHERE slug = 'employee' LIMIT 1) r
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.id AND ur.is_active = TRUE
)
ON CONFLICT (user_id, role_id) DO UPDATE SET is_active = TRUE;

-- 4. Safe self-profile synchronization RPC (never assigns privileged roles, only creates missing profile for auth.uid())
CREATE OR REPLACE FUNCTION public.ensure_current_user_profile()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_full_name TEXT;
  v_emp_role_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    RETURN;
  END IF;

  SELECT
    LOWER(COALESCE(email, v_uid::text || '@unknown.local')),
    COALESCE(NULLIF(TRIM(raw_user_meta_data->>'full_name'), ''), split_part(COALESCE(email, 'User'), '@', 1))
  INTO v_email, v_full_name
  FROM auth.users
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, status)
  VALUES (v_uid, v_email, v_full_name, 'Active')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT id INTO v_emp_role_id FROM public.roles WHERE slug = 'employee' LIMIT 1;
  IF v_emp_role_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_uid AND is_active = TRUE
  ) THEN
    INSERT INTO public.user_roles (user_id, role_id, is_active)
    VALUES (v_uid, v_emp_role_id, TRUE)
    ON CONFLICT (user_id, role_id) DO NOTHING;
  END IF;
END;
$$;

-- 5. Ensure Super Admin & Group/HR Admins can view all profiles and user_roles across affiliate companies
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin', 'hr_staff', 'payroll_admin', 'payroll_officer'])
  );

DROP POLICY IF EXISTS "user_roles_select" ON public.user_roles;
CREATE POLICY "user_roles_select" ON public.user_roles FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin'])
  );
