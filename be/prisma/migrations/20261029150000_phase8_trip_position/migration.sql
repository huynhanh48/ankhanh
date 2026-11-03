-- CreateTable
CREATE TABLE "trip_positions" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "shared_by_id" UUID,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "latitude" DECIMAL(10,7) NOT NULL,
    "longitude" DECIMAL(10,7) NOT NULL,
    "accuracy_m" DECIMAL(8,2),
    "speed_kph" DECIMAL(6,2),
    "heading_deg" DECIMAL(6,2),

    CONSTRAINT "trip_positions_pkey" PRIMARY KEY ("id")
);

-- One stored sample per trip per device timestamp: a replayed or duplicated sample cannot be
-- written twice, and the same index serves the newest-first history query.
CREATE UNIQUE INDEX "trip_positions_trip_id_recorded_at_key" ON "trip_positions"("trip_id", "recorded_at");

-- AddForeignKey
ALTER TABLE "trip_positions" ADD CONSTRAINT "trip_positions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_positions" ADD CONSTRAINT "trip_positions_shared_by_id_fkey" FOREIGN KEY ("shared_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
