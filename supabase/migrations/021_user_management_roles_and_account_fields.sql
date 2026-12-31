-- 021_user_management_roles_and_account_fields.sql
-- Ensure all enterprise HRIS roles exist in public.roles and seed default permissions for new roles

INSERT INTO public.roles (name, slug, description, is_system, is_privileged) VALUES
  ('Group HR Director', 'group_hr_director', 'Executive HR oversight across all OneLGC affiliate companies', TRUE, TRUE),
  ('Affiliate HR Admin', 'affiliate_hr_admin', 'HR administration scoped to assigned affiliate company', TRUE, TRUE),
  ('Payroll Officer', 'payroll_officer', 'Manage payroll periods, computations, and payslips', TRUE, TRUE),
  ('Supervisor', 'supervisor', 'Review direct reports attendance, leave, and performance', TRUE, FALSE)
ON CONFLICT (slug) DO NOTHING;

-- Grant appropriate default permissions to newly added roles
INSERT INTO public.role_permissions (role_id, permission_id, scope_type)
SELECT r.id, p.id, CASE WHEN r.slug = 'group_hr_director' THEN 'all_companies' ELSE 'selected_companies' END
FROM public.roles r
JOIN public.permissions p ON (
  (r.slug = 'group_hr_director' AND p.code IN (
    'org.manage', 'company.manage', 'employees.read_all', 'employees.write', 'employees.read_sensitive',
    'employee.create', 'employee.view', 'employee.edit', 'employee.export',
    'attendance.manage', 'attendance.approve', 'leave.manage', 'leave.approve',
    'recruitment.manage', 'performance.manage', 'reports.export', 'audit.view'
  ))
  OR (r.slug = 'affiliate_hr_admin' AND p.code IN (
    'org.manage', 'employees.read_all', 'employees.write', 'employees.read_sensitive',
    'employee.create', 'employee.view', 'employee.edit', 'employee.export',
    'attendance.manage', 'attendance.approve', 'leave.manage', 'leave.approve',
    'recruitment.manage', 'performance.manage', 'reports.export'
  ))
  OR (r.slug = 'payroll_officer' AND p.code IN (
    'payroll.read', 'payroll.process', 'payroll.create', 'payroll.view', 'payroll.edit', 'payroll.approve',
    'reports.export', 'employees.read_all', 'employee.view'
  ))
  OR (r.slug = 'supervisor' AND p.code IN (
    'attendance.approve', 'leave.approve', 'performance.manage', 'employee.view'
  ))
)
ON CONFLICT DO NOTHING;
