-- 1. Employee statutory IDs
ALTER TABLE "hr_employees"
  ADD COLUMN IF NOT EXISTS "ssnit_number" TEXT,
  ADD COLUMN IF NOT EXISTS "tin_or_ghana_card" TEXT;

-- 2. Employee split bank & MoMo fields (keeps existing account_number intact)
ALTER TABLE "hr_employee_compensations"
  ADD COLUMN IF NOT EXISTS "bank_branch" TEXT,
  ADD COLUMN IF NOT EXISTS "account_name" TEXT,
  ADD COLUMN IF NOT EXISTS "momo_network" TEXT;

-- 3. Employee recurring allowances & deductions
CREATE TABLE IF NOT EXISTS "hr_employee_pay_components" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "amount" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "is_taxable" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_emp_pay_comp_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_emp_pay_comp_emp_fkey" FOREIGN KEY ("employee_id") REFERENCES "hr_employees"("id") ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS "hr_emp_pay_comp_emp_type_idx" ON "hr_employee_pay_components" ("employee_id", "type", "is_active");
ALTER TABLE "hr_employee_pay_components" ENABLE ROW LEVEL SECURITY;

-- 4. GRA PAYE & SSNIT Tier 1/2/3 + Tier 3 tax relief limit + effective date + source note
ALTER TABLE "hr_payroll_settings"
  ADD COLUMN IF NOT EXISTS "ssnit_tier1_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier2_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier3_employee_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier3_employer_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier3_relief_limit_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "effective_from" TEXT,
  ADD COLUMN IF NOT EXISTS "source_note" TEXT;

-- 5. Immutable payroll rate versions (append-only)
CREATE TABLE IF NOT EXISTS "hr_payroll_rate_versions" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "ssnit_employee_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_employer_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_tier1_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_tier2_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_tier3_employee_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_tier3_employer_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "ssnit_tier3_relief_limit_pct" NUMERIC(6,3) NOT NULL DEFAULT 0,
  "paye_brackets" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "effective_from" TEXT NOT NULL,
  "source_note" TEXT,
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_payroll_rate_versions_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "hr_payroll_rate_versions" ENABLE ROW LEVEL SECURITY;

-- 6. Link payroll runs to rate version (safe FK creation) + item snapshots
ALTER TABLE "hr_payroll_runs"
  ADD COLUMN IF NOT EXISTS "rate_version_id" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'hr_payroll_runs_rate_version_fkey'
  ) THEN
    ALTER TABLE "hr_payroll_runs"
      ADD CONSTRAINT "hr_payroll_runs_rate_version_fkey"
      FOREIGN KEY ("rate_version_id") REFERENCES "hr_payroll_rate_versions"("id") ON DELETE RESTRICT;
  END IF;
END $$;

ALTER TABLE "hr_payroll_items"
  ADD COLUMN IF NOT EXISTS "allowances_detail" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "deductions_detail" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "taxable_income" NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier1" NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier2" NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier3_employee" NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ssnit_tier3_employer" NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "payment_snapshot" JSONB NOT NULL DEFAULT '{}'::jsonb;
