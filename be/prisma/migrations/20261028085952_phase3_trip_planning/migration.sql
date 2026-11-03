-- AlterTable
ALTER TABLE "trip_packages" ADD COLUMN     "planned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "plan_version" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "trip_packages_package_id_status_idx" ON "trip_packages"("package_id", "status");

-- A package may be in at most one active trip plan/load at a time.
CREATE UNIQUE INDEX "trip_packages_active_package_unique"
  ON "trip_packages"("package_id")
  WHERE "status" IN ('PLANNED', 'LOADED');
