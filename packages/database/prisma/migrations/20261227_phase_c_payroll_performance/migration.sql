-- ============================================================
-- PHASE C: Payroll, Performance & HR Insights
-- Additions only. All new tables have RLS enabled.
-- Foreign keys to employees, runs, and cycles use ON DELETE RESTRICT.
-- All money columns use NUMERIC(12,2) for exact decimal math.
-- ============================================================

-- 1. Configurable Payroll Settings (No hardcoded SSNIT or PAYE rates)
CREATE TABLE IF NOT EXISTS "hr_payroll_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "ssnit_employee_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_employer_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "paye_brackets" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "updated_by" TEXT,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_payroll_settings_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_payroll_settings" ENABLE ROW LEVEL SECURITY;

-- 2. Employee Compensation Profiles (Protected by hr.payroll.view_salaries)
CREATE TABLE IF NOT EXISTS "hr_employee_compensations" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL UNIQUE,
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "basic_salary" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "default_allowances" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "default_deductions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "payment_method" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
  "bank_name" TEXT,
  "account_number" TEXT,
  "momo_number" TEXT,
  "updated_by" TEXT,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_emp_comp_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_emp_comp_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE RESTRICT
);
ALTER TABLE "hr_employee_compensations" ENABLE ROW LEVEL SECURITY;

-- 3. Monthly Payroll Runs & Items
CREATE TABLE IF NOT EXISTS "hr_payroll_runs" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "period_month" TEXT NOT NULL UNIQUE,
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "total_gross" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total_ssnit_employee" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total_ssnit_employer" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total_paye" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total_deductions" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total_net" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "finance_entry_id" TEXT UNIQUE,
  "approved_by" TEXT,
  "approved_at" TIMESTAMPTZ,
  "paid_by" TEXT,
  "paid_at" TIMESTAMPTZ,
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_payroll_runs_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_payroll_runs" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_payroll_items" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "run_id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "employee_name" TEXT NOT NULL,
  "work_email" TEXT NOT NULL,
  "basic_salary" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "allowances_total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "allowances_detail" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "deductions_total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "deductions_detail" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "ssnit_employee" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "ssnit_employer" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "paye_tax" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "gross_pay" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "net_pay" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "payslip_sent_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_payroll_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_payroll_items_run_emp_unique" UNIQUE ("run_id", "employee_id"),
  CONSTRAINT "hr_payroll_items_run_fkey" FOREIGN KEY ("run_id") REFERENCES "hr_payroll_runs"("id") ON DELETE RESTRICT,
  CONSTRAINT "hr_payroll_items_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE RESTRICT
);
ALTER TABLE "hr_payroll_items" ENABLE ROW LEVEL SECURITY;

-- 4. Performance Management (Cycles, Goals, Reviews)
CREATE TABLE IF NOT EXISTS "hr_review_cycles" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "title" TEXT NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_review_cycles_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_review_cycles" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "hr_performance_reviews" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "cycle_id" TEXT NOT NULL,
  "employee_id" TEXT NOT NULL,
  "goals" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "self_review_text" TEXT,
  "self_rating" INT,
  "self_submitted_at" TIMESTAMPTZ,
  "manager_rating" INT,
  "manager_comments" TEXT,
  "reviewed_by" TEXT,
  "reviewed_at" TIMESTAMPTZ,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_perf_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_perf_reviews_cycle_emp_unique" UNIQUE ("cycle_id", "employee_id"),
  CONSTRAINT "hr_perf_reviews_cycle_fkey" FOREIGN KEY ("cycle_id") REFERENCES "hr_review_cycles"("id") ON DELETE RESTRICT,
  CONSTRAINT "hr_perf_reviews_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE RESTRICT
);
ALTER TABLE "hr_performance_reviews" ENABLE ROW LEVEL SECURITY;
