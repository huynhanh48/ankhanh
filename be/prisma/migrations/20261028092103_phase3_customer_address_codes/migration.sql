-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "province_code" VARCHAR(20),
ADD COLUMN     "province_name" VARCHAR(255),
ADD COLUMN     "ward_code" VARCHAR(20),
ADD COLUMN     "ward_name" VARCHAR(255);

-- CreateIndex
CREATE INDEX "customers_province_code_ward_code_idx" ON "customers"("province_code", "ward_code");
