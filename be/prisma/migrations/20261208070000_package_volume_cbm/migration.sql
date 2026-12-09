ALTER TABLE "packages" ADD COLUMN "volume_cbm" DECIMAL(18,6);
ALTER TABLE "packages" ADD CONSTRAINT "packages_volume_cbm_positive" CHECK ("volume_cbm" IS NULL OR "volume_cbm" > 0);
