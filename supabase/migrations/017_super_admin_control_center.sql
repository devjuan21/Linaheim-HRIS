-- 017_super_admin_control_center.sql
-- Multi-affiliate companies (OneLGC), employee transfers, training & development,
-- HR policies, document templates, retention rules, custom permission scopes, and soft-delete columns.

-- 1. Affiliate Companies (OneLGC)
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  legal_name TEXT,
  tax_id TEXT,
  logo_path TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.record_status NOT NULL DEFAULT 'Active',
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add company_id across core operational tables
ALTER TABLE public.work_locations ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT;
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT;
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.positions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;
ALTER TABLE public.leave_requests ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;
ALTER TABLE public.payroll_periods ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT;
ALTER TABLE public.payroll_runs ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT;
ALTER TABLE public.job_postings ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS module TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS reason TEXT;

-- 2. Employee Affiliate Transfers
CREATE TABLE IF NOT EXISTS public.employee_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  from_company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  to_company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  from_department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  to_department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  from_position_id UUID REFERENCES public.positions(id) ON DELETE SET NULL,
  to_position_id UUID REFERENCES public.positions(id) ON DELETE SET NULL,
  effective_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status public.approval_status NOT NULL DEFAULT 'Approved',
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Custom Role & Permission Scopes
ALTER TABLE public.roles ADD COLUMN IF NOT EXISTS is_custom BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.role_permissions ADD COLUMN IF NOT EXISTS scope_type TEXT NOT NULL DEFAULT 'all_companies'
  CHECK (scope_type IN ('all_companies', 'selected_companies', 'selected_departments', 'assigned_employees'));

CREATE TABLE IF NOT EXISTS public.user_company_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, company_id)
);

-- Seed granular action-level permissions
INSERT INTO public.permissions (code, module, description) VALUES
  ('employee.create', 'Employees', 'Create employee records'),
  ('employee.view', 'Employees', 'View employee records'),
  ('employee.edit', 'Employees', 'Edit employee records'),
  ('employee.delete', 'Employees', 'Archive or soft-delete employee records'),
  ('employee.export', 'Employees', 'Export employee records'),
  ('payroll.create', 'Payroll', 'Create payroll runs and compensation records'),
  ('payroll.view', 'Payroll', 'View payroll runs and payslips'),
  ('payroll.edit', 'Payroll', 'Edit draft payroll records'),
  ('payroll.approve', 'Payroll', 'Approve and finalize payroll runs'),
  ('attendance.manage', 'Attendance', 'Manage shifts, holidays, and attendance records'),
  ('leave.approve', 'Leave Management', 'Approve or reject leave requests'),
  ('company.manage', 'Organization', 'Manage affiliate companies, branches, and departments'),
  ('user.manage', 'User Management', 'Manage user accounts, roles, and permissions'),
  ('system.configure', 'System', 'Configure system settings, policies, and workflows'),
  ('audit.view', 'System', 'View system audit logs and monitoring')
ON CONFLICT (code) DO NOTHING;

-- Grant all permissions to Super Admin role
INSERT INTO public.role_permissions (role_id, permission_id, scope_type)
SELECT r.id, p.id, 'all_companies'
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.slug = 'super_admin'
ON CONFLICT DO NOTHING;

-- 4. Training and Development
CREATE TABLE IF NOT EXISTS public.training_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  status public.record_status NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.training_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category_id UUID REFERENCES public.training_categories(id) ON DELETE SET NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  provider TEXT,
  description TEXT,
  start_date DATE,
  end_date DATE,
  duration_hours NUMERIC(6,2) DEFAULT 0,
  status public.record_status NOT NULL DEFAULT 'Active',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.training_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.training_programs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Enrolled' CHECK (status IN ('Enrolled', 'In Progress', 'Completed', 'Cancelled')),
  completed_at TIMESTAMPTZ,
  score NUMERIC(5,2),
  certificate_path TEXT,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, employee_id)
);

-- 5. HR Document Categories, Templates, Retention Rules & Data-Driven Policies
CREATE TABLE IF NOT EXISTS public.document_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  retention_years INTEGER NOT NULL DEFAULT 7 CHECK (retention_years >= 0),
  status public.record_status NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id UUID REFERENCES public.document_categories(id) ON DELETE SET NULL,
  content_template TEXT NOT NULL,
  status public.record_status NOT NULL DEFAULT 'Active',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hr_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  module TEXT NOT NULL,
  policy_key TEXT NOT NULL,
  policy_name TEXT NOT NULL,
  policy_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, module, policy_key)
);

CREATE TABLE IF NOT EXISTS public.data_retention_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module TEXT NOT NULL UNIQUE,
  retention_years INTEGER NOT NULL DEFAULT 7 CHECK (retention_years >= 1),
  allow_hard_delete BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.data_retention_policies (module, retention_years, allow_hard_delete, description) VALUES
  ('Employees', 10, FALSE, 'Retain historical employee records for 10 years; soft-delete/archive only.'),
  ('Payroll', 10, FALSE, 'Finalized payroll and tax records are immutable and retained for 10 years.'),
  ('Attendance', 5, FALSE, 'Attendance logs retained for 5 years for labor compliance.'),
  ('Leave Management', 5, FALSE, 'Leave history and balance transactions retained for 5 years.')
ON CONFLICT (module) DO NOTHING;

-- Seed additional system settings for Super Admin Configuration
INSERT INTO public.system_settings (setting_key, setting_value, description, is_public) VALUES
  ('primary_color', '"#ED1C24"'::jsonb, 'Primary brand accent color', TRUE),
  ('date_format', '"MMM d, yyyy"'::jsonb, 'Default display date format', TRUE),
  ('timezone', '"Asia/Manila"'::jsonb, 'Default system timezone', TRUE),
  ('employee_number_prefix', '"EMP-"'::jsonb, 'Prefix for generated employee numbers', FALSE),
  ('document_number_prefix', '"DOC-"'::jsonb, 'Prefix for HR document numbering', FALSE)
ON CONFLICT (setting_key) DO NOTHING;

-- Seed default approval workflows
INSERT INTO public.approval_workflows (module, name, is_active) VALUES
  ('Leave Management', 'Leave Application Approval', TRUE),
  ('Overtime', 'Overtime Request Approval', TRUE),
  ('Attendance', 'Attendance Correction Approval', TRUE),
  ('Recruitment', 'Employee Hiring Approval', TRUE),
  ('Payroll', 'Payroll Finalization Approval', TRUE),
  ('Employee Transfer', 'Affiliate Transfer Approval', TRUE)
ON CONFLICT (module) DO NOTHING;
