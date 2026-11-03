ALTER TABLE "shipments" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);
ALTER TABLE "packages" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

CREATE INDEX "shipments_deleted_at_idx" ON "shipments"("deleted_at");
CREATE INDEX "packages_deleted_at_idx" ON "packages"("deleted_at");
