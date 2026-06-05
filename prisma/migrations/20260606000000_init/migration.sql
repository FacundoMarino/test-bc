-- Initial schema: client + worker profiles (ERD client/worker)

CREATE TYPE "UserRole" AS ENUM ('CLIENT', 'WORKER');
CREATE TYPE "ClientType" AS ENUM ('PARTICULAR', 'COMPANY');
CREATE TYPE "WorkerAccountType" AS ENUM ('INDEPENDENT', 'COMPANY');
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE "WorkerSubscriptionStatus" AS ENUM ('NONE', 'ACTIVE', 'PAUSED');
CREATE TYPE "IdentityDocType" AS ENUM ('DNI', 'NIE', 'WORK_CERTIFICATE');
CREATE TYPE "IdentityDocStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE "SubscriptionPlan" AS ENUM ('MONTHLY', 'ANNUAL');
CREATE TYPE "SearchFilterProviderType" AS ENUM ('ALL', 'PARTICULAR', 'COMPANY');

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'CLIENT',
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "preferred_language" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "client_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "phone" TEXT,
    "client_type" "ClientType" NOT NULL DEFAULT 'PARTICULAR',
    "business_name" TEXT,
    "city" TEXT,
    "district" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "client_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "client_profiles_user_id_key" ON "client_profiles"("user_id");

ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "worker_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "business_name" TEXT,
    "phone" TEXT,
    "photo_url" TEXT,
    "about_me" TEXT,
    "address" TEXT,
    "locality" TEXT,
    "country" TEXT,
    "account_type" "WorkerAccountType",
    "hourly_rate" DECIMAL(10,2),
    "availability" JSONB NOT NULL DEFAULT '{}',
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "subscription_status" "WorkerSubscriptionStatus" NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "worker_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "worker_profiles_user_id_key" ON "worker_profiles"("user_id");

ALTER TABLE "worker_profiles" ADD CONSTRAINT "worker_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "services" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "worker_profile_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "services" ADD CONSTRAINT "services_worker_profile_id_fkey" FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "identity_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "worker_profile_id" UUID NOT NULL,
    "doc_type" "IdentityDocType" NOT NULL,
    "file_url" TEXT NOT NULL,
    "status" "IdentityDocStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "submitted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ,

    CONSTRAINT "identity_documents_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "identity_documents" ADD CONSTRAINT "identity_documents_worker_profile_id_fkey" FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "worker_profile_id" UUID NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "renews_at" TIMESTAMPTZ,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_worker_profile_id_fkey" FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_profile_id" UUID NOT NULL,
    "worker_profile_id" UUID NOT NULL,
    "rating" DECIMAL(3,2) NOT NULL,
    "comment" TEXT,
    "service_type" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "reviews" ADD CONSTRAINT "reviews_client_profile_id_fkey" FOREIGN KEY ("client_profile_id") REFERENCES "client_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_worker_profile_id_fkey" FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "rankings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "worker_profile_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "zone_rank" INTEGER NOT NULL,
    "avg_rating" DECIMAL(3,2) NOT NULL,
    "review_count" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "rankings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rankings_worker_profile_id_key" ON "rankings"("worker_profile_id");

ALTER TABLE "rankings" ADD CONSTRAINT "rankings_worker_profile_id_fkey" FOREIGN KEY ("worker_profile_id") REFERENCES "worker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "search_filters" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "city" TEXT,
    "district" TEXT,
    "price_min" DECIMAL(10,2),
    "price_max" DECIMAL(10,2),
    "min_rating" DECIMAL(3,2),
    "verified_only" BOOLEAN NOT NULL DEFAULT false,
    "provider_type" "SearchFilterProviderType" NOT NULL DEFAULT 'ALL',
    "services" JSONB NOT NULL DEFAULT '[]',
    "availability" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_filters_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "search_filters" ADD CONSTRAINT "search_filters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
