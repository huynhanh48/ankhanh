-- AlterTable
ALTER TABLE "manifests" ADD COLUMN     "received_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "closed_at" TIMESTAMPTZ(6),
ADD COLUMN     "unloading_completed_at" TIMESTAMPTZ(6),
ADD COLUMN     "unloading_started_at" TIMESTAMPTZ(6);
