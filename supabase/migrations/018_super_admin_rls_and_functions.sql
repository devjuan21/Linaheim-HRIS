-- 018_super_admin_rls_and_functions.sql
-- Schema grants, centralized permission check, immutable audit logs, soft-delete/restore,
-- custom role builder RPCs, and RLS policies for new Super Admin tables.

-- 1. Ensure authenticated & service_role have proper PostgreSQL privileges
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO authenticated;

-- 2. Centralized server-side permission & company scope check
CREATE OR REPLACE FUNCTION public.has_permission(
  p_permission_code TEXT,
  p_company_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_any_role(ARRAY['super_admin'])
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions perm ON perm.id = rp.permission_id
      JOIN public.profiles prof ON prof.id = ur.user_id
      WHERE ur.user_id = auth.uid()
        AND ur.is_active = TRUE
        AND prof.status = 'Active'
        AND perm.code = p_permission_code
        AND (
          p_company_id IS NULL
          OR rp.scope_type = 'all_companies'
          OR EXISTS (
            SELECT 1 FROM public.user_company_scopes ucs
            WHERE ucs.user_id = auth.uid() AND ucs.company_id = p_company_id
          )
        )
    );
$$;

-- 3. Make audit_logs strictly immutable (block UPDATE and DELETE for everyone)
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON public.audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 4. Super Admin Custom Role & Permission Builder RPCs
CREATE OR REPLACE FUNCTION public.admin_create_custom_role(
  p_name TEXT,
  p_description TEXT DEFAULT NULL,
  p_permission_codes TEXT[] DEFAULT '{}'::TEXT[],
  p_scope_type TEXT DEFAULT 'all_companies'
)
RETURNS public.roles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.roles;
  v_slug TEXT;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin']) THEN
    RAISE EXCEPTION 'Only Super Admin can create custom roles';
  END IF;

  v_slug := REGEXP_REPLACE(LOWER(TRIM(p_name)), '[^a-z0-9]+', '_', 'g');

  INSERT INTO public.roles (name, slug, description, is_system, is_privileged, is_custom)
  VALUES (TRIM(p_name), v_slug, p_description, FALSE, FALSE, TRUE)
  RETURNING * INTO v_role;

  INSERT INTO public.role_permissions (role_id, permission_id, scope_type)
  SELECT v_role.id, p.id, p_scope_type
  FROM public.permissions p
  WHERE p.code = ANY(p_permission_codes)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.audit_logs (actor_id, action, table_name, module, record_id, new_data)
  VALUES (
    auth.uid(), 'INSERT', 'roles', 'User Management', v_role.id,
    jsonb_build_object('name', v_role.name, 'permissions', p_permission_codes, 'scope_type', p_scope_type)
  );

  RETURN v_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_role_permissions(
  p_role_id UUID,
  p_permission_codes TEXT[],
  p_scope_type TEXT DEFAULT 'all_companies'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.roles;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin']) THEN
    RAISE EXCEPTION 'Only Super Admin can modify role permissions';
  END IF;

  SELECT * INTO v_role FROM public.roles WHERE id = p_role_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role not found';
  END IF;
  IF v_role.slug = 'super_admin' THEN
    RAISE EXCEPTION 'Super Admin always retains all permissions';
  END IF;

  DELETE FROM public.role_permissions WHERE role_id = p_role_id;

  INSERT INTO public.role_permissions (role_id, permission_id, scope_type)
  SELECT p_role_id, p.id, p_scope_type
  FROM public.permissions p
  WHERE p.code = ANY(p_permission_codes)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.audit_logs (actor_id, action, table_name, module, record_id, new_data)
  VALUES (
    auth.uid(), 'UPDATE', 'role_permissions', 'User Management', p_role_id,
    jsonb_build_object('role', v_role.slug, 'permissions', p_permission_codes, 'scope_type', p_scope_type)
  );
END;
$$;

-- 5. Soft-delete / archive & restore with dependency checks and audit trail
CREATE OR REPLACE FUNCTION public.admin_archive_or_restore(
  p_table_name TEXT,
  p_record_id UUID,
  p_archive BOOLEAN,
  p_reason TEXT DEFAULT 'Administrative action'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref_count INTEGER := 0;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'hr_admin']) THEN
    RAISE EXCEPTION 'Not authorized to archive or restore records';
  END IF;

  IF p_table_name = 'companies' THEN
    IF p_archive THEN
      SELECT COUNT(*) INTO v_ref_count FROM public.employees WHERE company_id = p_record_id AND employment_status <> 'Archived';
      IF v_ref_count > 0 THEN
        RAISE EXCEPTION 'Cannot archive affiliate company with % active employees', v_ref_count;
      END IF;
      UPDATE public.companies SET status = 'Archived', deleted_at = NOW(), deleted_by = auth.uid() WHERE id = p_record_id;
    ELSE
      UPDATE public.companies SET status = 'Active', deleted_at = NULL, deleted_by = NULL WHERE id = p_record_id;
    END IF;
  ELSIF p_table_name = 'departments' THEN
    IF p_archive THEN
      SELECT COUNT(*) INTO v_ref_count FROM public.employees WHERE department_id = p_record_id AND employment_status <> 'Archived';
      IF v_ref_count > 0 THEN
        RAISE EXCEPTION 'Cannot archive department with % active employees', v_ref_count;
      END IF;
      UPDATE public.departments SET status = 'Archived', deleted_at = NOW() WHERE id = p_record_id;
    ELSE
      UPDATE public.departments SET status = 'Active', deleted_at = NULL WHERE id = p_record_id;
    END IF;
  ELSIF p_table_name = 'positions' THEN
    IF p_archive THEN
      SELECT COUNT(*) INTO v_ref_count FROM public.employees WHERE position_id = p_record_id AND employment_status <> 'Archived';
      IF v_ref_count > 0 THEN
        RAISE EXCEPTION 'Cannot archive position with % active employees', v_ref_count;
      END IF;
      UPDATE public.positions SET status = 'Archived', deleted_at = NOW() WHERE id = p_record_id;
    ELSE
      UPDATE public.positions SET status = 'Active', deleted_at = NULL WHERE id = p_record_id;
    END IF;
  ELSIF p_table_name = 'employees' THEN
    IF p_archive THEN
      UPDATE public.employees SET employment_status = 'Archived', deleted_at = NOW(), deleted_by = auth.uid() WHERE id = p_record_id;
    ELSE
      UPDATE public.employees SET employment_status = 'Active', deleted_at = NULL, deleted_by = NULL WHERE id = p_record_id;
    END IF;
  ELSIF p_table_name = 'training_programs' THEN
    IF p_archive THEN
      UPDATE public.training_programs SET status = 'Archived', deleted_at = NOW() WHERE id = p_record_id;
    ELSE
      UPDATE public.training_programs SET status = 'Active', deleted_at = NULL WHERE id = p_record_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported table for archive/restore: %', p_table_name;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, table_name, module, record_id, reason, new_data)
  VALUES (
    auth.uid(), 'UPDATE', p_table_name, p_table_name, p_record_id, p_reason,
    jsonb_build_object('archived', p_archive)
  );
