-- 001_extensions_and_enums.sql
-- Core PostgreSQL extensions and domain enum types for HRIS-Linaheim

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$ BEGIN CREATE TYPE public.account_status AS ENUM ('Active', 'Inactive', 'Suspended'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.record_status AS ENUM ('Active', 'Inactive', 'Archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.employee_status AS ENUM ('Active', 'Probationary', 'On Leave', 'Suspended', 'Inactive', 'Terminated', 'Archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.attendance_status AS ENUM ('Present', 'Absent', 'Late', 'Half-day', 'On leave', 'Rest day', 'Holiday'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.approval_status AS ENUM ('Pending', 'Approved', 'Rejected', 'Cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.leave_tx_type AS ENUM ('Accrual', 'Deduction', 'Adjustment', 'Reversal', 'Carryover', 'Expiry'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.payroll_period_status AS ENUM ('Open', 'Processing', 'Closed', 'Locked'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.payroll_run_status AS ENUM ('Draft', 'Computed', 'Pending Approval', 'Approved', 'Finalized', 'Cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.payroll_component_kind AS ENUM ('Earning', 'Deduction'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.payroll_calc_method AS ENUM ('Fixed', 'Percentage', 'Hourly', 'Formula'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.application_status AS ENUM ('Applied', 'Screening', 'Interview', 'Offer', 'Accepted', 'Rejected', 'Withdrawn'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.job_posting_status AS ENUM ('Draft', 'Open', 'Paused', 'Closed', 'Archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.offer_status AS ENUM ('Draft', 'Sent', 'Accepted', 'Declined', 'Expired', 'Withdrawn'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.review_status AS ENUM ('Draft', 'In Progress', 'Submitted', 'Completed', 'Acknowledged'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.goal_status AS ENUM ('Not Started', 'In Progress', 'Completed', 'Cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.audit_action AS ENUM ('INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'APPROVE', 'REJECT', 'FINALIZE', 'EXPORT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
