-- 013_storage_policies.sql
-- Private and public Supabase Storage buckets with MIME type, size limits, and RLS policies

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('employee-profiles', 'employee-profiles', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('employee-documents', 'employee-documents', FALSE, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('applicant-documents', 'applicant-documents', FALSE, 10485760, ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('payslips', 'payslips', FALSE, 5242880, ARRAY['application/pdf']),
  ('company-assets', 'company-assets', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- employee-profiles: owner or HR/Super Admin
CREATE POLICY "storage_emp_profiles_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'employee-profiles'
    AND (
      (storage.foldername(name))[1] = public.current_employee_id()::text
      OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])
    )
  );
CREATE POLICY "storage_emp_profiles_write" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'employee-profiles'
    AND (
      (storage.foldername(name))[1] = public.current_employee_id()::text
      OR public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])
    )
  );

-- employee-documents: strictly private to owner or HR Admin / Super Admin
CREATE POLICY "storage_emp_docs_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'employee-documents'
    AND (
      (storage.foldername(name))[1] = public.current_employee_id()::text
      OR public.has_any_role(ARRAY['super_admin', 'hr_admin'])
    )
  );
CREATE POLICY "storage_emp_docs_write" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'employee-documents'
    AND public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])
  );

-- applicant-documents: HR / Super Admin only
CREATE POLICY "storage_applicant_docs_access" ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'applicant-documents'
    AND public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])
  )
  WITH CHECK (
    bucket_id = 'applicant-documents'
    AND public.has_any_role(ARRAY['super_admin', 'hr_admin', 'hr_staff'])
  );

-- payslips: owner or Payroll Admin / Super Admin
CREATE POLICY "storage_payslips_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'payslips'
    AND (
      (storage.foldername(name))[1] = public.current_employee_id()::text
      OR public.has_any_role(ARRAY['super_admin', 'payroll_admin'])
    )
  );
CREATE POLICY "storage_payslips_write" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payslips'
    AND public.has_any_role(ARRAY['super_admin', 'payroll_admin'])
  );

-- company-assets: public read, admin write
CREATE POLICY "storage_company_assets_read" ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'company-assets');
CREATE POLICY "storage_company_assets_write" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'company-assets'
    AND public.has_any_role(ARRAY['super_admin', 'hr_admin'])
  );
