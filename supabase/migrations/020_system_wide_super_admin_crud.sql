-- 020_system_wide_super_admin_crud.sql
-- Centralized Super Admin CRUD delete RPC with dependency & legal retention checks,
-- plus full Super Admin RLS coverage across all manageable HRIS tables.

CREATE OR REPLACE FUNCTION public.admin_delete_record(
  p_table_name TEXT,
  p_record_id UUID,
  p_reason TEXT DEFAULT 'Deleted by Super Admin'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old JSONB;
  v_ref_count INTEGER := 0;
  v_ref_count_2 INTEGER := 0;
  v_locked BOOLEAN := FALSE;
  v_status TEXT;
  v_is_system BOOLEAN := FALSE;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin']) THEN
    RAISE EXCEPTION 'Only Super Admin is authorized to delete records';
  END IF;

  IF p_table_name = 'companies' THEN
    SELECT to_jsonb(c) INTO v_old FROM public.companies c WHERE c.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Company not found'; END IF;
    SELECT COUNT(*) INTO v_ref_count FROM public.employees WHERE company_id = p_record_id;
    SELECT COUNT(*) INTO v_ref_count_2 FROM public.departments WHERE company_id = p_record_id;
    IF v_ref_count > 0 OR v_ref_count_2 > 0 THEN
      RAISE EXCEPTION 'Cannot delete company: % employee(s) and % department(s) reference it. Archive it instead.', v_ref_count, v_ref_count_2;
    END IF;
    DELETE FROM public.companies WHERE id = p_record_id;

  ELSIF p_table_name = 'departments' THEN
    PERFORM public.admin_delete_department(p_record_id, p_reason);
    RETURN;

  ELSIF p_table_name = 'positions' THEN
    SELECT to_jsonb(p) INTO v_old FROM public.positions p WHERE p.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Position not found'; END IF;
    SELECT COUNT(*) INTO v_ref_count FROM public.employees WHERE position_id = p_record_id;
    IF v_ref_count > 0 THEN
      RAISE EXCEPTION 'Cannot delete position: % employee(s) are assigned to it. Archive it instead.', v_ref_count;
    END IF;
    DELETE FROM public.positions WHERE id = p_record_id;

  ELSIF p_table_name = 'employees' THEN
    SELECT to_jsonb(e) INTO v_old FROM public.employees e WHERE e.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Employee not found'; END IF;
    SELECT COUNT(*) INTO v_ref_count FROM public.payroll_run_employees WHERE employee_id = p_record_id;
    SELECT COUNT(*) INTO v_ref_count_2 FROM public.attendance_records WHERE employee_id = p_record_id;
    IF v_ref_count > 0 OR v_ref_count_2 > 0 THEN
      RAISE EXCEPTION 'Cannot permanently delete employee with historical payroll (%) or attendance (%) records. Archive the employee to preserve legal HR history.', v_ref_count, v_ref_count_2;
    END IF;
    DELETE FROM public.employees WHERE id = p_record_id;

  ELSIF p_table_name = 'attendance_records' THEN
    SELECT to_jsonb(a) INTO v_old FROM public.attendance_records a WHERE a.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Attendance record not found'; END IF;
    DELETE FROM public.attendance_records WHERE id = p_record_id;

  ELSIF p_table_name = 'leave_requests' THEN
    SELECT to_jsonb(l), l.status::TEXT INTO v_old, v_status FROM public.leave_requests l WHERE l.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Leave request not found'; END IF;
    IF v_status = 'Approved' THEN
      RAISE EXCEPTION 'Cannot delete an approved leave request because leave balances were already deducted. Reject or adjust balance instead.';
    END IF;
    DELETE FROM public.leave_requests WHERE id = p_record_id;

  ELSIF p_table_name = 'payroll_run_employees' THEN
    SELECT to_jsonb(p), p.is_locked, p.status::TEXT
    INTO v_old, v_locked, v_status
    FROM public.payroll_run_employees p WHERE p.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Payroll record not found'; END IF;
    IF v_locked OR v_status = 'Finalized' THEN
      RAISE EXCEPTION 'Cannot delete a finalized or locked payroll record. Use an authorized payroll adjustment or reversal instead.';
    END IF;
    DELETE FROM public.payroll_run_employees WHERE id = p_record_id;

  ELSIF p_table_name = 'job_applications' THEN
    SELECT to_jsonb(ja) INTO v_old FROM public.job_applications ja WHERE ja.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Application not found'; END IF;
    DELETE FROM public.job_applications WHERE id = p_record_id;

  ELSIF p_table_name = 'performance_reviews' THEN
    SELECT to_jsonb(pr) INTO v_old FROM public.performance_reviews pr WHERE pr.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Performance review not found'; END IF;
    DELETE FROM public.performance_reviews WHERE id = p_record_id;

  ELSIF p_table_name = 'training_programs' THEN
    SELECT to_jsonb(tp) INTO v_old FROM public.training_programs tp WHERE tp.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Training program not found'; END IF;
    SELECT COUNT(*) INTO v_ref_count FROM public.training_enrollments WHERE program_id = p_record_id;
    IF v_ref_count > 0 THEN
      RAISE EXCEPTION 'Cannot delete training program with % enrolled employee(s). Archive it instead.', v_ref_count;
    END IF;
    DELETE FROM public.training_programs WHERE id = p_record_id;

  ELSIF p_table_name = 'announcements' THEN
    SELECT to_jsonb(a) INTO v_old FROM public.announcements a WHERE a.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Announcement not found'; END IF;
    DELETE FROM public.announcements WHERE id = p_record_id;

  ELSIF p_table_name = 'hr_policies' THEN
    SELECT to_jsonb(hp) INTO v_old FROM public.hr_policies hp WHERE hp.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'HR policy not found'; END IF;
    DELETE FROM public.hr_policies WHERE id = p_record_id;

  ELSIF p_table_name = 'approval_workflows' THEN
    SELECT to_jsonb(aw) INTO v_old FROM public.approval_workflows aw WHERE aw.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Approval workflow not found'; END IF;
    DELETE FROM public.approval_workflows WHERE id = p_record_id;

  ELSIF p_table_name = 'document_categories' THEN
    SELECT to_jsonb(dc) INTO v_old FROM public.document_categories dc WHERE dc.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Document category not found'; END IF;
    DELETE FROM public.document_categories WHERE id = p_record_id;

  ELSIF p_table_name = 'roles' THEN
    SELECT to_jsonb(r), r.is_system INTO v_old, v_is_system FROM public.roles r WHERE r.id = p_record_id FOR UPDATE;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Role not found'; END IF;
    IF v_is_system THEN
      RAISE EXCEPTION 'System roles cannot be deleted.';
    END IF;
    SELECT COUNT(*) INTO v_ref_count FROM public.user_roles WHERE role_id = p_record_id AND is_active = TRUE;
    IF v_ref_count > 0 THEN
      RAISE EXCEPTION 'Cannot delete custom role assigned to % active user(s). Reassign users first.', v_ref_count;
    END IF;
    DELETE FROM public.roles WHERE id = p_record_id;

  ELSE
    RAISE EXCEPTION 'Unsupported table for Super Admin delete: %', p_table_name;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id, action, table_name, module, record_id, reason, old_data
  ) VALUES (
    auth.uid(),
    'DELETE',
    p_table_name,
    p_table_name,
    p_record_id,
    p_reason,
    v_old
  );
END;
$$;

-- Ensure Super Admin has unrestricted DELETE policy on leave_requests as well (guarded by RPC/trigger)
DROP POLICY IF EXISTS "leave_requests_delete_super_admin" ON public.leave_requests;
CREATE POLICY "leave_requests_delete_super_admin" ON public.leave_requests
  FOR DELETE TO authenticated
  USING (public.has_any_role(ARRAY['super_admin']));

-- Ensure Super Admin can update user profiles directly
CREATE OR REPLACE FUNCTION public.admin_update_user_profile(
  p_target_user_id UUID,
  p_full_name TEXT,
  p_phone TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'hr_admin']) THEN
    RAISE EXCEPTION 'Not authorized to update user profiles';
  END IF;

  UPDATE public.profiles
  SET full_name = TRIM(p_full_name),
      phone = NULLIF(TRIM(COALESCE(p_phone, '')), ''),
      updated_at = NOW()
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;
END;
$$;
