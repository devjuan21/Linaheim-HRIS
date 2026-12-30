-- 015_indexes_and_constraints.sql
-- Performance indexes across foreign keys, status filters, and date lookups

CREATE INDEX IF NOT EXISTS idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_dept ON public.employees(department_id);
CREATE INDEX IF NOT EXISTS idx_employees_pos ON public.employees(position_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(employment_status);
CREATE INDEX IF NOT EXISTS idx_employees_supervisor ON public.employees(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON public.attendance_records(employee_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_date_status ON public.attendance_records(attendance_date, status);
CREATE INDEX IF NOT EXISTS idx_leave_req_emp_status ON public.leave_requests(employee_id, status);
CREATE INDEX IF NOT EXISTS idx_leave_req_dates ON public.leave_requests(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_leave_bal_emp_year ON public.leave_balances(employee_id, leave_year);
CREATE INDEX IF NOT EXISTS idx_salary_emp_current ON public.salary_records(employee_id, is_current);
CREATE INDEX IF NOT EXISTS idx_payroll_run_emp_period ON public.payroll_run_employees(payroll_period_id, employee_id);
CREATE INDEX IF NOT EXISTS idx_payslips_emp ON public.payslips(employee_id);
CREATE INDEX IF NOT EXISTS idx_job_apps_posting ON public.job_applications(job_posting_id, status);
CREATE INDEX IF NOT EXISTS idx_perf_reviews_emp ON public.performance_reviews(employee_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_table_created ON public.audit_logs(table_name, created_at DESC);
