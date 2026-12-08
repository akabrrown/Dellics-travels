-- New tables only (additions only) for Consult Events Manager & Registrations

CREATE TABLE IF NOT EXISTS "consult_events" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "format" TEXT NOT NULL DEFAULT 'Virtual',
  "location" TEXT NOT NULL,
  "event_date" TEXT NOT NULL,
  "start_time" TEXT NOT NULL,
  "end_time" TEXT NOT NULL,
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3) NOT NULL,
  "description" TEXT NOT NULL,
  "total_seats" INTEGER NOT NULL DEFAULT 50,
  "seats_taken" INTEGER NOT NULL DEFAULT 0,
  "button_text" TEXT NOT NULL DEFAULT 'Register Free',
  "is_published" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "consult_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consult_events_total_seats_check" CHECK ("total_seats" >= 1),
  CONSTRAINT "consult_events_seats_taken_check" CHECK ("seats_taken" >= 0 AND "seats_taken" <= "total_seats")
);

CREATE INDEX IF NOT EXISTS "consult_events_published_ends_at_idx"
  ON "consult_events"("is_published", "ends_at");

CREATE TABLE IF NOT EXISTS "consult_event_registrations" (
  "id" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "consult_event_registrations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consult_event_registrations_event_id_fkey"
    FOREIGN KEY ("event_id") REFERENCES "consult_events"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "consult_event_registrations_event_id_email_key"
  ON "consult_event_registrations"("event_id", "email");

CREATE INDEX IF NOT EXISTS "consult_event_registrations_event_id_idx"
  ON "consult_event_registrations"("event_id");

-- Enable Row Level Security (RLS) on both new tables
ALTER TABLE "consult_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consult_event_registrations" ENABLE ROW LEVEL SECURITY;
