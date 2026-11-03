import { describe, expect, it, vi } from "vitest";
import { ApprovalService } from "../../../src/modules/approvals/services/approval.service.js";

const trip = {
  id: "trip-1", status: "LOADING", planVersion: 4,
  packages: [
    { status: "LOADED", package: { id: "package-1", trackingNumber: "PKG-1", weightKg: "18.000" } },
    { status: "PLANNED", package: { id: "package-2", trackingNumber: "PKG-2", weightKg: "3.000" } },
  ],
};
const serviceWith = (repository: Record<string, unknown>) => new ApprovalService(repository as never, { record: vi.fn() } as never);

describe("ApprovalService", () => {
  it("snapshots missing packages, plan version, and counts", async () => {
    const repository = { findTripContext: vi.fn().mockResolvedValue(trip), findActive: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: "approval-1" }) };
    const service = serviceWith(repository);
    await service.request("trip-1", "Thieu kien", { actorId: "user-1" });
    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({
      tripId: "trip-1", planVersion: 4, plannedCount: 2, loadedCount: 1,
      missingPackageSnapshot: [{ packageId: "package-2", trackingNumber: "PKG-2", weightKg: "3.000" }],
    }));
  });

  it("does not require approval when every planned package is loaded", async () => {
    const repository = { findTripContext: vi.fn().mockResolvedValue({ ...trip, packages: [trip.packages[0]] }), findActive: vi.fn(), create: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.request("trip-1", "Thieu kien", { actorId: "user-1" })).rejects.toMatchObject({ code: "APPROVAL_NOT_REQUIRED" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("rejects a duplicate pending or approved request for the same plan version", async () => {
    const repository = { findTripContext: vi.fn().mockResolvedValue(trip), findActive: vi.fn().mockResolvedValue({ id: "existing" }), create: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.request("trip-1", "Thieu kien", { actorId: "user-1" })).rejects.toMatchObject({ code: "APPROVAL_EXISTS" });
  });
});
