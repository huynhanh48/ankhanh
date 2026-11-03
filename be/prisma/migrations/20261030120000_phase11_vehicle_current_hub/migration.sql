-- Where each truck is now. Additive and nullable: existing vehicles keep no position until the
-- fleet screen records one, and the availability check then falls back to the last finished trip.
ALTER TABLE "vehicles" ADD COLUMN "current_hub_id" UUID;

CREATE INDEX "vehicles_current_hub_id_idx" ON "vehicles"("current_hub_id");

ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_current_hub_id_fkey"
  FOREIGN KEY ("current_hub_id") REFERENCES "hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
