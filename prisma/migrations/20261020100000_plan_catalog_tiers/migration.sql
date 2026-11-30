-- AlterEnum
ALTER TYPE "SubscriptionPlan" ADD VALUE 'SEMIANNUAL';

-- CreateEnum
CREATE TYPE "PlanTier" AS ENUM ('PROFESSIONAL', 'COMPANY');

-- AlterTable
ALTER TABLE "plan_catalog"
ADD COLUMN "tier" "PlanTier" NOT NULL DEFAULT 'PROFESSIONAL',
ADD COLUMN "trial_days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "is_pioneer" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "plan_catalog_tier_is_active_idx"
ON "plan_catalog"("tier", "is_active");
