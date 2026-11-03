-- Non-destructive: existing trips receive the migration timestamp as their creation time.
ALTER TABLE "trips" ADD COLUMN "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
