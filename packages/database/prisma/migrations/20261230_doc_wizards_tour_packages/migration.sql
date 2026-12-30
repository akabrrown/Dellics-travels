-- 1. LeadPipeline: structured Customer Enquiry Wizard data
ALTER TABLE public."LeadPipeline"
  ADD COLUMN IF NOT EXISTS wizard_data JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Quotations: Customer Quotation Wizard metadata & pricing fields
ALTER TABLE public.quotations
  ADD COLUMN IF NOT EXISTS consultant_name TEXT,
  ADD COLUMN IF NOT EXISTS travel_requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS proposed_itinerary JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tax_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_required NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS balance_payable NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_instructions TEXT,
  ADD COLUMN IF NOT EXISTS due_dates TEXT,
  ADD COLUMN IF NOT EXISTS specific_conditions TEXT;

-- 3. Manual Invoices: optional destination/route & travel dates for Customer Invoice Template
ALTER TABLE public.manual_invoices
  ADD COLUMN IF NOT EXISTS destination_route TEXT,
  ADD COLUMN IF NOT EXISTS travel_dates TEXT;

-- 4. Itinerary & Tour Package Builder table (with RLS enabled)
CREATE TABLE IF NOT EXISTS public.tour_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_ref TEXT NOT NULL UNIQUE,
  lead_id TEXT REFERENCES public."LeadPipeline"(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  version TEXT NOT NULL DEFAULT 'v1.0',
  client_name TEXT,
  client_email TEXT,
  client_phone TEXT,
  origin TEXT,
  destination TEXT,
  departure_date DATE,
  return_date DATE,
  days_count INTEGER NOT NULL DEFAULT 1,
  nights_count INTEGER NOT NULL DEFAULT 0,
  adults INTEGER NOT NULL DEFAULT 1,
  children INTEGER NOT NULL DEFAULT 0,
  infants INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'GHS',
  total_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  markup_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  gross_profit NUMERIC(12,2) NOT NULL DEFAULT 0,
  margin_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
  price_per_pax NUMERIC(12,2) NOT NULL DEFAULT 0,
  brief_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  routing_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  outline_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  suppliers_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  daily_itinerary JSONB NOT NULL DEFAULT '[]'::jsonb,
  costing_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  inclusions_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  quotation_id TEXT,
  created_by TEXT,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tour_packages_lead_id ON public.tour_packages (lead_id);
CREATE INDEX IF NOT EXISTS idx_tour_packages_status ON public.tour_packages (status, is_archived);

ALTER TABLE public.tour_packages ENABLE ROW LEVEL SECURITY;
