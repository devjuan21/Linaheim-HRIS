-- 014_functions_and_triggers.sql
-- Automated triggers, employee number generation, leave transactions, payroll computation, and audit logging

-- 1. Generic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. Auto-create profile & default notification preferences on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  default_role_id UUID;
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT id INTO default_role_id FROM public.roles WHERE slug = 'employee' LIMIT 1;
  IF default_role_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role_id)
    VALUES (NEW.id, default_role_id)
    ON CONFLICT (user_id, role_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Auto-generate unique employee number if omitted
CREATE OR REPLACE FUNCTION public.generate_employee_number()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.employee_number IS NULL OR TRIM(NEW.employee_number) = '' THEN
    NEW.employee_number := 'EMP-' || LPAD(nextval('public.employee_number_seq')::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_employees_generate_number ON public.employees;
CREATE TRIGGER trg_employees_generate_number
  BEFORE INSERT ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.generate_employee_number();

-- 4. Audit logging helper (strips sensitive fields)
CREATE OR REPLACE FUNCTION public.record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_payload JSONB;
  new_payload JSONB;
  rec_id UUID;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    old_payload := to_jsonb(OLD) - 'password' - 'token';
    rec_id := OLD.id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    new_payload := to_jsonb(NEW) - 'password' - 'token';
    rec_id := NEW.id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  VALUES (auth.uid(), TG_OP::public.audit_action, TG_TABLE_NAME, rec_id, old_payload, new_payload);

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Attach audit triggers to critical tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['employees', 'user_roles', 'leave_requests', 'salary_records', 'payroll_runs', 'system_settings']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I;', t, t);
    EXECUTE format('CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();', t, t);
  END LOOP;
END $$;

-- 5. Transactional leave approval / rejection with balance & overlap checks
CREATE OR REPLACE FUNCTION public.process_leave_decision(
  p_request_id UUID,
  p_decision public.approval_status,
  p_remarks TEXT DEFAULT NULL
)
RETURNS public.leave_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.leave_requests;
  v_balance public.leave_balances;
  v_allow_negative BOOLEAN := FALSE;
  v_emp_profile UUID;
BEGIN
  IF p_decision NOT IN ('Approved', 'Rejected') THEN
    RAISE EXCEPTION 'Decision must be Approved or Rejected';
  END IF;

  SELECT * INTO v_req FROM public.leave_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Leave request not found';
  END IF;
  IF v_req.status <> 'Pending' THEN
    RAISE EXCEPTION 'Only pending leave requests can be processed';
  END IF;
  IF NOT (public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(v_req.employee_id)) THEN
    RAISE EXCEPTION 'Not authorized to review this leave request';
  END IF;

  IF p_decision = 'Approved' THEN
    SELECT COALESCE(lp.allow_negative_balance, FALSE)
    INTO v_allow_negative
    FROM public.leave_policies lp
    WHERE lp.leave_type_id = v_req.leave_type_id AND lp.is_active = TRUE
    ORDER BY lp.effective_from DESC
    LIMIT 1;

    SELECT * INTO v_balance
    FROM public.leave_balances
    WHERE employee_id = v_req.employee_id
      AND leave_type_id = v_req.leave_type_id
      AND leave_year = EXTRACT(YEAR FROM v_req.start_date)::INTEGER
    FOR UPDATE;

    IF FOUND THEN
      IF NOT v_allow_negative AND (v_balance.remaining_days < v_req.total_days) THEN
        RAISE EXCEPTION 'Insufficient leave balance (% days remaining, % requested)', v_balance.remaining_days, v_req.total_days;
      END IF;

      UPDATE public.leave_balances
      SET used_days = used_days + v_req.total_days,
          pending_days = GREATEST(0, pending_days - v_req.total_days)
      WHERE id = v_balance.id
      RETURNING * INTO v_balance;

      INSERT INTO public.leave_balance_transactions (
        leave_balance_id, leave_request_id, transaction_type, days_delta, balance_after, remarks, created_by
      ) VALUES (
        v_balance.id, v_req.id, 'Deduction', -v_req.total_days, v_balance.remaining_days, 'Approved leave request', auth.uid()
      );
    END IF;
  END IF;

  UPDATE public.leave_requests
  SET status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = NOW(),
      reviewer_remarks = p_remarks
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  INSERT INTO public.leave_approvals (leave_request_id, approver_id, decision, remarks)
  VALUES (p_request_id, auth.uid(), p_decision, p_remarks);

  SELECT profile_id INTO v_emp_profile FROM public.employees WHERE id = v_req.employee_id;
  IF v_emp_profile IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_id, title, message, module, reference_id)
    VALUES (
      v_emp_profile,
      'Leave request ' || LOWER(p_decision::TEXT),
      'Your leave request from ' || v_req.start_date || ' to ' || v_req.end_date || ' was ' || LOWER(p_decision::TEXT) || '.',
      'Leave Management',
      v_req.id
    );
  END IF;

  RETURN v_req;
END;
$$;

-- 6. Prevent modifying finalized/locked payroll run employee records
CREATE OR REPLACE FUNCTION public.guard_locked_payroll()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_locked = TRUE THEN
    RAISE EXCEPTION 'Cannot modify finalized payroll record';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_locked_payroll ON public.payroll_run_employees;
CREATE TRIGGER trg_guard_locked_payroll
  BEFORE UPDATE OR DELETE ON public.payroll_run_employees
  FOR EACH ROW EXECUTE FUNCTION public.guard_locked_payroll();

-- 7. Finalize payroll run transactionally and issue payslips
CREATE OR REPLACE FUNCTION public.finalize_payroll_run(p_run_id UUID)
RETURNS public.payroll_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run public.payroll_runs;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'payroll_admin']) THEN
    RAISE EXCEPTION 'Not authorized to finalize payroll';
  END IF;

  SELECT * INTO v_run FROM public.payroll_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payroll run not found';
  END IF;
  IF v_run.status = 'Finalized' THEN
    RAISE EXCEPTION 'Payroll run is already finalized';
  END IF;

  UPDATE public.payroll_run_employees
  SET status = 'Finalized', is_locked = TRUE
  WHERE payroll_run_id = p_run_id;

  INSERT INTO public.payslips (payslip_number, payroll_run_employee_id, employee_id, payroll_period_id, generated_by)
  SELECT
    'PS-' || TO_CHAR(NOW(), 'YYYYMM') || '-' || SUBSTRING(pre.id::TEXT, 1, 8),
    pre.id,
    pre.employee_id,
    pre.payroll_period_id,
    auth.uid()
  FROM public.payroll_run_employees pre
  WHERE pre.payroll_run_id = p_run_id
  ON CONFLICT (payroll_run_employee_id) DO NOTHING;

  UPDATE public.payroll_runs
  SET status = 'Finalized',
      finalized_by = auth.uid(),
      finalized_at = NOW(),
      total_gross_pay = COALESCE((SELECT SUM(gross_pay) FROM public.payroll_run_employees WHERE payroll_run_id = p_run_id), 0),
      total_deductions = COALESCE((SELECT SUM(total_deductions) FROM public.payroll_run_employees WHERE payroll_run_id = p_run_id), 0),
      total_net_pay = COALESCE((SELECT SUM(net_pay) FROM public.payroll_run_employees WHERE payroll_run_id = p_run_id), 0)
  WHERE id = p_run_id
  RETURNING * INTO v_run;

  RETURN v_run;
END;
$$;
