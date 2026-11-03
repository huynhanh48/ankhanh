CREATE TABLE "shipment_status_updates" (
    "id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "label" VARCHAR(128) NOT NULL,
    "description" VARCHAR(500),
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "shipment_status_updates_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "shipment_status_updates_shipment_id_deleted_at_occurred_at_idx"
    ON "shipment_status_updates"("shipment_id", "deleted_at", "occurred_at");

ALTER TABLE "shipment_status_updates"
    ADD CONSTRAINT "shipment_status_updates_shipment_id_fkey"
    FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
