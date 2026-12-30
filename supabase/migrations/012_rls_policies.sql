-- 012_rls_policies.sql
-- Non-recursive SECURITY DEFINER helper functions and Row Level Security policies across all tables

CREATE OR REPLACE FUNCTION public.has_any_role(role_slugs TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.is_active = TRUE
      AND p.status = 'Active'
      AND r.slug = ANY(role_slugs)
  );
$$;

CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.employees WHERE profile_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_department_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT department_id FROM public.employees WHERE profile_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_manager_of_employee(target_employee_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.employees target
    WHERE target.id = target_employee_id
      AND (
        target.supervisor_id = public.current_employee_id()
        OR (
          public.has_any_role(ARRAY['department_manager'])
          AND target.department_id = public.current_department_id()
        )
      )
  );
$$;

-- Enable RLS on all public tables
DO $$
DECLARE
  tbl RECORD;
BEGIN
  FOR tbl IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
  END LOOP;
END $$;

-- Profiles
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff', 'payroll_admin']));
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']))
  WITH CHECK (id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));

-- Roles & Permissions (read for authenticated, write for super_admin)
CREATE POLICY "roles_select" ON public.roles FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "roles_manage" ON public.roles FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));
CREATE POLICY "permissions_select" ON public.permissions FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "role_permissions_select" ON public.role_permissions FOR SELECT TO authenticated USING (TRUE);

-- User roles: never allow self-assignment; only super_admin can mutate
CREATE POLICY "user_roles_select" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));
CREATE POLICY "user_roles_manage" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));

CREATE POLICY "user_sessions_own_or_admin" ON public.user_sessions FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin']))
  WITH CHECK (user_id = auth.uid() OR public.has_any_role(ARRAY['super_admin']));

-- Organization tables
CREATE POLICY "org_read_authenticated" ON public.departments FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "org_manage_departments" ON public.departments FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "positions_read" ON public.positions FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "positions_manage" ON public.positions FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "employment_types_read" ON public.employment_types FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "employment_types_manage" ON public.employment_types FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "work_locations_read" ON public.work_locations FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "work_locations_manage" ON public.work_locations FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "org_units_read" ON public.organizational_units FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "org_units_manage" ON public.organizational_units FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

-- Employees
CREATE POLICY "employees_select" ON public.employees FOR SELECT TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff', 'payroll_admin'])
    OR public.is_manager_of_employee(id)
  );
CREATE POLICY "employees_write" ON public.employees FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

-- Sensitive employee sub-tables (owner + HR Admin/Super Admin only)
CREATE POLICY "emp_addresses_access" ON public.employee_addresses FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "emp_contacts_access" ON public.employee_contacts FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "emp_emergency_access" ON public.employee_emergency_contacts FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "emp_documents_access" ON public.employee_documents FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "emp_education_access" ON public.employee_education FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "emp_experience_access" ON public.employee_work_experience FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "emp_dependents_access" ON public.employee_dependents FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "emp_history_select" ON public.employee_employment_history FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "emp_history_write" ON public.employee_employment_history FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

-- Attendance
CREATE POLICY "work_shifts_read" ON public.work_shifts FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "work_shifts_manage" ON public.work_shifts FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "holidays_read" ON public.attendance_holidays FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "holidays_manage" ON public.attendance_holidays FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "shift_assignments_select" ON public.shift_assignments FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));
CREATE POLICY "shift_assignments_manage" ON public.shift_assignments FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "attendance_select" ON public.attendance_records FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff', 'payroll_admin']) OR public.is_manager_of_employee(employee_id));
CREATE POLICY "attendance_manage" ON public.attendance_records FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "attendance_adj_access" ON public.attendance_adjustment_requests FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));

CREATE POLICY "overtime_req_access" ON public.overtime_requests FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));

-- Leave Management
CREATE POLICY "leave_types_read" ON public.leave_types FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "leave_types_manage" ON public.leave_types FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "leave_policies_read" ON public.leave_policies FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "leave_policies_manage" ON public.leave_policies FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "leave_balances_select" ON public.leave_balances FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));
CREATE POLICY "leave_balances_manage" ON public.leave_balances FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "leave_tx_select" ON public.leave_balance_transactions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.leave_balances lb
    WHERE lb.id = leave_balance_id AND (lb.employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  ));

CREATE POLICY "leave_requests_select" ON public.leave_requests FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));
CREATE POLICY "leave_requests_insert" ON public.leave_requests FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "leave_requests_update" ON public.leave_requests FOR UPDATE TO authenticated
  USING (
    (employee_id = public.current_employee_id() AND status = 'Pending')
    OR public.has_any_role(ARRAY['super_admin', 'hr_admin'])
    OR public.is_manager_of_employee(employee_id)
  );

CREATE POLICY "leave_approvals_select" ON public.leave_approvals FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.leave_requests lr
    WHERE lr.id = leave_request_id AND (lr.employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(lr.employee_id))
  ));

-- Payroll (restricted to Payroll Admin, Super Admin, and own payslips)
CREATE POLICY "payroll_periods_read" ON public.payroll_periods FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin', 'hr_admin']));
CREATE POLICY "payroll_periods_manage" ON public.payroll_periods FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

CREATE POLICY "payroll_runs_manage" ON public.payroll_runs FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

