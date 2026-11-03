import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { evaluateDeparture, type DepartureFacts } from "../../../src/modules/approvals/repositories/departure.repository.js";
import { DepartureService } from "../../../src/modules/approvals/services/departure.service.js";

/** Free resources and no earlier commitment: the baseline every other test changes on purpose. */
const freeResource: DepartureFacts["resource"] = {
  vehicleBusyTrip: null,
  driverBusyTrip: null,
  earlierPlannedTrip: null,
  vehicleCurrentHubId: null,
  resourceState: "READY",
};

const facts = (overrides: Partial<DepartureFacts> = {}): DepartureFacts => ({
  trip: {
    id: "trip-1", tripNumber: "TRP-1", status: "LOADING", planVersion: 1,
    vehicleId: "vehicle-1", driverId: "driver-1", originHubId: "hub-a", destinationHubId: "hub-b",
    plannedDepartureAt: null, resourceState: "READY",
  },
  resource: freeResource,
  hubAccess: true,
  vehicle: { id: "vehicle-1", plateNumber: "51C-12345", maxPayloadKg: new Prisma.Decimal(1000) },
  driver: { id: "driver-1", fullName: "Nguyễn Văn A" },
  plannedCount: 3,
  loadedCount: 3,
  missingCount: 0,
  loadedWeightKg: new Prisma.Decimal(300),
  maxPayloadKg: new Prisma.Decimal(1000),
  overloaded: false,
  weightUnavailable: false,
  locationConflict: false,
  approvalId: null,
  approvalStale: false,
  manifest: { id: "manifest-1", manifestNumber: "MAN-1", status: "SEALED" },
  draftManifest: null,
  draftManifestCount: 0,
  manifestPackageMismatch: false,
  ...overrides,
});

describe("evaluateDeparture", () => {
  it("allow departure only when every guard passes", () => {
    expect(evaluateDeparture(facts())).toEqual({ canDepart: true, blocking: [] });
  });

  it("requires a confirmed manifest", () => {
    expect(evaluateDeparture(facts({ manifest: null, draftManifestCount: 1 })).blocking.map((issue) => issue.code)).toEqual(["MANIFEST_NOT_CONFIRMED"]);
    expect(evaluateDeparture(facts({ manifest: null })).blocking.map((issue) => issue.code)).toEqual(["MANIFEST_REQUIRED"]);
  });

  it("blocks overloaded trips even when the plan is fully loaded", () => {
    const result = evaluateDeparture(facts({ loadedWeightKg: new Prisma.Decimal(1200), overloaded: true }));
    expect(result.canDepart).toBe(false);
    expect(result.blocking.map((issue) => issue.code)).toContain("VEHICLE_OVERLOAD");
  });

  it("requires a valid approval when packages are missing", () => {
    const codes = evaluateDeparture(facts({ loadedCount: 2, missingCount: 1 })).blocking.map((issue) => issue.code);
    expect(codes).toEqual(["MISSING_PACKAGES_APPROVAL_REQUIRED"]);
    expect(evaluateDeparture(facts({ loadedCount: 2, missingCount: 1, approvalId: "approval-1" })).canDepart).toBe(true);
    expect(evaluateDeparture(facts({ loadedCount: 2, missingCount: 1, approvalId: "approval-1", approvalStale: true })).blocking.map((issue) => issue.code))
      .toEqual(["APPROVAL_STALE"]);
  });

  it("blocks trips without a vehicle, driver or loaded packages", () => {
    const codes = evaluateDeparture(facts({ trip: { ...facts().trip, vehicleId: null }, vehicle: null, driver: null })).blocking.map((issue) => issue.code);
    expect(codes).toContain("VEHICLE_NOT_FOUND");
    expect(codes).toContain("DRIVER_NOT_FOUND");
    expect(evaluateDeparture(facts({ loadedCount: 0 })).blocking.map((issue) => issue.code)).toContain("TRIP_HAS_NO_LOADED_PACKAGES");
  });

  it("blocks unmeasured or mislocated packages and stale manifests", () => {
    expect(evaluateDeparture(facts({ weightUnavailable: true })).blocking.map((issue) => issue.code)).toContain("PACKAGE_WEIGHT_REQUIRED");
    expect(evaluateDeparture(facts({ locationConflict: true })).blocking.map((issue) => issue.code)).toContain("PACKAGE_LOCATION_CONFLICT");
    expect(evaluateDeparture(facts({ manifestPackageMismatch: true })).blocking.map((issue) => issue.code)).toEqual(["MANIFEST_PACKAGE_MISMATCH"]);
  });

  it("blocks departure when hub access is missing or the trip is not loading", () => {
    expect(evaluateDeparture(facts({ hubAccess: false })).blocking.map((issue) => issue.code)).toContain("HUB_ACCESS_DENIED");
    expect(evaluateDeparture(facts({ trip: { ...facts().trip, status: "PLANNED" } })).blocking.map((issue) => issue.code)).toContain("TRIP_NOT_LOADING");
  });
});

