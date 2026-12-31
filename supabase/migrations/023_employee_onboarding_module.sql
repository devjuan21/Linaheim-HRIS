-- 023_employee_onboarding_module.sql
-- Complete Employee Onboarding module: templates, records, stages, tasks, documents,
-- approvals, activity logs, private storage bucket, RBAC permissions, RLS, and transactional RPCs.

-- 1. Domain Enums
DO $$ BEGIN CREATE TYPE public.onboarding_status AS ENUM ('Draft', 'Not Started', 'In Progress', 'Awaiting Approval', 'Completed', 'Archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.onboarding_task_status AS ENUM ('Pending', 'In Progress', 'Completed', 'Rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.onboarding_doc_status AS ENUM ('Requested', 'Submitted', 'Verified', 'Rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Onboarding Templates
CREATE TABLE IF NOT EXISTS public.onboarding_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  position_id UUID REFERENCES public.positions(id) ON DELETE SET NULL,
  employment_type_id UUID REFERENCES public.employment_types(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.onboarding_template_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.onboarding_templates(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  stage_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.onboarding_template_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_stage_id UUID NOT NULL REFERENCES public.onboarding_template_stages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  responsible_role TEXT NOT NULL DEFAULT 'HR Staff',
  default_due_offset_days INTEGER NOT NULL DEFAULT 0,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  requires_document BOOLEAN NOT NULL DEFAULT FALSE,
  document_category TEXT,
  task_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Onboarding Records (supports both existing employees and preboarding new hires)
CREATE TABLE IF NOT EXISTS public.onboarding_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  hire_name TEXT NOT NULL,
  hire_email TEXT NOT NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT,
  department_id UUID REFERENCES public.departments(id) ON DELETE RESTRICT,
  position_id UUID REFERENCES public.positions(id) ON DELETE RESTRICT,
  employment_type_id UUID REFERENCES public.employment_types(id) ON DELETE SET NULL,
  hire_date DATE NOT NULL,
  first_working_day DATE NOT NULL,
  coordinator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  template_id UUID REFERENCES public.onboarding_templates(id) ON DELETE SET NULL,
  status public.onboarding_status NOT NULL DEFAULT 'Draft',
  notes TEXT,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_onboarding_dates CHECK (first_working_day >= hire_date)
);

-- 4. Onboarding Stages & Checklist Tasks
CREATE TABLE IF NOT EXISTS public.onboarding_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  onboarding_id UUID NOT NULL REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  stage_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.onboarding_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  onboarding_id UUID NOT NULL REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  stage_id UUID NOT NULL REFERENCES public.onboarding_stages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  responsible_role TEXT NOT NULL DEFAULT 'HR Staff',
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date DATE,
  status public.onboarding_task_status NOT NULL DEFAULT 'Pending',
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  requires_document BOOLEAN NOT NULL DEFAULT FALSE,
  document_path TEXT,
  reviewer_comments TEXT,
  completed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  task_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Onboarding Documents
CREATE TABLE IF NOT EXISTS public.onboarding_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  onboarding_id UUID NOT NULL REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.onboarding_tasks(id) ON DELETE SET NULL,
  document_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Employment Requirement',
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  storage_bucket TEXT NOT NULL DEFAULT 'onboarding-documents',
  storage_path TEXT,
  mime_type TEXT,
  file_size_bytes BIGINT,
  submission_status public.onboarding_doc_status NOT NULL DEFAULT 'Requested',
  reviewer_comments TEXT,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Onboarding Approvals & Activity Logs
CREATE TABLE IF NOT EXISTS public.onboarding_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  onboarding_id UUID NOT NULL REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  approver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision TEXT NOT NULL,
  previous_status public.onboarding_status,
  new_status public.onboarding_status NOT NULL,
  remarks TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.onboarding_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  onboarding_id UUID NOT NULL REFERENCES public.onboarding_records(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_onb_records_company_status ON public.onboarding_records(company_id, status);
CREATE INDEX IF NOT EXISTS idx_onb_records_employee ON public.onboarding_records(employee_id);
CREATE INDEX IF NOT EXISTS idx_onb_records_dept ON public.onboarding_records(department_id);
CREATE INDEX IF NOT EXISTS idx_onb_stages_onb ON public.onboarding_stages(onboarding_id, stage_order);
CREATE INDEX IF NOT EXISTS idx_onb_tasks_onb_stage ON public.onboarding_tasks(onboarding_id, stage_id, task_order);
CREATE INDEX IF NOT EXISTS idx_onb_tasks_due_status ON public.onboarding_tasks(due_date, status);
CREATE INDEX IF NOT EXISTS idx_onb_docs_onb ON public.onboarding_documents(onboarding_id, submission_status);
CREATE INDEX IF NOT EXISTS idx_onb_activity_onb ON public.onboarding_activity_logs(onboarding_id, created_at DESC);

-- 8. Permissions & Role Grants
INSERT INTO public.permissions (code, module, description) VALUES
  ('onboarding.view', 'Onboarding', 'View employee onboarding records'),
  ('onboarding.manage', 'Onboarding', 'Create and manage onboarding records, tasks, and documents'),
  ('onboarding.approve', 'Onboarding', 'Approve and complete employee onboarding processes'),
  ('onboarding.templates', 'Onboarding', 'Create and configure reusable onboarding templates')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id, scope_type)
SELECT r.id, p.id, CASE WHEN r.slug IN ('super_admin', 'group_hr_director') THEN 'all_companies' ELSE 'selected_companies' END
FROM public.roles r
JOIN public.permissions p ON (
  (r.slug IN ('super_admin', 'group_hr_director', 'hr_admin') AND p.code IN ('onboarding.view', 'onboarding.manage', 'onboarding.approve', 'onboarding.templates'))
  OR (r.slug = 'affiliate_hr_admin' AND p.code IN ('onboarding.view', 'onboarding.manage', 'onboarding.approve', 'onboarding.templates'))
  OR (r.slug = 'hr_staff' AND p.code IN ('onboarding.view', 'onboarding.manage'))
  OR (r.slug IN ('department_manager', 'supervisor') AND p.code IN ('onboarding.view'))
)
ON CONFLICT DO NOTHING;

-- 9. Private Storage Bucket for Onboarding Documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'onboarding-documents',
  'onboarding-documents',
  FALSE,
  10485760,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 10. Non-recursive RLS Access Helper
CREATE OR REPLACE FUNCTION public.can_access_onboarding(p_onboarding_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.onboarding_records r
    LEFT JOIN public.profiles me ON me.id = auth.uid()
    WHERE r.id = p_onboarding_id
      AND (
        public.has_any_role(ARRAY['super_admin', 'group_hr_director'])
        OR (
          public.has_any_role(ARRAY['hr_admin', 'affiliate_hr_admin', 'hr_staff'])
          AND (
            r.company_id IS NULL
            OR NOT EXISTS (SELECT 1 FROM public.user_company_scopes ucs WHERE ucs.user_id = auth.uid())
            OR EXISTS (SELECT 1 FROM public.user_company_scopes ucs WHERE ucs.user_id = auth.uid() AND ucs.company_id = r.company_id)
          )
        )
        OR r.coordinator_id = auth.uid()
        OR r.manager_id = public.current_employee_id()
        OR (public.has_any_role(ARRAY['department_manager', 'supervisor']) AND r.department_id = public.current_department_id())
        OR r.employee_id = public.current_employee_id()
        OR (me.email IS NOT NULL AND LOWER(me.email) = LOWER(r.hire_email))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_onboarding(p_company_id UUID DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_any_role(ARRAY['super_admin', 'group_hr_director'])
    OR (
      public.has_any_role(ARRAY['hr_admin', 'affiliate_hr_admin', 'hr_staff'])
      AND (
        p_company_id IS NULL
        OR NOT EXISTS (SELECT 1 FROM public.user_company_scopes ucs WHERE ucs.user_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.user_company_scopes ucs WHERE ucs.user_id = auth.uid() AND ucs.company_id = p_company_id)
      )
    );
$$;

-- 11. Enable RLS & Policies
ALTER TABLE public.onboarding_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_template_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_template_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_activity_logs ENABLE ROW LEVEL SECURITY;

-- Templates
CREATE POLICY "onb_templates_select" ON public.onboarding_templates FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin', 'hr_staff', 'department_manager']));
CREATE POLICY "onb_templates_manage" ON public.onboarding_templates FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']));

CREATE POLICY "onb_tpl_stages_select" ON public.onboarding_template_stages FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin', 'hr_staff', 'department_manager']));
CREATE POLICY "onb_tpl_stages_manage" ON public.onboarding_template_stages FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']));

CREATE POLICY "onb_tpl_tasks_select" ON public.onboarding_template_tasks FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin', 'hr_staff', 'department_manager']));
CREATE POLICY "onb_tpl_tasks_manage" ON public.onboarding_template_tasks FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']));

-- Onboarding Records
CREATE POLICY "onb_records_select" ON public.onboarding_records FOR SELECT TO authenticated
  USING (public.can_access_onboarding(id));
CREATE POLICY "onb_records_insert" ON public.onboarding_records FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_onboarding(company_id));
CREATE POLICY "onb_records_update" ON public.onboarding_records FOR UPDATE TO authenticated
  USING (public.can_manage_onboarding(company_id))
  WITH CHECK (public.can_manage_onboarding(company_id));
CREATE POLICY "onb_records_delete" ON public.onboarding_records FOR DELETE TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin']) AND status = 'Draft');

-- Stages, Tasks, Documents, Approvals, Activity Logs
CREATE POLICY "onb_stages_select" ON public.onboarding_stages FOR SELECT TO authenticated
  USING (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_stages_manage" ON public.onboarding_stages FOR ALL TO authenticated
  USING (public.can_manage_onboarding((SELECT company_id FROM public.onboarding_records WHERE id = onboarding_id)))
  WITH CHECK (public.can_manage_onboarding((SELECT company_id FROM public.onboarding_records WHERE id = onboarding_id)));

CREATE POLICY "onb_tasks_select" ON public.onboarding_tasks FOR SELECT TO authenticated
  USING (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_tasks_insert" ON public.onboarding_tasks FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_onboarding((SELECT company_id FROM public.onboarding_records WHERE id = onboarding_id)));
CREATE POLICY "onb_tasks_update" ON public.onboarding_tasks FOR UPDATE TO authenticated
  USING (public.can_access_onboarding(onboarding_id))
  WITH CHECK (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_tasks_delete" ON public.onboarding_tasks FOR DELETE TO authenticated
  USING (public.can_manage_onboarding((SELECT company_id FROM public.onboarding_records WHERE id = onboarding_id)));

CREATE POLICY "onb_docs_select" ON public.onboarding_documents FOR SELECT TO authenticated
  USING (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_docs_insert" ON public.onboarding_documents FOR INSERT TO authenticated
  WITH CHECK (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_docs_update" ON public.onboarding_documents FOR UPDATE TO authenticated
  USING (public.can_access_onboarding(onboarding_id))
  WITH CHECK (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_docs_delete" ON public.onboarding_documents FOR DELETE TO authenticated
  USING (public.can_manage_onboarding((SELECT company_id FROM public.onboarding_records WHERE id = onboarding_id)));

CREATE POLICY "onb_approvals_select" ON public.onboarding_approvals FOR SELECT TO authenticated
  USING (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_approvals_insert" ON public.onboarding_approvals FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_onboarding((SELECT company_id FROM public.onboarding_records WHERE id = onboarding_id)));

CREATE POLICY "onb_activity_select" ON public.onboarding_activity_logs FOR SELECT TO authenticated
  USING (public.can_access_onboarding(onboarding_id));
CREATE POLICY "onb_activity_insert" ON public.onboarding_activity_logs FOR INSERT TO authenticated
  WITH CHECK (public.can_access_onboarding(onboarding_id));

-- Storage RLS for onboarding-documents (folder structure: <onboarding_id>/<file>)
CREATE POLICY "storage_onb_docs_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'onboarding-documents'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_access_onboarding(((storage.foldername(name))[1])::uuid)
  );
CREATE POLICY "storage_onb_docs_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'onboarding-documents'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_access_onboarding(((storage.foldername(name))[1])::uuid)
  );
CREATE POLICY "storage_onb_docs_update" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'onboarding-documents'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.can_access_onboarding(((storage.foldername(name))[1])::uuid)
  );

-- 12. Transactional RPCs
CREATE OR REPLACE FUNCTION public.initialize_onboarding_from_template(
  p_onboarding_id UUID,
  p_template_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.onboarding_records;
  v_stage RECORD;
  v_task RECORD;
  v_new_stage_id UUID;
  v_new_task_id UUID;
  v_tpl_id UUID;
BEGIN
  SELECT * INTO v_rec FROM public.onboarding_records WHERE id = p_onboarding_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Onboarding record not found';
  END IF;
  IF NOT public.can_manage_onboarding(v_rec.company_id) THEN
    RAISE EXCEPTION 'Not authorized to initialize onboarding checklist';
  END IF;

  -- Avoid duplicate initialization if stages already exist
  IF EXISTS (SELECT 1 FROM public.onboarding_stages WHERE onboarding_id = p_onboarding_id) THEN
    RETURN;
  END IF;

  v_tpl_id := COALESCE(p_template_id, v_rec.template_id);
  IF v_tpl_id IS NULL THEN
    SELECT id INTO v_tpl_id
    FROM public.onboarding_templates
    WHERE is_active = TRUE
    ORDER BY (company_id = v_rec.company_id) DESC NULLS LAST, created_at ASC
    LIMIT 1;
  END IF;

  IF v_tpl_id IS NOT NULL THEN
    FOR v_stage IN
      SELECT * FROM public.onboarding_template_stages
      WHERE template_id = v_tpl_id
      ORDER BY stage_order ASC
    LOOP
      INSERT INTO public.onboarding_stages (onboarding_id, name, description, stage_order)
      VALUES (p_onboarding_id, v_stage.name, v_stage.description, v_stage.stage_order)
      RETURNING id INTO v_new_stage_id;

      FOR v_task IN
        SELECT * FROM public.onboarding_template_tasks
        WHERE template_stage_id = v_stage.id
        ORDER BY task_order ASC
      LOOP
        INSERT INTO public.onboarding_tasks (
          onboarding_id, stage_id, title, description, responsible_role,
          assigned_to, due_date, is_required, requires_document, task_order
        ) VALUES (
          p_onboarding_id,
          v_new_stage_id,
          v_task.title,
          v_task.description,
          v_task.responsible_role,
          CASE WHEN v_task.responsible_role IN ('HR Admin', 'HR Staff') THEN v_rec.coordinator_id ELSE NULL END,
          v_rec.first_working_day + v_task.default_due_offset_days,
          v_task.is_required,
          v_task.requires_document,
          v_task.task_order
        )
        RETURNING id INTO v_new_task_id;

        IF v_task.requires_document THEN
          INSERT INTO public.onboarding_documents (
            onboarding_id, task_id, document_name, category, is_required
          ) VALUES (
            p_onboarding_id,
            v_new_task_id,
            v_task.title,
            COALESCE(v_task.document_category, 'Employment Requirement'),
            v_task.is_required
          );
        END IF;
      END LOOP;
    END LOOP;
  END IF;

  INSERT INTO public.onboarding_activity_logs (onboarding_id, actor_id, action, details)
  VALUES (p_onboarding_id, auth.uid(), 'Checklist Initialized', 'Onboarding stages and tasks generated from template.');

  IF v_rec.coordinator_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_id, title, message, module, reference_id)
    VALUES (
      v_rec.coordinator_id,
      'New onboarding assigned',
      'You were assigned as onboarding coordinator for ' || v_rec.hire_name || '.',
      'Onboarding',
      p_onboarding_id
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_onboarding_status(
  p_onboarding_id UUID,
  p_next_status public.onboarding_status,
  p_remarks TEXT DEFAULT NULL
)
RETURNS public.onboarding_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.onboarding_records;
  v_incomplete_tasks INTEGER;
  v_unverified_docs INTEGER;
  v_emp_profile UUID;
BEGIN
  SELECT * INTO v_rec FROM public.onboarding_records WHERE id = p_onboarding_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Onboarding record not found';
  END IF;

  IF NOT public.can_manage_onboarding(v_rec.company_id) THEN
    RAISE EXCEPTION 'Not authorized to change onboarding status';
  END IF;

  IF p_next_status = 'Completed' THEN
    IF NOT public.has_any_role(ARRAY['super_admin', 'group_hr_director', 'hr_admin', 'affiliate_hr_admin']) THEN
      RAISE EXCEPTION 'Only authorized HR administrators or Super Admin can approve and complete onboarding';
    END IF;

    SELECT COUNT(*) INTO v_incomplete_tasks
    FROM public.onboarding_tasks
    WHERE onboarding_id = p_onboarding_id AND is_required = TRUE AND status <> 'Completed';

    IF v_incomplete_tasks > 0 THEN
      RAISE EXCEPTION 'Cannot complete onboarding: % required checklist task(s) remain incomplete', v_incomplete_tasks;
    END IF;

    SELECT COUNT(*) INTO v_unverified_docs
    FROM public.onboarding_documents
    WHERE onboarding_id = p_onboarding_id AND is_required = TRUE AND submission_status <> 'Verified';

    IF v_unverified_docs > 0 THEN
      RAISE EXCEPTION 'Cannot complete onboarding: % required document(s) are not yet verified', v_unverified_docs;
    END IF;
  END IF;

  UPDATE public.onboarding_records
  SET status = p_next_status,
      approved_by = CASE WHEN p_next_status = 'Completed' THEN auth.uid() ELSE approved_by END,
      approved_at = CASE WHEN p_next_status = 'Completed' THEN NOW() ELSE approved_at END,
      completed_at = CASE WHEN p_next_status = 'Completed' THEN NOW() ELSE completed_at END,
      archived_at = CASE WHEN p_next_status = 'Archived' THEN NOW() ELSE archived_at END,
      updated_at = NOW()
  WHERE id = p_onboarding_id
  RETURNING * INTO v_rec;

  INSERT INTO public.onboarding_approvals (onboarding_id, approver_id, decision, previous_status, new_status, remarks)
  VALUES (p_onboarding_id, auth.uid(), p_next_status::TEXT, v_rec.status, p_next_status, p_remarks);

  INSERT INTO public.onboarding_activity_logs (onboarding_id, actor_id, action, details)
  VALUES (
    p_onboarding_id,
    auth.uid(),
    'Status Changed to ' || p_next_status::TEXT,
    COALESCE(NULLIF(TRIM(p_remarks), ''), 'Lifecycle transition recorded.')
  );

  IF v_rec.employee_id IS NOT NULL THEN
    SELECT profile_id INTO v_emp_profile FROM public.employees WHERE id = v_rec.employee_id;
    IF v_emp_profile IS NOT NULL THEN
      INSERT INTO public.notifications (recipient_id, title, message, module, reference_id)
      VALUES (
        v_emp_profile,
        'Onboarding status updated',
        'Your onboarding status is now ' || p_next_status::TEXT || '.',
        'Onboarding',
        p_onboarding_id
      );
    END IF;
  END IF;

  RETURN v_rec;
END;
$$;

CREATE OR REPLACE FUNCTION public.convert_preboarding_to_employee(p_onboarding_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec public.onboarding_records;
  v_emp_id UUID;
  v_parts TEXT[];
  v_first TEXT;
  v_last TEXT;
  v_middle TEXT;
BEGIN
  SELECT * INTO v_rec FROM public.onboarding_records WHERE id = p_onboarding_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Onboarding record not found';
  END IF;
  IF NOT public.can_manage_onboarding(v_rec.company_id) THEN
    RAISE EXCEPTION 'Not authorized to convert preboarding record';
  END IF;
  IF v_rec.employee_id IS NOT NULL THEN
    RETURN v_rec.employee_id;
  END IF;

  -- Reuse existing employee if work_email already exists (no duplicates)
  SELECT id INTO v_emp_id FROM public.employees WHERE LOWER(work_email) = LOWER(v_rec.hire_email) LIMIT 1;

  IF v_emp_id IS NULL THEN
    IF v_rec.department_id IS NULL OR v_rec.position_id IS NULL THEN
      RAISE EXCEPTION 'Department and position must be assigned before converting to an employee record';
    END IF;

    v_parts := regexp_split_to_array(TRIM(v_rec.hire_name), '\s+');
    v_first := v_parts[1];
    v_last := CASE WHEN array_length(v_parts, 1) > 1 THEN v_parts[array_length(v_parts, 1)] ELSE '-' END;
    v_middle := CASE WHEN array_length(v_parts, 1) > 2 THEN array_to_string(v_parts[2:array_length(v_parts, 1)-1], ' ') ELSE NULL END;

    INSERT INTO public.employees (
      first_name, middle_name, last_name, work_email,
      company_id, department_id, position_id, employment_type_id,
      supervisor_id, employment_status, hire_date, notes
    ) VALUES (
      v_first, v_middle, v_last, LOWER(v_rec.hire_email),
      v_rec.company_id, v_rec.department_id, v_rec.position_id, v_rec.employment_type_id,
      v_rec.manager_id, 'Probationary', v_rec.hire_date, 'Created from Employee Onboarding'
    )
    RETURNING id INTO v_emp_id;
  END IF;

  UPDATE public.onboarding_records
  SET employee_id = v_emp_id, updated_at = NOW()
  WHERE id = p_onboarding_id;

  INSERT INTO public.onboarding_activity_logs (onboarding_id, actor_id, action, details)
  VALUES (p_onboarding_id, auth.uid(), 'Converted to Employee', 'Linked official employee record.');

  RETURN v_emp_id;
END;
$$;

-- 13. Seed Standard Reusable Onboarding Template (5 Configurable Stages — no fabricated employee records)
DO $$
DECLARE
  v_tpl_id UUID;
  v_s1 UUID;
  v_s2 UUID;
  v_s3 UUID;
  v_s4 UUID;
  v_s5 UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.onboarding_templates WHERE name = 'Standard Employee Onboarding') THEN
    INSERT INTO public.onboarding_templates (name, description, is_active)
    VALUES ('Standard Employee Onboarding', 'Default 5-stage corporate onboarding checklist covering preboarding, orientation, statutory documentation, training, and final HR approval.', TRUE)
    RETURNING id INTO v_tpl_id;

    INSERT INTO public.onboarding_template_stages (template_id, name, description, stage_order)
    VALUES (v_tpl_id, 'Stage 1 — Preboarding', 'Preparation prior to the employee''s first working day.', 1)
    RETURNING id INTO v_s1;

    INSERT INTO public.onboarding_template_tasks (template_stage_id, title, responsible_role, default_due_offset_days, is_required, requires_document, document_category, task_order) VALUES
      (v_s1, 'Prepare employment documents', 'HR Staff', -5, TRUE, FALSE, NULL, 1),
      (v_s1, 'Collect required employee information', 'Employee', -4, TRUE, TRUE, 'Preboarding', 2),
      (v_s1, 'Verify submitted documents', 'HR Staff', -3, TRUE, FALSE, NULL, 3),
      (v_s1, 'Prepare employment contract', 'HR Admin', -2, TRUE, FALSE, NULL, 4),
      (v_s1, 'Complete contract signing', 'Employee', -1, TRUE, TRUE, 'Employment Contract', 5),
      (v_s1, 'Prepare employee records', 'HR Staff', -1, TRUE, FALSE, NULL, 6);

    INSERT INTO public.onboarding_template_stages (template_id, name, description, stage_order)
    VALUES (v_tpl_id, 'Stage 2 — First Day', 'Orientation, introductions, and workplace setup.', 2)
    RETURNING id INTO v_s2;

    INSERT INTO public.onboarding_template_tasks (template_stage_id, title, responsible_role, default_due_offset_days, is_required, requires_document, document_category, task_order) VALUES
      (v_s2, 'Conduct company orientation', 'HR Staff', 0, TRUE, FALSE, NULL, 1),
      (v_s2, 'Introduce company policies', 'HR Staff', 0, TRUE, FALSE, NULL, 2),
      (v_s2, 'Introduce department and team', 'Department Manager', 0, TRUE, FALSE, NULL, 3),
      (v_s2, 'Explain workplace rules', 'Department Manager', 0, TRUE, FALSE, NULL, 4),
      (v_s2, 'Provide employee identification', 'HR Staff', 1, TRUE, FALSE, NULL, 5),
      (v_s2, 'Provide workstation and equipment', 'HR Staff', 0, FALSE, FALSE, NULL, 6);

    INSERT INTO public.onboarding_template_stages (template_id, name, description, stage_order)
    VALUES (v_tpl_id, 'Stage 3 — Documentation', 'Statutory and company-required documentation.', 3)
    RETURNING id INTO v_s3;

    INSERT INTO public.onboarding_template_tasks (template_stage_id, title, responsible_role, default_due_offset_days, is_required, requires_document, document_category, task_order) VALUES
      (v_s3, 'Complete employee information form', 'Employee', 3, TRUE, TRUE, 'Personal Information', 1),
      (v_s3, 'Submit government identification and requirements', 'Employee', 5, TRUE, TRUE, 'Government ID', 2),
      (v_s3, 'Submit SSS information', 'Employee', 5, TRUE, TRUE, 'Statutory — SSS', 3),
      (v_s3, 'Submit PhilHealth information', 'Employee', 5, TRUE, TRUE, 'Statutory — PhilHealth', 4),
      (v_s3, 'Submit Pag-IBIG information', 'Employee', 5, TRUE, TRUE, 'Statutory — Pag-IBIG', 5),
      (v_s3, 'Submit BIR requirements', 'Employee', 7, TRUE, TRUE, 'Statutory — BIR', 6),
      (v_s3, 'Complete other company-required documents', 'Employee', 7, FALSE, TRUE, 'Company Compliance', 7);

    INSERT INTO public.onboarding_template_stages (template_id, name, description, stage_order)
    VALUES (v_tpl_id, 'Stage 4 — Training and Integration', 'Role orientation, systems access, and initial training.', 4)
    RETURNING id INTO v_s4;

    INSERT INTO public.onboarding_template_tasks (template_stage_id, title, responsible_role, default_due_offset_days, is_required, requires_document, document_category, task_order) VALUES
      (v_s4, 'Conduct job orientation', 'Department Manager', 3, TRUE, FALSE, NULL, 1),
      (v_s4, 'Assign initial training', 'Department Manager', 5, TRUE, FALSE, NULL, 2),
      (v_s4, 'Explain responsibilities and expectations', 'Department Manager', 5, TRUE, FALSE, NULL, 3),
      (v_s4, 'Introduce relevant systems and tools', 'Department Manager', 5, TRUE, FALSE, NULL, 4),
      (v_s4, 'Complete initial training requirements', 'Employee', 14, TRUE, FALSE, NULL, 5);

    INSERT INTO public.onboarding_template_stages (template_id, name, description, stage_order)
    VALUES (v_tpl_id, 'Stage 5 — Completion', 'Final verification, manager sign-off, and HR approval.', 5)
    RETURNING id INTO v_s5;

    INSERT INTO public.onboarding_template_tasks (template_stage_id, title, responsible_role, default_due_offset_days, is_required, requires_document, document_category, task_order) VALUES
      (v_s5, 'HR reviews onboarding requirements', 'HR Staff', 15, TRUE, FALSE, NULL, 1),
      (v_s5, 'Manager confirms employee orientation', 'Department Manager', 15, TRUE, FALSE, NULL, 2),
      (v_s5, 'Resolve outstanding requirements', 'HR Staff', 18, TRUE, FALSE, NULL, 3),
      (v_s5, 'Final HR approval', 'HR Admin', 20, TRUE, FALSE, NULL, 4),
      (v_s5, 'Mark onboarding as completed', 'HR Admin', 20, TRUE, FALSE, NULL, 5);
  END IF;
END $$;
