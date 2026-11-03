import { describe, expect, it, vi } from "vitest";
import { BillingService } from "../../../src/modules/billing/services/billing.service.js";

const serviceWith = (repository: Record<string, unknown>) => new BillingService(repository as never, { record: vi.fn() } as never);
const context = { actorId: "user-1" };

describe("BillingService", () => {
  it("rejects a charge for a missing shipment", async () => {
    const repository = { shipmentExists: vi.fn().mockResolvedValue(false), createCharge: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.createCharge("missing", { code: "F", amount: "10.00", currency: "VND" }, context)).rejects.toMatchObject({ statusCode: 404 });
    expect(repository.createCharge).not.toHaveBeenCalled();
  });

  it("does not report a missing shipment as an empty list", async () => {
    const repository = { shipmentExists: vi.fn().mockResolvedValue(false), listByShipment: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.listByShipment("missing")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("records a payment through the transactional repository", async () => {
    const repository = { recordPayment: vi.fn().mockResolvedValue({ id: "charge-1", status: "PAID" }) };
    const service = serviceWith(repository);
    await expect(service.recordPayment("charge-1", { amount: "100.00", method: "CASH" }, context)).resolves.toMatchObject({ status: "PAID" });
    expect(repository.recordPayment).toHaveBeenCalledWith("charge-1", { amount: "100.00", method: "CASH" }, "user-1");
  });
});
