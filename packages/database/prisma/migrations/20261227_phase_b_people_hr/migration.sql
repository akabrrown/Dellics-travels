-- ============================================================
-- PHASE B: People & HR (Core)
-- Additions only. All new tables have RLS enabled.
-- ============================================================

-- 1. HR Workspace Settings (working days, hours, company HR defaults)
CREATE TABLE IF NOT EXISTS "hr_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "working_days" JSONB NOT NULL DEFAULT '["MON","TUE","WED","THU","FRI"]'::jsonb,
  "work_start_time" TEXT NOT NULL DEFAULT '08:30',
  "work_end_time" TEXT NOT NULL DEFAULT '17:00',
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Accra',
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_settings_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_settings" ENABLE ROW LEVEL SECURITY;

-- 2. Departments & Job Titles
CREATE TABLE IF NOT EXISTS "hr_departments" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL UNIQUE,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_departments_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_departments" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_job_titles" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "title" TEXT NOT NULL UNIQUE,
  "department_id" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_job_titles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_job_titles_dept_fkey" FOREIGN KEY ("department_id") REFERENCES "hr_departments"("id") ON DELETE SET NULL
);
ALTER TABLE "hr_job_titles" ENABLE ROW LEVEL SECURITY;

-- 3. Employees Directory
CREATE TABLE IF NOT EXISTS "hr_employees" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "user_id" TEXT UNIQUE,
  "employee_code" TEXT UNIQUE,
  "full_name" TEXT NOT NULL,
  "photo_url" TEXT,
  "work_email" TEXT NOT NULL UNIQUE,
  "phone" TEXT,
  "department_id" TEXT,
  "department_name" TEXT,
  "job_title" TEXT NOT NULL,
  "manager_id" TEXT,
  "start_date" DATE,
  "employment_type" TEXT NOT NULL DEFAULT 'FULL_TIME',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "emergency_contact_name" TEXT,
  "emergency_contact_phone" TEXT,
  "emergency_contact_relation" TEXT,
  "documents" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_employees_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_employees_user_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL,
  CONSTRAINT "hr_employees_dept_fkey" FOREIGN KEY ("department_id") REFERENCES "hr_departments"("id") ON DELETE SET NULL,
  CONSTRAINT "hr_employees_mgr_fkey" FOREIGN KEY ("manager_id") REFERENCES "hr_employees"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "hr_employees_status_idx" ON "hr_employees" ("status");
CREATE INDEX IF NOT EXISTS "hr_employees_dept_idx" ON "hr_employees" ("department_id");
ALTER TABLE "hr_employees" ENABLE ROW LEVEL SECURITY;

-- 4. Time & Leave (Leave Types, Holidays, Requests)
CREATE TABLE IF NOT EXISTS "hr_leave_types" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL UNIQUE,
  "code" TEXT NOT NULL UNIQUE,
  "days_per_year" INT NOT NULL DEFAULT 0,
  "is_paid" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_leave_types_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_leave_types" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_public_holidays" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL,
  "holiday_date" DATE NOT NULL UNIQUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_public_holidays_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_public_holidays" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_leave_requests" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "leave_type_id" TEXT NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "days_requested" NUMERIC(5,1) NOT NULL,
  "reason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" TEXT,
  "reviewed_by_name" TEXT,
  "review_notes" TEXT,
  "reviewed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_leave_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_leave_requests_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE CASCADE,
  CONSTRAINT "hr_leave_requests_type_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "hr_leave_types"("id") ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS "hr_leave_requests_emp_idx" ON "hr_leave_requests" ("employee_id", "status");
ALTER TABLE "hr_leave_requests" ENABLE ROW LEVEL SECURITY;

-- 5. HR Operations (Onboarding/Offboarding Checklists & Document Requests)
CREATE TABLE IF NOT EXISTS "hr_checklists" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'ONBOARDING',
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_checklists_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_checklists_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE CASCADE
);
ALTER TABLE "hr_checklists" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_checklist_tasks" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "checklist_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "owner_name" TEXT,
  "due_date" DATE,
  "is_completed" BOOLEAN NOT NULL DEFAULT false,
  "completed_at" TIMESTAMPTZ,
  "completed_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_checklist_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_checklist_tasks_list_fkey" FOREIGN KEY ("checklist_id") REFERENCES "hr_checklists"("id") ON DELETE CASCADE
);
ALTER TABLE "hr_checklist_tasks" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_document_requests" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "document_name" TEXT NOT NULL,
  "notes" TEXT,
  "due_date" DATE,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "attachment" JSONB,
  "requested_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_document_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_document_requests_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE CASCADE
);
ALTER TABLE "hr_document_requests" ENABLE ROW LEVEL SECURITY;

-- 6. Policy Governance & Acknowledgements
CREATE TABLE IF NOT EXISTS "hr_policies" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "title" TEXT NOT NULL,
  "version" TEXT NOT NULL DEFAULT '1.0',
  "effective_date" DATE NOT NULL,
  "summary" TEXT,
  "attachment" JSONB NOT NULL,
  "requires_ack" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_policies_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_policies" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_policy_acknowledgements" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "policy_id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "acknowledged_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_policy_ack_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_policy_ack_unique" UNIQUE ("policy_id", "employee_id"),
  CONSTRAINT "hr_policy_ack_policy_fkey" FOREIGN KEY ("policy_id") REFERENCES "hr_policies"("id") ON DELETE CASCADE,
  CONSTRAINT "hr_policy_ack_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE CASCADE
);
ALTER TABLE "hr_policy_acknowledgements" ENABLE ROW LEVEL SECURITY;

-- 7. Knowledge Hub
CREATE TABLE IF NOT EXISTS "hr_knowledge_articles" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'General',
  "content" TEXT NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT '{}'::text[],
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  "author_name" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_knowledge_articles_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_knowledge_articles_cat_idx" ON "hr_knowledge_articles" ("category");
ALTER TABLE "hr_knowledge_articles" ENABLE ROW LEVEL SECURITY;

-- 8. Hiring (Job Openings & Applicants)
CREATE TABLE IF NOT EXISTS "hr_job_openings" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "title" TEXT NOT NULL,
  "department_id" TEXT,
  "department_name" TEXT,
  "employment_type" TEXT NOT NULL DEFAULT 'FULL_TIME',
  "location" TEXT NOT NULL DEFAULT 'Tema / Accra, Ghana',
  "description" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_job_openings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_job_openings_dept_fkey" FOREIGN KEY ("department_id") REFERENCES "hr_departments"("id") ON DELETE SET NULL
);
ALTER TABLE "hr_job_openings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_job_applicants" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "job_id" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "stage" TEXT NOT NULL DEFAULT 'APPLIED',
  "cv_attachment" JSONB,
  "interview_notes" TEXT,
  "hired_employee_id" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_job_applicants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_job_applicants_job_fkey" FOREIGN KEY ("job_id") REFERENCES "hr_job_openings"("id") ON DELETE CASCADE,
  CONSTRAINT "hr_job_applicants_emp_fkey" FOREIGN KEY ("hired_employee_id") REFERENCES "hr_employees"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "hr_job_applicants_job_stage_idx" ON "hr_job_applicants" ("job_id", "stage");
ALTER TABLE "hr_job_applicants" ENABLE ROW LEVEL SECURITY;
