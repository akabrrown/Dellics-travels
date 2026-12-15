-- 1. Partners table
CREATE TABLE IF NOT EXISTS "partners" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'OTHER',
  "logo_url" TEXT,
  "website" TEXT,
  "contact_person" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "notes" TEXT,
  "show_on_website" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "partners_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "partners_is_active_idx" ON "partners"("is_active");
ALTER TABLE "partners" ENABLE ROW LEVEL SECURITY;

-- 2. Manual Invoices table (all monetary columns NUMERIC(12,2), customer_email nullable)
CREATE TABLE IF NOT EXISTS "manual_invoices" (
  "id" TEXT NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "issue_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "due_date" TIMESTAMP(3) NOT NULL,
  "customer_id" TEXT,
  "customer_name" TEXT NOT NULL,
  "customer_email" TEXT,
  "customer_phone" TEXT,
  "customer_address" TEXT,
  "partner_id" TEXT,
  "partner_name" TEXT,
  "booking_reference" TEXT,
  "ticket_numbers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "subtotal" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "discount_amount" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "tax_lines" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "tax_total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "amount_paid" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "balance_due" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "void_reason" TEXT,
  "sent_at" TIMESTAMP(3),
  "voided_at" TIMESTAMP(3),
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "manual_invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "manual_invoices_invoice_number_key" UNIQUE ("invoice_number"),
  CONSTRAINT "manual_invoices_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "manual_invoices_status_idx" ON "manual_invoices"("status");
CREATE INDEX IF NOT EXISTS "manual_invoices_partner_id_idx" ON "manual_invoices"("partner_id");
CREATE INDEX IF NOT EXISTS "manual_invoices_created_at_idx" ON "manual_invoices"("created_at" DESC);
ALTER TABLE "manual_invoices" ENABLE ROW LEVEL SECURITY;

-- 3. Manual Invoice Line Items table
CREATE TABLE IF NOT EXISTS "manual_invoice_items" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "item_type" TEXT NOT NULL DEFAULT 'FLIGHT',
  "description" TEXT NOT NULL,
  "passenger_name" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unit_price" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "line_total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "sort_order" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "manual_invoice_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "manual_invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "manual_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "manual_invoice_items_invoice_id_idx" ON "manual_invoice_items"("invoice_id");
ALTER TABLE "manual_invoice_items" ENABLE ROW LEVEL SECURITY;

-- 4. Manual Invoice Payments table
CREATE TABLE IF NOT EXISTS "manual_invoice_payments" (
  "id" TEXT NOT NULL,
  "invoice_id" TEXT NOT NULL,
  "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "amount" NUMERIC(12,2) NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
  "reference" TEXT,
  "notes" TEXT,
  "recorded_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "manual_invoice_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "manual_invoice_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "manual_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "manual_invoice_payments_invoice_id_idx" ON "manual_invoice_payments"("invoice_id");
ALTER TABLE "manual_invoice_payments" ENABLE ROW LEVEL SECURITY;
