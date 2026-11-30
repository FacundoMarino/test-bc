ALTER TABLE "worker_profiles"
ADD COLUMN "stripe_customer_id" TEXT;

CREATE UNIQUE INDEX "worker_profiles_stripe_customer_id_key"
ON "worker_profiles"("stripe_customer_id");

ALTER TABLE "plan_catalog"
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'eur',
ADD COLUMN "stripe_product_id" TEXT,
ADD COLUMN "stripe_price_id" TEXT;

CREATE UNIQUE INDEX "plan_catalog_stripe_product_id_key"
ON "plan_catalog"("stripe_product_id");

CREATE UNIQUE INDEX "plan_catalog_stripe_price_id_key"
ON "plan_catalog"("stripe_price_id");

ALTER TABLE "subscriptions"
ALTER COLUMN "plan" DROP NOT NULL,
ADD COLUMN "plan_catalog_id" UUID,
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'eur',
ADD COLUMN "stripe_subscription_id" TEXT,
ADD COLUMN "stripe_status" TEXT,
ADD COLUMN "current_period_end" TIMESTAMPTZ;

CREATE UNIQUE INDEX "subscriptions_stripe_subscription_id_key"
ON "subscriptions"("stripe_subscription_id");

CREATE INDEX "subscriptions_plan_catalog_id_idx"
ON "subscriptions"("plan_catalog_id");

ALTER TABLE "subscriptions"
ADD CONSTRAINT "subscriptions_plan_catalog_id_fkey"
FOREIGN KEY ("plan_catalog_id") REFERENCES "plan_catalog"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
