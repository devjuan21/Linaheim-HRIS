-- 002_authentication_and_roles.sql
-- User profiles, RBAC roles, permissions, role_permissions, user_roles, and user_sessions

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  avatar_path TEXT,
  phone TEXT,
  status public.account_status NOT NULL DEFAULT 'Active',
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT TRUE,
  is_privileged BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ip_address INET,
  user_agent TEXT,
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed system roles
INSERT INTO public.roles (name, slug, description, is_system, is_privileged) VALUES
  ('Super Admin', 'super_admin', 'Full administrative access across all modules and security policies', TRUE, TRUE),
  ('HR Admin', 'hr_admin', 'Manage employee records, HR operations, and HR reports', TRUE, TRUE),
  ('HR Staff', 'hr_staff', 'Access assigned HR management functions without privileged system settings', TRUE, FALSE),
  ('Payroll Admin', 'payroll_admin', 'Manage payroll periods, computations, runs, and payslips', TRUE, TRUE),
  ('Department Manager', 'department_manager', 'Manage and review assigned department employees, attendance, leave, and performance', TRUE, FALSE),
  ('Employee', 'employee', 'Self-service access to own profile, attendance, leave, payslips, and notifications', TRUE, FALSE)
ON CONFLICT (slug) DO NOTHING;

-- Seed core permissions
INSERT INTO public.permissions (code, module, description) VALUES
  ('users.manage', 'User Management', 'Manage user accounts and role assignments'),
  ('roles.assign_privileged', 'User Management', 'Assign privileged roles'),
  ('org.manage', 'Organization', 'Manage departments, positions, locations, and employment types'),
  ('employees.read_all', 'Employees', 'View all employee records'),
  ('employees.write', 'Employees', 'Create and update employee records'),
  ('employees.read_sensitive', 'Employees', 'View confidential employee documents and emergency contacts'),
  ('attendance.manage', 'Attendance', 'Manage shifts, holidays, and attendance records'),
  ('attendance.approve', 'Attendance', 'Approve attendance adjustments and overtime'),
  ('leave.manage', 'Leave Management', 'Manage leave types, policies, and balances'),
  ('leave.approve', 'Leave Management', 'Approve or reject leave requests'),
  ('payroll.read', 'Payroll', 'View payroll runs and salary records'),
  ('payroll.process', 'Payroll', 'Compute and finalize payroll runs'),
  ('recruitment.manage', 'Recruitment', 'Manage job postings, applicants, interviews, and offers'),
  ('performance.manage', 'Performance', 'Manage performance cycles, criteria, and reviews'),
  ('reports.export', 'Reports', 'Generate and export HR and payroll reports'),
  ('audit.read', 'System', 'View audit logs and system settings'),
  ('settings.manage', 'System', 'Modify system configuration')
ON CONFLICT (code) DO NOTHING;

-- Assign default role permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON (
  r.slug = 'super_admin'
  OR (r.slug = 'hr_admin' AND p.code IN (
    'org.manage', 'employees.read_all', 'employees.write', 'employees.read_sensitive',
    'attendance.manage', 'attendance.approve', 'leave.manage', 'leave.approve',
    'recruitment.manage', 'performance.manage', 'reports.export'
  ))
  OR (r.slug = 'hr_staff' AND p.code IN (
    'employees.read_all', 'employees.write', 'attendance.manage', 'leave.manage', 'recruitment.manage'
  ))
  OR (r.slug = 'payroll_admin' AND p.code IN (
    'payroll.read', 'payroll.process', 'reports.export', 'employees.read_all'
  ))
  OR (r.slug = 'department_manager' AND p.code IN (
    'attendance.approve', 'leave.approve', 'performance.manage', 'reports.export'
  ))
)
ON CONFLICT DO NOTHING;
