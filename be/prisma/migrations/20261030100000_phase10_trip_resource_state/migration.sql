-- Trip resource state: a waiting trip is planned ahead of a busy vehicle/driver and cannot
-- start Loading or depart until the service recomputes READY. Additive only: every existing trip
-- is READY, so no data is rewritten.
CREATE TYPE "TripResourceState" AS ENUM ('READY', 'WAITING');

ALTER TABLE "trips" ADD COLUMN "resource_state" "TripResourceState" NOT NULL DEFAULT 'READY';

-- Availability queries read the trips of one vehicle/driver by status.
CREATE INDEX "trips_vehicle_id_status_idx" ON "trips"("vehicle_id", "status");
CREATE INDEX "trips_driver_id_status_idx" ON "trips"("driver_id", "status");
