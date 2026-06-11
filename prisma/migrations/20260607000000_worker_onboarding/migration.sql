-- CreateEnum
CREATE TYPE "WorkerOnboardingStep" AS ENUM (
  'PROFILE_TYPE',
  'SERVICES',
  'LOCATION',
  'DETAILS',
  'AVAILABILITY',
  'PHOTO',
  'IDENTITY',
  'COMPLETED'
);

-- AlterTable
ALTER TABLE "worker_profiles"
  ADD COLUMN "onboarding_step" "WorkerOnboardingStep" NOT NULL DEFAULT 'PROFILE_TYPE',
  ADD COLUMN "onboarding_completed_at" TIMESTAMPTZ,
  ADD COLUMN "experience_years" TEXT,
  ADD COLUMN "onboarding_draft" JSONB NOT NULL DEFAULT '{}';
