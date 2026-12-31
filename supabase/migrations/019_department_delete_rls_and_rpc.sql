-- 019_department_delete_rls_and_rpc.sql
-- Restrict department DELETE to Super Admin only and provide dependency-checked delete RPC

DROP POLICY IF EXISTS "org_manage_departments" ON public.departments;

CREATE POLICY "org_insert_departments" ON public.departments
  FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "org_update_departments" ON public.departments
  FOR UPDATE TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "org_delete_departments_super_admin_only" ON public.departments
  FOR DELETE TO authenticated
  USING (public.has_any_role(ARRAY['super_admin']));

CREATE OR REPLACE FUNCTION public.admin_delete_department(
  p_department_id UUID,
  p_reason TEXT DEFAULT 'Deleted by Super Admin'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dept public.departments;
  v_emp_count INTEGER := 0;
  v_pos_count INTEGER := 0;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin']) THEN
    RAISE EXCEPTION 'Only Super Admin is authorized to delete departments';
  END IF;

  SELECT * INTO v_dept FROM public.departments WHERE id = p_department_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Department not found';
  END IF;

  SELECT COUNT(*) INTO v_emp_count
  FROM public.employees
  WHERE department_id = p_department_id;

  IF v_emp_count > 0 THEN
    RAISE EXCEPTION 'Cannot delete "%": % employee(s) are assigned to this department. Archive or deactivate it instead.', v_dept.name, v_emp_count;
  END IF;

  SELECT COUNT(*) INTO v_pos_count
  FROM public.positions
  WHERE department_id = p_department_id;

  IF v_pos_count > 0 THEN
    RAISE EXCEPTION 'Cannot delete "%": % position(s) belong to this department. Reassign or archive it instead.', v_dept.name, v_pos_count;
  END IF;

  DELETE FROM public.departments WHERE id = p_department_id;

  INSERT INTO public.audit_logs (
    actor_id, action, table_name, module, record_id, company_id, reason, old_data
  ) VALUES (
    auth.uid(),
    'DELETE',
    'departments',
    'Departments',
    p_department_id,
    v_dept.company_id,
    p_reason,
    to_jsonb(v_dept)
  );
END;
$$;
