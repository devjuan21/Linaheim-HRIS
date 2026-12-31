-- supabase/tests/rbac_rls_tests.sql
-- Security verification suite for HRIS-Linaheim RBAC & PostgreSQL RLS.
-- Run in an isolated development/test Supabase instance inside a rolled-back transaction.

BEGIN;

-- 1. Verify all public tables have RLS enabled
DO $$
DECLARE
  v_unprotected TEXT;
BEGIN
  SELECT string_agg(tablename, ', ')
  INTO v_unprotected
  FROM pg_tables
  WHERE schemaname = 'public' AND rowsecurity = FALSE;

  IF v_unprotected IS NOT NULL THEN
    RAISE EXCEPTION 'Tables missing RLS: %', v_unprotected;
  END IF;
END $$;

-- 2. Verify all 6 required RBAC roles exist
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM public.roles
  WHERE slug IN ('super_admin', 'hr_admin', 'hr_staff', 'payroll_admin', 'department_manager', 'employee');

  IF v_count <> 6 THEN
    RAISE EXCEPTION 'Expected 6 system roles, found %', v_count;
  END IF;
END $$;

-- 3. Verify unauthenticated (anon) role cannot read sensitive tables
SET LOCAL ROLE anon;
DO $$
DECLARE
  v_rows INTEGER;
BEGIN
  BEGIN
    SELECT COUNT(*) INTO v_rows FROM public.employees;
    IF v_rows > 0 THEN
      RAISE EXCEPTION 'anon should not read employees';
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- expected
  END;

  BEGIN
    SELECT COUNT(*) INTO v_rows FROM public.salary_records;
    IF v_rows > 0 THEN
      RAISE EXCEPTION 'anon should not read salary_records';
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL; -- expected
  END;
END $$;
RESET ROLE;

-- 4. Verify self-role escalation is blocked in admin_assign_user_role
DO $$
DECLARE
  v_sample_user UUID := gen_random_uuid();
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_sample_user::TEXT, TRUE);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', TRUE);

  BEGIN
    PERFORM public.admin_assign_user_role(v_sample_user, 'super_admin');
    RAISE EXCEPTION 'Self-role escalation should have been rejected';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%cannot change their own role%' THEN
      RAISE EXCEPTION 'Unexpected error on self-role check: %', SQLERRM;
    END IF;
  END;
END $$;

-- 5. Verify audit_logs immutability trigger blocks UPDATE/DELETE
DO $$
DECLARE
  v_log_id UUID;
BEGIN
  INSERT INTO public.audit_logs (action, table_name, module)
  VALUES ('INSERT', 'test_table', 'System')
  RETURNING id INTO v_log_id;

  BEGIN
    UPDATE public.audit_logs SET reason = 'tampered' WHERE id = v_log_id;
    RAISE EXCEPTION 'audit_logs UPDATE should have been rejected';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%immutable%' THEN
      RAISE EXCEPTION 'Unexpected error on audit_logs UPDATE: %', SQLERRM;
    END IF;
  END;

  BEGIN
    DELETE FROM public.audit_logs WHERE id = v_log_id;
    RAISE EXCEPTION 'audit_logs DELETE should have been rejected';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%immutable%' THEN
      RAISE EXCEPTION 'Unexpected error on audit_logs DELETE: %', SQLERRM;
    END IF;
  END;
END $$;

ROLLBACK;
