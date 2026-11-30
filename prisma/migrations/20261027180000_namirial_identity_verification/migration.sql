ALTER TABLE "identity_documents"
  ADD COLUMN "namirial_request_id" TEXT;

CREATE UNIQUE INDEX "identity_documents_namirial_request_id_key"
  ON "identity_documents"("namirial_request_id");

CREATE TABLE "identity_verification_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "worker_profile_id" UUID NOT NULL,
  "doc_type" "IdentityDocType",
  "namirial_request_id" TEXT NOT NULL,
  "reference_id" TEXT NOT NULL,
  "wizard_url" TEXT,
  "wizard_expires_at" TIMESTAMPTZ,
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "termination_reason" TEXT,
  "person_data" JSONB,
  "resources" JSONB,
  "last_event_type" TEXT,
  "last_event_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "identity_verification_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "identity_verification_sessions_namirial_request_id_key"
  ON "identity_verification_sessions"("namirial_request_id");

CREATE INDEX "identity_verification_sessions_worker_profile_id_created_at_idx"
  ON "identity_verification_sessions"("worker_profile_id", "created_at");

ALTER TABLE "identity_verification_sessions"
  ADD CONSTRAINT "identity_verification_sessions_worker_profile_id_fkey"
  FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
