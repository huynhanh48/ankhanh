import { describe, expect, it, vi } from "vitest";
import { ManifestService } from "../../../src/modules/manifests/services/manifest.service.js";

const trip = {
  id: "trip-1", status: "LOADING", planVersion: 1, originHubId: "hub-1",
  packages: [
    { status: "LOADED", package: { id: "package-1", trackingNumber: "PKG-1", weightKg: null, status: "IN_TRANSIT", currentTripId: "trip-1" } },
    { status: "PLANNED", package: { id: "package-2", trackingNumber: "PKG-2", weightKg: null, status: "AT_HUB", currentTripId: null } },
  ],
};
const serviceWith = (repository: Record<string, unknown>) => new ManifestService(repository as never, { record: vi.fn() } as never);

describe("ManifestService", () => {
  it("defaults manifest items to the currently loaded packages", async () => {
    const repository = { findTripContext: vi.fn().mockResolvedValue(trip), create: vi.fn().mockResolvedValue({ id: "manifest-1" }) };
    const service = serviceWith(repository);
    await service.create({ tripId: "trip-1" }, { actorId: "user-1" });
    expect(repository.create).toHaveBeenCalledWith("trip-1", "hub-1", expect.stringMatching(/^MAN-/), ["package-1"]);
  });

  it("rejects a manifest item that is not loaded", async () => {
    const repository = { findTripContext: vi.fn().mockResolvedValue(trip), create: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.create({ tripId: "trip-1", packageIds: ["package-2"] }, { actorId: "user-1" })).rejects.toMatchObject({ statusCode: 409, code: "PACKAGE_NOT_LOADED" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("rejects manifests for a non-LOADING trip", async () => {
    const repository = { findTripContext: vi.fn().mockResolvedValue({ ...trip, status: "PLANNED" }), create: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.create({ tripId: "trip-1" }, { actorId: "user-1" })).rejects.toMatchObject({ code: "TRIP_NOT_LOADING" });
  });
});
