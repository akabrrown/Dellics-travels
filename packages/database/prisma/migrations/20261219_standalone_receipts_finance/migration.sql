-- 1. Standalone Receipts
CREATE TABLE IF NOT EXISTS "standalone_receipts" (
  "id" TEXT NOT NULL,
  "receipt_number" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PAID',
  "receipt_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
  "amount_paid" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "payment_method" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
  "payment_reference" TEXT,
  "notes" TEXT,
  "attachments" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "source" TEXT NOT NULL DEFAULT 'MANUAL',
  "created_by" TEXT,
  "void_reason" TEXT,
  "voided_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "standalone_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "standalone_receipts_receipt_number_key" UNIQUE ("receipt_number"),
  CONSTRAINT "standalone_receipts_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "standalone_receipts_status_idx" ON "standalone_receipts"("status");
CREATE INDEX IF NOT EXISTS "standalone_receipts_receipt_date_idx" ON "standalone_receipts"("receipt_date" DESC);
ALTER TABLE "standalone_receipts" ENABLE ROW LEVEL SECURITY;

-- 2. Standalone Receipt Line Items
CREATE TABLE IF NOT EXISTS "standalone_receipt_items" (
  "id" TEXT NOT NULL,
  "receipt_id" TEXT NOT NULL,
  "item_type" TEXT NOT NULL DEFAULT 'FLIGHT',
  "description" TEXT NOT NULL,
  "passenger_name" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unit_price" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "line_total" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "airline" TEXT,
  "route" TEXT,
  "travel_date" TEXT,
  "ticket_number" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "standalone_receipt_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "standalone_receipt_items_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "standalone_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "standalone_receipt_items_receipt_id_idx" ON "standalone_receipt_items"("receipt_id");
ALTER TABLE "standalone_receipt_items" ENABLE ROW LEVEL SECURITY;

-- 3. Finance Ledger Entries (Manual Other Income & Expenses)
CREATE TABLE IF NOT EXISTS "finance_entries" (
  "id" TEXT NOT NULL,
  "entry_type" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "vendor_or_payer" TEXT,
  "amount" NUMERIC(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'GHS',
  "method" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
  "reference" TEXT,
  "entry_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,
  "attachments" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "void_reason" TEXT,
  "voided_at" TIMESTAMP(3),
  "source" TEXT NOT NULL DEFAULT 'MANUAL',
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "finance_entries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "finance_entries_entry_type_idx" ON "finance_entries"("entry_type");
CREATE INDEX IF NOT EXISTS "finance_entries_entry_date_idx" ON "finance_entries"("entry_date" DESC);
CREATE INDEX IF NOT EXISTS "finance_entries_status_idx" ON "finance_entries"("status");
ALTER TABLE "finance_entries" ENABLE ROW LEVEL SECURITY;
