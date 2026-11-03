-- AlterTable
ALTER TABLE "packages" ADD COLUMN     "current_trip_id" UUID;

-- CreateIndex
CREATE INDEX "packages_current_trip_id_status_idx" ON "packages"("current_trip_id", "status");

-- AddForeignKey
ALTER TABLE "packages" ADD CONSTRAINT "packages_current_trip_id_fkey" FOREIGN KEY ("current_trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;
