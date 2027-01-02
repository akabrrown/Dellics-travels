-- 1. KNOWLEDGE HUB: CATEGORIES, SECTIONS, LINKS, ATTACHMENTS & ASSIGNMENTS
CREATE TABLE IF NOT EXISTS hr_knowledge_categories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO hr_knowledge_categories (name, sort_order) VALUES
  ('SOP / Guide', 1),
  ('Training', 2),
  ('Exam preparation', 3),
  ('Policies & forms', 4),
  ('Other', 5)
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS hr_knowledge_sections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE hr_knowledge_articles
  ADD COLUMN IF NOT EXISTS section_id TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS links JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'hr_knowledge_articles_section_id_fkey'
  ) THEN
    ALTER TABLE hr_knowledge_articles
      ADD CONSTRAINT hr_knowledge_articles_section_id_fkey
      FOREIGN KEY (section_id) REFERENCES hr_knowledge_sections(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS hr_knowledge_assignments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  employee_id TEXT NOT NULL REFERENCES hr_employees(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES hr_knowledge_articles(id) ON DELETE CASCADE,
  section_id TEXT REFERENCES hr_knowledge_sections(id) ON DELETE SET NULL,
  due_date DATE,
  assigned_by TEXT,
  notified_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT hr_knowledge_assignments_emp_art_unique UNIQUE (employee_id, article_id)
);

-- 2. ATTENDANCE: CLOCK IN / CLOCK OUT
CREATE TABLE IF NOT EXISTS hr_attendance_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  employee_id TEXT NOT NULL REFERENCES hr_employees(id) ON DELETE RESTRICT,
  work_date DATE NOT NULL,
  clock_in_at TIMESTAMPTZ,
  clock_out_at TIMESTAMPTZ,
  total_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'ON_TIME',
  device_info TEXT,
  ip_address TEXT,
  original_clock_in_at TIMESTAMPTZ,
  original_clock_out_at TIMESTAMPTZ,
  correction_reason TEXT,
  corrected_by TEXT,
  corrected_at TIMESTAMPTZ,
  clock_in_reminded_at TIMESTAMPTZ,
  clock_out_reminded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT hr_attendance_emp_date_unique UNIQUE (employee_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_hr_attendance_work_date ON hr_attendance_records(work_date);

-- 3. DOCUMENT REQUESTS: REVIEW & REMINDER FIELDS
ALTER TABLE hr_document_requests
  ADD COLUMN IF NOT EXISTS review_note TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_2d_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_due_sent_at TIMESTAMPTZ;

-- 4. ENABLE ROW LEVEL SECURITY ON NEW TABLES
ALTER TABLE hr_knowledge_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_knowledge_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_knowledge_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_attendance_records ENABLE ROW LEVEL SECURITY;
