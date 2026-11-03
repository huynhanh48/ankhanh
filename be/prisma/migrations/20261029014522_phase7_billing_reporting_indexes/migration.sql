-- CreateIndex
CREATE INDEX "freight_charges_created_at_idx" ON "freight_charges"("created_at");

-- CreateIndex
CREATE INDEX "freight_charges_status_due_at_idx" ON "freight_charges"("status", "due_at");

-- CreateIndex
CREATE INDEX "freight_payments_freight_charge_id_paid_at_idx" ON "freight_payments"("freight_charge_id", "paid_at");

-- CreateIndex
CREATE INDEX "packages_created_at_idx" ON "packages"("created_at");

-- CreateIndex
CREATE INDEX "shipments_created_at_idx" ON "shipments"("created_at");
