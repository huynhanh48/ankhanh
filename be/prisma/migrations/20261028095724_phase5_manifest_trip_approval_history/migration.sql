/*
  Warnings:

  - Added the required column `trip_id` to the `manifests` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "trip_departure_approvals_trip_id_key";

-- AlterTable
ALTER TABLE "manifests" ADD COLUMN     "trip_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "manifests_trip_id_status_idx" ON "manifests"("trip_id", "status");

-- CreateIndex
CREATE INDEX "trip_departure_approvals_trip_id_plan_version_idx" ON "trip_departure_approvals"("trip_id", "plan_version");

-- AddForeignKey
ALTER TABLE "manifests" ADD CONSTRAINT "manifests_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
