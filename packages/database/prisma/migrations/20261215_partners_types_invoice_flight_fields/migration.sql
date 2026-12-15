-- 1. Multi-type tags on Travel Partners (keeps existing "type" column intact)
ALTER TABLE "partners"
  ADD COLUMN IF NOT EXISTS "types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- 2. Optional Flight fields on Manual Invoice line items
ALTER TABLE "manual_invoice_items"
  ADD COLUMN IF NOT EXISTS "airline" TEXT,
  ADD COLUMN IF NOT EXISTS "route" TEXT,
  ADD COLUMN IF NOT EXISTS "travel_date" TEXT,
  ADD COLUMN IF NOT EXISTS "ticket_number" TEXT;