CREATE POLICY "salary_records_select" ON public.salary_records FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'payroll_admin', 'hr_admin']));
CREATE POLICY "salary_records_manage" ON public.salary_records FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin', 'hr_admin']));

CREATE POLICY "payroll_components_read" ON public.payroll_components FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin', 'hr_admin']));
CREATE POLICY "payroll_components_manage" ON public.payroll_components FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

CREATE POLICY "emp_payroll_comp_manage" ON public.employee_payroll_components FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'payroll_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

CREATE POLICY "payroll_run_emp_select" ON public.payroll_run_employees FOR SELECT TO authenticated
  USING (
    (employee_id = public.current_employee_id() AND status = 'Finalized')
    OR public.has_any_role(ARRAY['super_admin', 'payroll_admin'])
  );
CREATE POLICY "payroll_run_emp_manage" ON public.payroll_run_employees FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

CREATE POLICY "payroll_earnings_select" ON public.payroll_earnings FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.payroll_run_employees pre
    WHERE pre.id = payroll_run_employee_id AND ((pre.employee_id = public.current_employee_id() AND pre.status = 'Finalized') OR public.has_any_role(ARRAY['super_admin', 'payroll_admin']))
  ));
CREATE POLICY "payroll_deductions_select" ON public.payroll_deductions FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.payroll_run_employees pre
    WHERE pre.id = payroll_run_employee_id AND ((pre.employee_id = public.current_employee_id() AND pre.status = 'Finalized') OR public.has_any_role(ARRAY['super_admin', 'payroll_admin']))
  ));
CREATE POLICY "payroll_adjustments_manage" ON public.payroll_adjustments FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));
CREATE POLICY "payroll_approvals_manage" ON public.payroll_approvals FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

CREATE POLICY "payslips_select" ON public.payslips FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'payroll_admin']));
CREATE POLICY "payslips_manage" ON public.payslips FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'payroll_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'payroll_admin']));

-- Recruitment
CREATE POLICY "recruitment_stages_read" ON public.recruitment_stages FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "job_postings_read" ON public.job_postings FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "job_postings_manage" ON public.job_postings FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));

CREATE POLICY "applicants_manage" ON public.applicants FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "applicant_docs_manage" ON public.applicant_documents FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "job_applications_manage" ON public.job_applications FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "interviews_manage" ON public.interviews FOR ALL TO authenticated
  USING (interviewer_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "interview_feedback_manage" ON public.interview_feedback FOR ALL TO authenticated
  USING (reviewer_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']))
  WITH CHECK (reviewer_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']));
CREATE POLICY "job_offers_manage" ON public.job_offers FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

-- Performance
CREATE POLICY "perf_cycles_read" ON public.performance_cycles FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "perf_cycles_manage" ON public.performance_cycles FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));
CREATE POLICY "perf_criteria_read" ON public.performance_criteria FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "perf_criteria_manage" ON public.performance_criteria FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "perf_reviews_select" ON public.performance_reviews FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id() OR reviewer_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff']) OR public.is_manager_of_employee(employee_id));
CREATE POLICY "perf_reviews_manage" ON public.performance_reviews FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(employee_id))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(employee_id));

CREATE POLICY "perf_scores_access" ON public.performance_review_scores FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.performance_reviews pr
    WHERE pr.id = review_id AND (pr.employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(pr.employee_id))
  ));

CREATE POLICY "emp_goals_access" ON public.employee_goals FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(employee_id))
  WITH CHECK (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(employee_id));

CREATE POLICY "goal_updates_access" ON public.goal_progress_updates FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.employee_goals g
    WHERE g.id = goal_id AND (g.employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(g.employee_id))
  ));

CREATE POLICY "perf_feedback_access" ON public.performance_feedback FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR author_id = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']) OR public.is_manager_of_employee(employee_id));

-- Announcements, Notifications, Reports
CREATE POLICY "announcements_read" ON public.announcements FOR SELECT TO authenticated USING (is_published = TRUE OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));
CREATE POLICY "announcements_manage" ON public.announcements FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "announcement_recipients_own" ON public.announcement_recipients FOR ALL TO authenticated
  USING (employee_id = public.current_employee_id() OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "report_exports_access" ON public.report_exports FOR ALL TO authenticated
  USING (exported_by = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'payroll_admin']))
  WITH CHECK (exported_by = auth.uid() OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'payroll_admin', 'department_manager']));

CREATE POLICY "notifications_own" ON public.notifications FOR ALL TO authenticated
  USING (recipient_id = auth.uid()) WITH CHECK (recipient_id = auth.uid());

CREATE POLICY "notification_prefs_own" ON public.notification_preferences FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Audit & System Settings
CREATE POLICY "audit_logs_read" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'hr_admin']));

CREATE POLICY "system_settings_read" ON public.system_settings FOR SELECT TO authenticated
  USING (is_public = TRUE OR public.has_any_role(ARRAY['super_admin', 'hr_admin']));
CREATE POLICY "system_settings_manage" ON public.system_settings FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin'])) WITH CHECK (public.has_any_role(ARRAY['super_admin']));

CREATE POLICY "approval_workflows_read" ON public.approval_workflows FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "approval_workflow_steps_read" ON public.approval_workflow_steps FOR SELECT TO authenticated USING (TRUE);