END;
$$;

-- 6. Transfer employee between affiliate companies
CREATE OR REPLACE FUNCTION public.admin_transfer_employee(
  p_employee_id UUID,
  p_to_company_id UUID,
  p_to_department_id UUID,
  p_to_position_id UUID,
  p_effective_date DATE,
  p_reason TEXT
)
RETURNS public.employee_transfers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_emp public.employees;
  v_tx public.employee_transfers;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'hr_admin']) THEN
    RAISE EXCEPTION 'Not authorized to transfer employees';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = p_employee_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Employee not found';
  END IF;

  INSERT INTO public.employee_transfers (
    employee_id, from_company_id, to_company_id, from_department_id, to_department_id,
    from_position_id, to_position_id, effective_date, reason, status, approved_by
  ) VALUES (
    p_employee_id, v_emp.company_id, p_to_company_id, v_emp.department_id, p_to_department_id,
    v_emp.position_id, p_to_position_id, p_effective_date, p_reason, 'Approved', auth.uid()
  )
  RETURNING * INTO v_tx;

  UPDATE public.employees
  SET company_id = p_to_company_id,
      department_id = COALESCE(p_to_department_id, department_id),
      position_id = COALESCE(p_to_position_id, position_id),
      updated_at = NOW()
  WHERE id = p_employee_id;

  INSERT INTO public.employee_employment_history (
    employee_id, event_type, department_id, position_id, employment_status, effective_date, remarks, recorded_by
  ) VALUES (
    p_employee_id, 'Affiliate Transfer', COALESCE(p_to_department_id, v_emp.department_id),
    COALESCE(p_to_position_id, v_emp.position_id), v_emp.employment_status, p_effective_date, p_reason, auth.uid()
  );

  RETURN v_tx;
END;
$$;

-- 7. Enable RLS and policies on all new tables
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_company_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_retention_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "companies_read" ON public.companies FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "companies_manage" ON public.companies FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));

CREATE POLICY "emp_transfers_select" ON public.employee_transfers FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "emp_transfers_manage" ON public.employee_transfers FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "user_company_scopes_select" ON public.user_company_scopes FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin']));
CREATE POLICY "user_company_scopes_manage" ON public.user_company_scopes FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));

CREATE POLICY "training_cat_read" ON public.training_categories FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "training_cat_manage" ON public.training_categories FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "training_prog_read" ON public.training_programs FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "training_prog_manage" ON public.training_programs FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "training_enroll_select" ON public.training_enrollments FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));
CREATE POLICY "training_enroll_manage" ON public.training_enrollments FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "doc_cat_read" ON public.document_categories FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "doc_cat_manage" ON public.document_categories FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "doc_tmpl_read" ON public.document_templates FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "doc_tmpl_manage" ON public.document_templates FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "hr_policies_read" ON public.hr_policies FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "hr_policies_manage" ON public.hr_policies FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));

CREATE POLICY "retention_read" ON public.data_retention_policies FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin']));
CREATE POLICY "retention_manage" ON public.data_retention_policies FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));

-- Allow Super Admin to manage approval_workflows and steps
CREATE POLICY "approval_workflows_manage" ON public.approval_workflows FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));
CREATE POLICY "approval_workflow_steps_manage" ON public.approval_workflow_steps FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));
