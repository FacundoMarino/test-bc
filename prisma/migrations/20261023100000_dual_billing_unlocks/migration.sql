-- CreateEnum
CREATE TYPE "PlanAudience" AS ENUM ('CLIENT', 'WORKER');

-- AlterTable client_profiles
ALTER TABLE "client_profiles"
ADD COLUMN "subscription_status" "WorkerSubscriptionStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "stripe_customer_id" TEXT;

CREATE UNIQUE INDEX "client_profiles_stripe_customer_id_key"
ON "client_profiles"("stripe_customer_id");

-- AlterTable worker_profiles
ALTER TABLE "worker_profiles"
ADD COLUMN "is_featured" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable plan_catalog
ALTER TABLE "plan_catalog"
ADD COLUMN "audience" "PlanAudience" NOT NULL DEFAULT 'WORKER',
ADD COLUMN "contact_quota" INTEGER,
ADD COLUMN "annual_discount_percent" DECIMAL(5,2),
ADD COLUMN "is_featured" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "plan_catalog_audience_is_active_idx"
ON "plan_catalog"("audience", "is_active");

-- AlterTable subscriptions
ALTER TABLE "subscriptions"
ADD COLUMN "current_period_start" TIMESTAMPTZ;

-- CreateTable client_subscriptions
CREATE TABLE "client_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_profile_id" UUID NOT NULL,
    "plan_catalog_id" UUID,
    "plan" "SubscriptionPlan",
    "price" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'eur',
    "stripe_subscription_id" TEXT,
    "stripe_status" TEXT,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "renews_at" TIMESTAMPTZ,
    "current_period_start" TIMESTAMPTZ,
    "current_period_end" TIMESTAMPTZ,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "client_subscriptions_stripe_subscription_id_key"
ON "client_subscriptions"("stripe_subscription_id");

ALTER TABLE "client_subscriptions"
ADD CONSTRAINT "client_subscriptions_client_profile_id_fkey"
FOREIGN KEY ("client_profile_id") REFERENCES "client_profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "client_subscriptions"
ADD CONSTRAINT "client_subscriptions_plan_catalog_id_fkey"
FOREIGN KEY ("plan_catalog_id") REFERENCES "plan_catalog"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable contact_unlocks
CREATE TABLE "contact_unlocks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_profile_id" UUID NOT NULL,
    "worker_profile_id" UUID NOT NULL,
    "unlocked_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_unlocks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contact_unlocks_client_profile_id_worker_profile_id_key"
ON "contact_unlocks"("client_profile_id", "worker_profile_id");

CREATE INDEX "contact_unlocks_worker_profile_id_unlocked_at_idx"
ON "contact_unlocks"("worker_profile_id", "unlocked_at");

CREATE INDEX "contact_unlocks_client_profile_id_unlocked_at_idx"
ON "contact_unlocks"("client_profile_id", "unlocked_at");

ALTER TABLE "contact_unlocks"
ADD CONSTRAINT "contact_unlocks_client_profile_id_fkey"
FOREIGN KEY ("client_profile_id") REFERENCES "client_profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "contact_unlocks"
ADD CONSTRAINT "contact_unlocks_worker_profile_id_fkey"
FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
