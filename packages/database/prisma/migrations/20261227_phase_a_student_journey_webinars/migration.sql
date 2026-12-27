-- ============================================================
-- PHASE A: Student Journey (7 stages) + Webinars (reusing consult_events)
-- Additions only.
-- ============================================================

-- 1. Extend StudyApplication for 7-stage Student Journey & Consultant assignment
ALTER TABLE "StudyApplication"
  ADD COLUMN IF NOT EXISTS "journey_stage" TEXT NOT NULL DEFAULT 'COUNSELLING',
  ADD COLUMN IF NOT EXISTS "stage_entered_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS "assigned_consultant_id" TEXT,
  ADD COLUMN IF NOT EXISTS "assigned_consultant_name" TEXT,
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'WEBSITE',
  ADD COLUMN IF NOT EXISTS "created_by" TEXT;

CREATE INDEX IF NOT EXISTS "StudyApplication_journey_stage_idx"
  ON "StudyApplication" ("journey_stage");

CREATE INDEX IF NOT EXISTS "StudyApplication_assigned_consultant_id_idx"
  ON "StudyApplication" ("assigned_consultant_id");

-- Backfill journey_stage from existing stage/status without altering legacy columns
UPDATE "StudyApplication"
SET "journey_stage" = CASE
  WHEN "status"::text IN ('CANCELLED', 'VOID') THEN 'CLOSED'
  WHEN "stage"::text = 'INITIAL_CONSULTATION' THEN 'COUNSELLING'
  WHEN "stage"::text = 'DOCUMENT_COLLATION' THEN 'COLLECTING_DOCUMENTS'
  WHEN "stage"::text = 'UNIVERSITY_SUBMISSION' THEN 'APPLICATION_SUBMITTED'
  WHEN "stage"::text = 'OFFER_RECEIVED' THEN 'OFFER_RECEIVED'
  WHEN "stage"::text = 'VISA_APPLICATION' THEN 'VISA_PROCESSING'
  WHEN "stage"::text = 'COMPLETED' THEN 'ENROLLED'
  ELSE 'COUNSELLING'
END;

-- 2. Stage transition history for Student Journey
CREATE TABLE IF NOT EXISTS "study_stage_history" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "study_application_id" TEXT NOT NULL,
  "from_stage" TEXT,
  "to_stage" TEXT NOT NULL,
  "changed_by_id" TEXT,
  "changed_by_name" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "study_stage_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "study_stage_history_app_fkey"
    FOREIGN KEY ("study_application_id")
    REFERENCES "StudyApplication"("id")
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "study_stage_history_app_idx"
  ON "study_stage_history" ("study_application_id", "created_at" DESC);

ALTER TABLE "study_stage_history" ENABLE ROW LEVEL SECURITY;

-- 3. Extend consult_events for Webinars (reuses existing Events + Registrations)
ALTER TABLE "consult_events"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Africa/Accra',
  ADD COLUMN IF NOT EXISTS "join_url" TEXT,
  ADD COLUMN IF NOT EXISTS "host_id" TEXT,
  ADD COLUMN IF NOT EXISTS "host_name" TEXT,
  ADD COLUMN IF NOT EXISTS "assigned_to_id" TEXT,
  ADD COLUMN IF NOT EXISTS "assigned_to_name" TEXT,
  ADD COLUMN IF NOT EXISTS "join_link_sent_at" TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS "consult_events_format_assigned_idx"
  ON "consult_events" ("format", "assigned_to_id");
