-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('CLIENT', 'WORKER');

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "business_name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "locality" TEXT,
    "country" TEXT,
    "photo_url" TEXT,
    "about_me" TEXT,
    "service" TEXT,
    "availability" JSONB NOT NULL DEFAULT '{}',
    "hourly_rate" DECIMAL(10,2),
    "account_type" "AccountType",
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);
