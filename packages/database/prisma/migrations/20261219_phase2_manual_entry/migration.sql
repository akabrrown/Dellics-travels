-- Phase 2: Manual Entry (Private Attachments, Visa Pipeline, Customers, Leads, Inquiries, Bookings)

-- 1. Extend existing enums (additions only)
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'WHATSAPP';
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'SOCIAL_MEDIA';
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'PHONE_CALL';
ALTER TYPE "LeadSource" ADD VALUE IF NOT EXISTS 'MANUAL_ADMIN';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'VOID';

-- 2. Private Attachments metadata table
CREATE TABLE IF NOT EXISTS public.private_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'admin-private-attachments',
  storage_path TEXT NOT NULL,
  uploaded_by_id TEXT,
  uploaded_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_private_attachments_entity
  ON public.private_attachments (entity_type, entity_id);

ALTER TABLE public.private_attachments ENABLE ROW LEVEL SECURITY;

-- 3. Visa Pipeline tables (Travel + Study visas)
CREATE TABLE IF NOT EXISTS public.visa_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number TEXT NOT NULL UNIQUE,
  client_type TEXT NOT NULL DEFAULT 'CUSTOMER',
  user_id TEXT REFERENCES public."User"(id) ON DELETE SET NULL,
  study_application_id TEXT REFERENCES public."StudyApplication"(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT,
  client_phone TEXT,
  destination_country TEXT NOT NULL,
  visa_type TEXT NOT NULL,
  purpose TEXT,
  planned_travel_start DATE,
  planned_travel_end DATE,
  application_ref TEXT,
  appointment_date TIMESTAMPTZ,
  appointment_location TEXT,
  embassy_or_centre TEXT,
  fee_paid NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  fee_currency TEXT NOT NULL DEFAULT 'GHS',
  linked_invoice_id TEXT REFERENCES public.manual_invoices(id) ON DELETE SET NULL,
  linked_receipt_id TEXT REFERENCES public.standalone_receipts(id) ON DELETE SET NULL,
  assigned_staff_id TEXT,
  assigned_staff_name TEXT,
  stage TEXT NOT NULL DEFAULT 'ENQUIRY',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  void_reason TEXT,
  voided_at TIMESTAMPTZ,
  voided_by TEXT,
  source TEXT NOT NULL DEFAULT 'MANUAL',
  created_by_id TEXT,
  created_by_name TEXT,
  notes TEXT,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visa_cases_stage ON public.visa_cases (stage);
CREATE INDEX IF NOT EXISTS idx_visa_cases_country ON public.visa_cases (destination_country);
CREATE INDEX IF NOT EXISTS idx_visa_cases_appt ON public.visa_cases (appointment_date);
CREATE INDEX IF NOT EXISTS idx_visa_cases_activity ON public.visa_cases (last_activity_at);

ALTER TABLE public.visa_cases ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.visa_case_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visa_case_id UUID NOT NULL REFERENCES public.visa_cases(id) ON DELETE CASCADE,
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  note TEXT,
  changed_by_id TEXT,
  changed_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_visa_case_history_case ON public.visa_case_history (visa_case_id);

ALTER TABLE public.visa_case_history ENABLE ROW LEVEL SECURITY;

-- 4. Customers ("User" table additions)
ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS preferred_contact_method TEXT,
  ADD COLUMN IF NOT EXISTS referral_source TEXT,
  ADD COLUMN IF NOT EXISTS marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS has_portal_login BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS crm_notes TEXT,
  ADD COLUMN IF NOT EXISTS crm_attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS crm_source TEXT NOT NULL DEFAULT 'WEBSITE',
  ADD COLUMN IF NOT EXISTS crm_created_by TEXT,
  ADD COLUMN IF NOT EXISTS crm_status TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS crm_void_reason TEXT,
  ADD COLUMN IF NOT EXISTS crm_voided_at TIMESTAMPTZ;

-- 5. Lead Pipeline ("LeadPipeline" table additions)
ALTER TABLE public."LeadPipeline"
  ADD COLUMN IF NOT EXISTS contact_name TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS interest TEXT,
  ADD COLUMN IF NOT EXISTS source_channel TEXT,
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'WEBSITE',
  ADD COLUMN IF NOT EXISTS created_by_name TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;

-- 6. Support / Inquiries ("Inquiry" table additions)
ALTER TABLE public."Inquiry"
  ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES public."User"(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'WEBSITE',
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS assigned_staff TEXT,
  ADD COLUMN IF NOT EXISTS inquiry_status TEXT NOT NULL DEFAULT 'OPEN',
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'WEBSITE',
  ADD COLUMN IF NOT EXISTS created_by_name TEXT,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;

-- 7. Bookings ("Booking" table additions)
ALTER TABLE public."Booking"
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'WEBSITE',
  ADD COLUMN IF NOT EXISTS created_by_name TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS linked_invoice_id TEXT REFERENCES public.manual_invoices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS linked_receipt_id TEXT REFERENCES public.standalone_receipts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;
