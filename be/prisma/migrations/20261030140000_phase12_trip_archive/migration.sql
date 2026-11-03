-- Archive (soft hide) for finished trips: the row, its packages, documents and history stay.
-- Additive and nullable: every existing trip starts un-archived.
ALTER TABLE "trips" ADD COLUMN "archived_at" TIMESTAMPTZ(6);

CREATE INDEX "trips_archived_at_idx" ON "trips"("archived_at");
