-- 1. Store band-by-band PAYE breakdown on hr_payroll_items for "View calculation"
ALTER TABLE public.hr_payroll_items
  ADD COLUMN IF NOT EXISTS paye_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Store optional follow-up note on "LeadPipeline" (next_followup already exists)
ALTER TABLE public."LeadPipeline"
  ADD COLUMN IF NOT EXISTS followup_note TEXT;

-- 3. In-app admin bell notifications table
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id TEXT,
  recipient_email TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  entity_type TEXT,
  entity_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_recipient_email
  ON public.admin_notifications (recipient_email, is_read, created_at DESC);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
