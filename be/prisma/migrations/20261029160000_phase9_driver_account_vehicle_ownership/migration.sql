-- CreateEnum
CREATE TYPE "VehicleOwnership" AS ENUM ('COMPANY', 'EXTERNAL');

-- Company trucks versus subcontracted trucks; existing rows keep working as company vehicles.
ALTER TABLE "vehicles" ADD COLUMN "ownership" "VehicleOwnership" NOT NULL DEFAULT 'COMPANY';

-- Login account of a driver (optional): one account can only drive one driver profile.
ALTER TABLE "drivers" ADD COLUMN "user_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "drivers_user_id_key" ON "drivers"("user_id");

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
