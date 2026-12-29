-- 1. Add Enquiry Pipeline stages to LeadStage enum (safe to re-run)
ALTER TYPE "LeadStage" ADD VALUE IF NOT EXISTS 'QUOTATION_SENT';
ALTER TYPE "LeadStage" ADD VALUE IF NOT EXISTS 'CONFIRMED';
ALTER TYPE "LeadStage" ADD VALUE IF NOT EXISTS 'CLOSED_DEALS';

-- 2. Upgrade LeadPipeline with enquiry fields (safe to re-run)
ALTER TABLE "LeadPipeline"
  ADD COLUMN IF NOT EXISTS "business" TEXT NOT NULL DEFAULT 'TRAVELS',
  ADD COLUMN IF NOT EXISTS "destination" TEXT,
  ADD COLUMN IF NOT EXISTS "travel_dates" TEXT,
  ADD COLUMN IF NOT EXISTS "people_count" INTEGER NOT NULL DEFAULT 1;

-- 3. Enquiry Stage History (who moved it and when)
CREATE TABLE IF NOT EXISTS "lead_stage_history" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "lead_id" TEXT NOT NULL,
  "from_stage" TEXT,
  "to_stage" TEXT NOT NULL,
  "moved_by" TEXT,
  "note" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "lead_stage_history_pkey" PRIMARY KEY ("id")
);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lead_stage_history_lead_fkey') THEN
    ALTER TABLE "lead_stage_history"
      ADD CONSTRAINT "lead_stage_history_lead_fkey"
      FOREIGN KEY ("lead_id") REFERENCES "LeadPipeline"("id") ON DELETE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "lead_stage_history_lead_idx" ON "lead_stage_history" ("lead_id", "created_at" DESC);
ALTER TABLE "lead_stage_history" ENABLE ROW LEVEL SECURITY;

-- 4. Quotations & Quotation Items linked to LeadPipeline
CREATE TABLE IF NOT EXISTS "quotations" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "quote_number" TEXT NOT NULL,
  "lead_id" TEXT NOT NULL,
  "customer_id" TEXT,
  "customer_name" TEXT NOT NULL,
  "customer_email" TEXT,
  "customer_phone" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "subtotal" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "valid_until" DATE,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "sent_at" TIMESTAMPTZ,
  "created_by" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "quotations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "quotations_number_unique" UNIQUE ("quote_number")
);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotations_lead_fkey') THEN
    ALTER TABLE "quotations"
      ADD CONSTRAINT "quotations_lead_fkey"
      FOREIGN KEY ("lead_id") REFERENCES "LeadPipeline"("id") ON DELETE RESTRICT;
  END IF;
END $$;
ALTER TABLE "quotations" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "quotation_items" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "quotation_id" TEXT NOT NULL,
  "item_type" TEXT NOT NULL DEFAULT 'FLIGHT',
  "description" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unit_price" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "line_total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "quotation_items_pkey" PRIMARY KEY ("id")
);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quotation_items_quote_fkey') THEN
    ALTER TABLE "quotation_items"
      ADD CONSTRAINT "quotation_items_quote_fkey"
      FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE CASCADE;
  END IF;
END $$;
ALTER TABLE "quotation_items" ENABLE ROW LEVEL SECURITY;

-- 5. Sales & Profit cost/commission/business/staff fields on Booking, ManualInvoice, StandaloneReceipt
ALTER TABLE "Booking"
  ADD COLUMN IF NOT EXISTS "business" TEXT NOT NULL DEFAULT 'TRAVELS',
  ADD COLUMN IF NOT EXISTS "assigned_staff" TEXT,
  ADD COLUMN IF NOT EXISTS "selling_amount" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'GHS',
  ADD COLUMN IF NOT EXISTS "cost_amount" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "supplier_name" TEXT,
  ADD COLUMN IF NOT EXISTS "commission_amount" NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE "manual_invoices"
  ADD COLUMN IF NOT EXISTS "business" TEXT NOT NULL DEFAULT 'TRAVELS',
  ADD COLUMN IF NOT EXISTS "service_type" TEXT NOT NULL DEFAULT 'OTHER',
  ADD COLUMN IF NOT EXISTS "assigned_staff" TEXT,
  ADD COLUMN IF NOT EXISTS "cost_amount" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "supplier_name" TEXT,
  ADD COLUMN IF NOT EXISTS "commission_amount" NUMERIC(12,2) NOT NULL DEFAULT 0;

ALTER TABLE "standalone_receipts"
  ADD COLUMN IF NOT EXISTS "business" TEXT NOT NULL DEFAULT 'TRAVELS',
  ADD COLUMN IF NOT EXISTS "service_type" TEXT NOT NULL DEFAULT 'OTHER',
  ADD COLUMN IF NOT EXISTS "assigned_staff" TEXT,
  ADD COLUMN IF NOT EXISTS "cost_amount" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "supplier_name" TEXT,
  ADD COLUMN IF NOT EXISTS "commission_amount" NUMERIC(12,2) NOT NULL DEFAULT 0;

-- 6. Expense Categories (Add / Edit / Delete or Archive if used)
CREATE TABLE IF NOT EXISTS "expense_categories" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "expense_categories_name_unique" UNIQUE ("name")
);
ALTER TABLE "expense_categories" ENABLE ROW LEVEL SECURITY;

-- 7. HR Job Grades + Employee Personal Fields (for 4-step Add Employee wizard)
CREATE TABLE IF NOT EXISTS "hr_job_grades" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "min_salary" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "max_salary" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "hr_job_grades_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hr_job_grades_name_unique" UNIQUE ("name")
);
ALTER TABLE "hr_job_grades" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "hr_employees"
  ADD COLUMN IF NOT EXISTS "first_name" TEXT,
  ADD COLUMN IF NOT EXISTS "last_name" TEXT,
  ADD COLUMN IF NOT EXISTS "date_of_birth" DATE,
  ADD COLUMN IF NOT EXISTS "gender" TEXT,
  ADD COLUMN IF NOT EXISTS "marital_status" TEXT,
  ADD COLUMN IF NOT EXISTS "job_grade_id" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hr_employees_job_grade_fkey') THEN
    ALTER TABLE "hr_employees"
      ADD CONSTRAINT "hr_employees_job_grade_fkey"
      FOREIGN KEY ("job_grade_id") REFERENCES "hr_job_grades"("id") ON DELETE SET NULL;
  END IF;
END $$;
