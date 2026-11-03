CREATE TYPE "PublicInquiryType" AS ENUM ('QUOTE', 'CONSULTATION', 'CONTACT');

CREATE TABLE "public_inquiries" (
    "id" UUID NOT NULL,
    "type" "PublicInquiryType" NOT NULL,
    "contact_name" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "email" VARCHAR(255),
    "company_name" VARCHAR(255),
    "service_type" VARCHAR(80),
    "origin" VARCHAR(255),
    "destination" VARCHAR(255),
    "weight_kg" DECIMAL(12,3),
    "notes" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_inquiries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "public_inquiries_type_created_at_idx"
    ON "public_inquiries"("type", "created_at");
