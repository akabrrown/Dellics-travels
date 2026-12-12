-- Additions to User for admin status, forced password change, immediate session revocation, and login tracking
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "admin_status" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "must_change_password" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "admin_token_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "admin_last_login_at" TIMESTAMP(3);

-- Persistent admin audit trail table
CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
  "id" TEXT NOT NULL,
  "actor_id" TEXT,
  "actor_email" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "target_user_id" TEXT,
  "target_email" TEXT,
  "details" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_created_at_idx"
  ON "admin_audit_logs"("created_at" DESC);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_action_idx"
  ON "admin_audit_logs"("action");

ALTER TABLE "admin_audit_logs" ENABLE ROW LEVEL SECURITY;