describe("DepartureService readiness", () => {
  it("returns the draft manifest needed by the operator to confirm it", async () => {
    const draftManifest = {
      id: "draft-1",
      manifestNumber: "MAN-DRAFT",
      status: "DRAFT",
    };
    const repository = {
      readiness: vi.fn().mockResolvedValue({
        facts: facts({
          manifest: null,
          draftManifest,
          draftManifestCount: 1,
        }),
        canDepart: false,
        blocking: [{ code: "MANIFEST_NOT_CONFIRMED", message: "Manifest must be confirmed before departure" }],
      }),
    };
    const service = new DepartureService(repository as never, { record: vi.fn() } as never);

    await expect(service.readiness("trip-1", "user-1")).resolves.toMatchObject({
      draftManifest,
      draftManifestCount: 1,
    });
  });

  it("blocks departure while the truck or the driver is still on another trip", () => {
    const busy = {
      tripId: "trip-0", tripNumber: "TRP-0", status: "DEPARTED" as const,
      originHubId: "hub-a", destinationHubId: "hub-b",
      plannedDepartureAt: null, departedAt: null, arrivedAt: null, closedAt: null, estimatedMinutes: null,
    };
    expect(evaluateDeparture(facts({ resource: { ...freeResource, vehicleBusyTrip: busy } })).blocking.map((issue) => issue.code))
      .toEqual(["VEHICLE_BUSY"]);
    expect(evaluateDeparture(facts({ resource: { ...freeResource, driverBusyTrip: busy } })).blocking.map((issue) => issue.code))
      .toEqual(["DRIVER_BUSY"]);
  });

  it("blocks departure while an earlier trip of the same resources is not finished", () => {
    const earlier = {
      tripId: "trip-0", tripNumber: "TRP-0", status: "PLANNED" as const,
      originHubId: "hub-a", destinationHubId: "hub-b",
      plannedDepartureAt: null, departedAt: null, arrivedAt: null, closedAt: null, estimatedMinutes: null,
    };
    const codes = evaluateDeparture(facts({ resource: { ...freeResource, earlierPlannedTrip: earlier } })).blocking.map((issue) => issue.code);
    expect(codes).toEqual(["RESOURCE_NOT_READY"]);
  });

  it("blocks departure when the truck is known to be at another hub", () => {
    const codes = evaluateDeparture(facts({ resource: { ...freeResource, vehicleCurrentHubId: "hub-c" } })).blocking.map((issue) => issue.code);
    expect(codes).toEqual(["VEHICLE_WRONG_HUB"]);
    // The truck is already at the loading hub: nothing to block.
    expect(evaluateDeparture(facts({ resource: { ...freeResource, vehicleCurrentHubId: "hub-a" } })).canDepart).toBe(true);
  });
});
