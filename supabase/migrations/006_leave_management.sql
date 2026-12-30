-- 006_leave_management.sql
-- Leave types, policies, balances, transactions, requests, and approvals

CREATE TABLE IF NOT EXISTS public.leave_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_paid BOOLEAN NOT NULL DEFAULT TRUE,
  requires_attachment BOOLEAN NOT NULL DEFAULT FALSE,
  status public.record_status NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.leave_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leave_type_id UUID NOT NULL REFERENCES public.leave_types(id) ON DELETE RESTRICT,
  employment_type_id UUID REFERENCES public.employment_types(id) ON DELETE SET NULL,
  annual_allowance_days NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (annual_allowance_days >= 0),
  max_carryover_days NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (max_carryover_days >= 0),
  allow_negative_balance BOOLEAN NOT NULL DEFAULT FALSE,
  min_notice_days INTEGER NOT NULL DEFAULT 0 CHECK (min_notice_days >= 0),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES public.leave_types(id) ON DELETE RESTRICT,
  leave_year INTEGER NOT NULL,
  allocated_days NUMERIC(6,2) NOT NULL DEFAULT 0,
  used_days NUMERIC(6,2) NOT NULL DEFAULT 0,
  pending_days NUMERIC(6,2) NOT NULL DEFAULT 0,
  remaining_days NUMERIC(6,2) GENERATED ALWAYS AS (allocated_days - used_days) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, leave_type_id, leave_year)
);

CREATE TABLE IF NOT EXISTS public.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES public.leave_types(id) ON DELETE RESTRICT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days NUMERIC(6,2) NOT NULL CHECK (total_days > 0),
  reason TEXT NOT NULL,
  attachment_path TEXT,
  status public.approval_status NOT NULL DEFAULT 'Pending',
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  reviewer_remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_leave_dates CHECK (end_date >= start_date)
);

-- Prevent overlapping approved leave requests for the same employee
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'excl_leave_requests_no_overlap_approved'
  ) THEN
    ALTER TABLE public.leave_requests
      ADD CONSTRAINT excl_leave_requests_no_overlap_approved
      EXCLUDE USING gist (
        employee_id WITH =,
        daterange(start_date, end_date, '[]') WITH &&
      ) WHERE (status = 'Approved');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.leave_balance_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leave_balance_id UUID NOT NULL REFERENCES public.leave_balances(id) ON DELETE CASCADE,
  leave_request_id UUID REFERENCES public.leave_requests(id) ON DELETE SET NULL,
  transaction_type public.leave_tx_type NOT NULL,
  days_delta NUMERIC(6,2) NOT NULL,
  balance_after NUMERIC(6,2) NOT NULL,
  remarks TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.leave_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leave_request_id UUID NOT NULL REFERENCES public.leave_requests(id) ON DELETE CASCADE,
  approver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision public.approval_status NOT NULL,
  remarks TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed configurable leave types matching HRIS-Linaheim
INSERT INTO public.leave_types (code, name, description, is_paid) VALUES
  ('VL', 'Vacation Leave', 'Annual paid vacation leave', TRUE),
  ('SL', 'Sick Leave', 'Paid medical and sick leave', TRUE),
  ('EL', 'Emergency Leave', 'Urgent personal or family emergency leave', TRUE),
  ('ML', 'Maternity Leave', 'Statutory maternity leave', TRUE),
  ('PL', 'Paternity Leave', 'Statutory paternity leave', TRUE),
  ('OL', 'Other Leave', 'Configurable special or unpaid leave', FALSE)
ON CONFLICT (code) DO NOTHING;
