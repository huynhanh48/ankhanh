import { describe, expect, it, vi } from "vitest";
import { TmsService } from "../../../src/modules/tms/services/tms.service.js";
import { TmsDomainError } from "../../../src/modules/tms/tms.errors.js";

const hubA = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";
const hubB = "7a3e2efb-7d7f-44d4-b84f-b5b3bdbfe3a7";
const packageA = "d0716934-9c65-4411-a140-15d715ebf34e";
const context = { actorId: "user-1" };

const serviceWith = (
  repository: Record<string, unknown>,
  audit: { record: ReturnType<typeof vi.fn> } = { record: vi.fn() },
) => new TmsService(repository as never, audit as never);

describe("TmsService planning invariants", () => {
  it("updates a planned trip only after validating its route leg and hub access", async () => {
    const updatedTrip = { id: "trip-1", plannedDepartureAt: new Date("2026-11-02T08:00:00.000Z") };
    const repository = {
      getTrip: vi.fn().mockResolvedValue({
        id: "trip-1",
        status: "PLANNED",
        routeId: "route-1",
        originHubId: hubA,
        destinationHubId: hubB,
        plannedDepartureAt: null,
        resourceState: "READY",
        packages: [],
      }),
      findRoute: vi.fn().mockResolvedValue({
        id: "route-1",
        isActive: true,
        estimatedMinutes: 120,
        stops: [{ hubId: hubA, sequence: 1 }, { hubId: hubB, sequence: 2 }],
      }),
      countActiveHubs: vi.fn().mockResolvedValue(2),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      updateTrip: vi.fn().mockResolvedValue(updatedTrip),
    };
    const audit = { record: vi.fn() };
    const service = serviceWith(repository, audit);

    await expect(service.updateTrip("trip-1", {
      routeId: "route-1",
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [packageA],
      plannedDepartureAt: "2026-11-02T08:00:00.000Z",
    }, { ...context, permissions: new Set(["trip.plan"]) })).resolves.toBe(updatedTrip);

    expect(repository.updateTrip).toHaveBeenCalledWith(expect.objectContaining({
      tripId: "trip-1",
      routeId: "route-1",
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [packageA],
      plannedDepartureAt: new Date("2026-11-02T08:00:00.000Z"),
      resourceMode: undefined,
    }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "TRIP_UPDATED",
      entityId: "trip-1",
    }));
  });

  it("rejects trip edits that use an invalid route leg before writing", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({
        id: "trip-1",
        status: "PLANNED",
        routeId: "route-1",
        originHubId: hubA,
        destinationHubId: hubB,
        packages: [],
      }),
      findRoute: vi.fn().mockResolvedValue({
        id: "route-1",
        isActive: true,
        stops: [{ hubId: hubA, sequence: 2 }, { hubId: hubB, sequence: 1 }],
      }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      updateTrip: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.updateTrip("trip-1", {
      routeId: "route-1",
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [],
    }, context)).rejects.toMatchObject({ statusCode: 400, code: "ROUTE_STOP_INVALID" });
    expect(repository.updateTrip).not.toHaveBeenCalled();
  });

  it("requires trip.plan permission when replacing a trip package plan", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({
        id: "trip-1",
        status: "PLANNED",
        routeId: "route-1",
        originHubId: hubA,
        destinationHubId: hubB,
        packages: [{ packageId: packageA, status: "PLANNED" }],
      }),
    };
    const service = serviceWith(repository);

    await expect(service.updateTrip("trip-1", {
      routeId: "route-1",
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [],
    }, context)).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
  });

  it("rejects route stops that do not begin at the origin", async () => {
    const repository = { countActiveHubs: vi.fn(), createRoute: vi.fn() };
    const service = serviceWith(repository);
    await expect(service.createRoute({
      code: "R1", name: "Route", originHubId: hubA, destinationHubId: hubB,
      stops: [{ hubId: hubB, sequence: 1 }, { hubId: hubA, sequence: 2 }],
    }, context)).rejects.toMatchObject({ statusCode: 400, code: "ROUTE_STOP_INVALID" });
    expect(repository.createRoute).not.toHaveBeenCalled();
  });

  it("rejects a trip whose origin stop is after its destination stop", async () => {
    const repository = {
      findRoute: vi.fn().mockResolvedValue({
        id: "route-1", isActive: true, originHubId: hubA, destinationHubId: hubB,
        stops: [{ hubId: hubA, sequence: 2 }, { hubId: hubB, sequence: 1 }],
      }),
      findActiveVehicle: vi.fn(),
      findActiveDriver: vi.fn(),
      createTrip: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.createTrip({
      routeId: "route-1", vehicleId: "vehicle-1", driverId: "driver-1",
      originHubId: hubA, destinationHubId: hubB, packageIds: [], resourceMode: "READY",
    }, context)).rejects.toMatchObject({ statusCode: 400, code: "ROUTE_STOP_INVALID" });
    expect(repository.createTrip).not.toHaveBeenCalled();
  });

  it("denies trip creation when the operator lacks access to the loading hub", async () => {
    const repository = {
      findRoute: vi.fn().mockResolvedValue({
        id: "route-1",
        isActive: true,
        originHubId: hubA,
        destinationHubId: hubB,
        stops: [{ hubId: hubA, sequence: 1 }, { hubId: hubB, sequence: 2 }],
      }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      findActiveVehicle: vi.fn(),
      findActiveDriver: vi.fn(),
      createTrip: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.createTrip({
      routeId: "route-1",
      vehicleId: "vehicle-1",
      driverId: "driver-1",
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [],
      resourceMode: "READY",
    }, context)).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.createTrip).not.toHaveBeenCalled();
  });

  it("denies a scan when the operator lacks active access to the origin hub", async () => {
    const repository = {
      findLoadContext: vi.fn().mockResolvedValue({ id: "trip-1", originHubId: hubA, status: "LOADING" }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      scanLoad: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.scanLoad("trip-1", "PKG-1", "scan-key-1", context)).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.scanLoad).not.toHaveBeenCalled();
  });

  it("denies transfer trip lookup without active origin-hub access", async () => {
    const repository = {
      countActiveHubs: vi.fn().mockResolvedValue(2),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      listTransferOptions: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.listTransferOptions({
      originHubId: hubA,
      destinationHubId: hubB,
      page: 1,
      pageSize: 25,
    }, "user-1")).rejects.toMatchObject({
      statusCode: 403,
      code: "HUB_ACCESS_DENIED",
    });
    expect(repository.listTransferOptions).not.toHaveBeenCalled();
  });

  it("returns transfer trips after validating active hubs and origin-hub access", async () => {
    const options = { items: [{ id: "trip-1", tripNumber: "TRP-1" }], total: 1, page: 1, pageSize: 25 };
    const repository = {
      countActiveHubs: vi.fn().mockResolvedValue(2),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      listTransferOptions: vi.fn().mockResolvedValue(options),
    };
    const service = serviceWith(repository);
    await expect(service.listTransferOptions({
      originHubId: hubA,
      destinationHubId: hubB,
      page: 1,
      pageSize: 25,
    }, "user-1")).resolves.toEqual(options);
    expect(repository.hasHubAccess).toHaveBeenCalledWith("user-1", hubA);
    expect(repository.listTransferOptions).toHaveBeenCalledWith({
      originHubId: hubA,
      destinationHubId: hubB,
      page: 1,
      pageSize: 25,
    });
  });

  it("denies adding packages to a trip without active origin-hub access", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      addPackages: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.addPackages("trip-1", ["package-1"], "điều phối chuyến", context)).rejects.toMatchObject({
      statusCode: 403,
      code: "HUB_ACCESS_DENIED",
    });
    expect(repository.addPackages).not.toHaveBeenCalled();
  });

  it("audits the reason when adding packages to an existing trip plan", async () => {
    const trip = { id: "trip-1", planVersion: 2 };
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      addPackages: vi.fn().mockResolvedValue(trip),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = serviceWith(repository, audit);

    await expect(service.addPackages(
      "trip-1",
      ["package-1"],
      "Điều chuyển kiện",
      context,
    )).resolves.toEqual(trip);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "TRIP_PACKAGES_PLANNED",
      entityId: "trip-1",
      metadata: {
        packageIds: ["package-1"],
        planVersion: 2,
        reason: "Điều chuyển kiện",
      },
    }));
  });

  it("denies a mobile loading session without origin-hub access", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({ id: "trip-1", status: "LOADING", originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      loadSummary: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.getLoadingSession("trip-1", "user-1")).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.loadSummary).not.toHaveBeenCalled();
  });

  it("rejects a mobile loading session when the trip is not LOADING", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({ id: "trip-1", status: "PLANNED", originHubId: hubA }),
      hasHubAccess: vi.fn(),
      loadSummary: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.getLoadingSession("trip-1", "user-1")).rejects.toMatchObject({ code: "TRIP_NOT_LOADING" });
  });

  it("denies a mobile unloading session without destination-hub access", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({
        id: "trip-1", status: "ARRIVED", unloadingStartedAt: new Date(), destinationHubId: hubB,
      }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      loadSummary: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.getUnloadingSession("trip-1", "user-1")).rejects.toMatchObject({
      statusCode: 403,
      code: "HUB_ACCESS_DENIED",
    });
    expect(repository.hasHubAccess).toHaveBeenCalledWith("user-1", hubB);
    expect(repository.loadSummary).not.toHaveBeenCalled();
  });

  it("rejects a mobile unloading session before the trip arrives", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({ id: "trip-1", status: "DEPARTED" }),
      hasHubAccess: vi.fn(),
      loadSummary: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.getUnloadingSession("trip-1", "user-1")).rejects.toMatchObject({
      code: "TRIP_NOT_ARRIVED",
    });
    expect(repository.hasHubAccess).not.toHaveBeenCalled();
  });

  it("rejects a mobile unloading session before unloading starts", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({
        id: "trip-1", status: "ARRIVED", unloadingStartedAt: null, destinationHubId: hubB,
      }),
      hasHubAccess: vi.fn(),
      loadSummary: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.getUnloadingSession("trip-1", "user-1")).rejects.toMatchObject({
      code: "UNLOADING_NOT_STARTED",
    });
    expect(repository.hasHubAccess).not.toHaveBeenCalled();
  });

  it("returns an unloading session after verifying the destination hub", async () => {
    const trip = {
      id: "trip-1", status: "ARRIVED", unloadingStartedAt: new Date(), destinationHubId: hubB,
    };
    const summary = { tripId: "trip-1", unloadedCount: 1 };
    const reconciliation = { expectedCount: 2, unloadedCount: 1, remainingCount: 1, complete: false, hasException: false };
    const repository = {
      getTrip: vi.fn().mockResolvedValue(trip),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      loadSummary: vi.fn().mockResolvedValue(summary),
      unloadReconciliation: vi.fn().mockResolvedValue(reconciliation),
    };
    const service = serviceWith(repository);
    await expect(service.getUnloadingSession("trip-1", "user-1")).resolves.toEqual({
      trip,
      summary,
      reconciliation,
    });
    expect(repository.hasHubAccess).toHaveBeenCalledWith("user-1", hubB);
  });

  it("returns a completed unloading session for a closed trip", async () => {
    const trip = {
      id: "trip-1",
      status: "CLOSED",
      unloadingStartedAt: new Date(),
      unloadingCompletedAt: new Date(),
      destinationHubId: hubB,
    };
    const summary = { tripId: "trip-1", unloadedCount: 2 };
    const reconciliation = { expectedCount: 2, unloadedCount: 2, remainingCount: 0, complete: true, hasException: false };
    const repository = {
      getTrip: vi.fn().mockResolvedValue(trip),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      loadSummary: vi.fn().mockResolvedValue(summary),
      unloadReconciliation: vi.fn().mockResolvedValue(reconciliation),
    };
    const service = serviceWith(repository);
    await expect(service.getUnloadingSession("trip-1", "user-1")).resolves.toEqual({
      trip,
      summary,
      reconciliation,
    });
  });

  it("rejects an intermediate stop edit once the route is used by a trip", async () => {
    const repository = {
      findRoute: vi.fn().mockResolvedValue({ id: "route-1", isActive: true, originHubId: hubA, destinationHubId: hubB, stops: [] }),
      countActiveHubs: vi.fn().mockResolvedValue(3),
      updateRoute: vi.fn().mockRejectedValue(new TmsDomainError("ROUTE_IN_USE", "Route in use")),
    };
    const service = serviceWith(repository);
    await expect(service.updateRoute("route-1", {
      stops: [
        { hubId: hubA, sequence: 1 },
        { hubId: "5a3e2efb-7d7f-44d4-b84f-b5b3bdbfe3a7", sequence: 2 },
        { hubId: hubB, sequence: 3 },
      ],
    }, context)).rejects.toMatchObject({ statusCode: 409, code: "ROUTE_IN_USE" });
  });

  it("rejects route stops that do not keep the existing endpoints", async () => {
    const repository = {
      findRoute: vi.fn().mockResolvedValue({ id: "route-1", isActive: true, originHubId: hubA, destinationHubId: hubB, stops: [] }),
      countActiveHubs: vi.fn(),
      updateRoute: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.updateRoute("route-1", {
      stops: [{ hubId: hubB, sequence: 1 }, { hubId: hubA, sequence: 2 }],
    }, context)).rejects.toMatchObject({ statusCode: 400, code: "ROUTE_STOP_INVALID" });
    expect(repository.updateRoute).not.toHaveBeenCalled();
  });

  it("keeps intermediate hubs in order when updating a route", async () => {
    const middle = "5a3e2efb-7d7f-44d4-b84f-b5b3bdbfe3a7";
    const repository = {
      findRoute: vi.fn().mockResolvedValue({ id: "route-1", isActive: true, originHubId: hubA, destinationHubId: hubB, stops: [] }),
      countActiveHubs: vi.fn().mockResolvedValue(3),
      updateRoute: vi.fn().mockImplementation((_id: string, _input: unknown, stops: unknown) => Promise.resolve({ id: "route-1", stops })),
    };
    const service = serviceWith(repository);
    const result = await service.updateRoute("route-1", {
      stops: [
        { hubId: hubB, sequence: 3 },
        { hubId: hubA, sequence: 1 },
        { hubId: middle, sequence: 2 },
      ],
    }, context);
    expect(repository.updateRoute).toHaveBeenCalledWith("route-1", expect.anything(), [
      { hubId: hubA, sequence: 1 },
      { hubId: middle, sequence: 2 },
      { hubId: hubB, sequence: 3 },
    ]);
    expect(result).toMatchObject({ id: "route-1" });
  });

  it("denies arrival when the operator lacks destination hub access", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ id: "trip-1", destinationHubId: hubB }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      arrive: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.arrive("trip-1", context)).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.arrive).not.toHaveBeenCalled();
  });

  it("rejects planning while the trip is not PLANNED", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      addPackages: vi.fn().mockRejectedValue(new TmsDomainError("TRIP_NOT_EDITABLE", "Trip not editable")),
    };
    const service = serviceWith(repository);
    await expect(service.addPackages("trip-1", [hubA], "điều phối chuyến", context)).rejects.toMatchObject({ statusCode: 409, code: "TRIP_NOT_EDITABLE" });
  });
});

describe("TmsService package eligibility", () => {
  it("lists packages for a valid route leg after checking the route and Hub scope", async () => {
    const candidates = { items: [], total: 0, page: 1, pageSize: 25 };
    const query = {
      routeId: "route-1",
      originHubId: hubA,
      destinationHubId: hubB,
      page: 1,
      pageSize: 25,
    };
    const route = {
      id: "route-1",
      isActive: true,
      stops: [
        { hubId: hubA, sequence: 1 },
        { hubId: hubB, sequence: 2 },
      ],
    };
    const repository = {
      findRoute: vi.fn().mockResolvedValue(route),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      listPlanningCandidates: vi.fn().mockResolvedValue(candidates),
    };
    const service = serviceWith(repository);

    await expect(service.listPlanningCandidatesForRoute(query, "user-1"))
      .resolves.toEqual(candidates);
    expect(repository.hasHubAccess).toHaveBeenCalledWith("user-1", hubA);
    expect(repository.listPlanningCandidates).toHaveBeenCalledWith(
      { routeId: "route-1", originHubId: hubA },
      query,
    );
  });

  it("rejects a route leg whose destination is not after its origin", async () => {
    const repository = {
      findRoute: vi.fn().mockResolvedValue({
        id: "route-1",
        isActive: true,
        stops: [
          { hubId: hubA, sequence: 2 },
          { hubId: hubB, sequence: 1 },
        ],
      }),
      hasHubAccess: vi.fn(),
      listPlanningCandidates: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.listPlanningCandidatesForRoute({
      routeId: "route-1",
      originHubId: hubA,
      destinationHubId: hubB,
      page: 1,
      pageSize: 25,
    }, "user-1")).rejects.toMatchObject({ statusCode: 400, code: "ROUTE_STOP_INVALID" });
    expect(repository.listPlanningCandidates).not.toHaveBeenCalled();
  });

  it("returns the plan-eligible packages of a trip inside the operator hub", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({ id: "trip-1", originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      listPlanningCandidates: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25 }),
    };
    const service = serviceWith(repository);
    await expect(service.listEligiblePackages("trip-1", { page: 1, pageSize: 25 }, "user-1"))
      .resolves.toMatchObject({ total: 0 });
    expect(repository.listPlanningCandidates).toHaveBeenCalledWith(
      { id: "trip-1", originHubId: hubA },
      { page: 1, pageSize: 25 },
    );
  });

  it("denies listing when the operator cannot reach the loading hub", async () => {
    const repository = {
      getTrip: vi.fn().mockResolvedValue({ id: "trip-1", originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      listPlanningCandidates: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.listEligiblePackages("trip-1", { page: 1, pageSize: 25 }, "user-1"))
      .rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.listPlanningCandidates).not.toHaveBeenCalled();
  });

  it("passes package-level rejection details to the API error", async () => {
    const details = {
      packages: [{ packageId: "package-2", trackingNumber: "PKG-2", code: "PACKAGE_NOT_AT_ORIGIN_HUB", message: "Package is at another hub" }],
    };
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      addPackages: vi.fn().mockRejectedValue(new TmsDomainError("PACKAGE_NOT_AT_ORIGIN_HUB", "Package is at another hub than the trip loading hub", details)),
    };
    const service = serviceWith(repository);
    await expect(service.addPackages("trip-1", ["package-2"], "điều phối chuyến", context)).rejects.toMatchObject({
      statusCode: 409,
      code: "PACKAGE_NOT_AT_ORIGIN_HUB",
      details,
    });
  });

  it("cancels a trip that never left and audits the reason", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ id: "trip-1", status: "PLANNED", originHubId: hubA, destinationHubId: hubB }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      cancelTrip: vi.fn().mockResolvedValue({ id: "trip-1", status: "CANCELLED" }),
    };
    const audit = { record: vi.fn() };
    const service = serviceWith(repository, audit);

    const trip = await service.cancelTrip("trip-1", "Xe hỏng, không chạy được", context);

    expect(trip).toMatchObject({ status: "CANCELLED" });
    expect(repository.cancelTrip).toHaveBeenCalledWith("trip-1", "Xe hỏng, không chạy được");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TRIP_CANCELLED" }));
  });

  it("refuses to cancel a trip outside the origin hub scope", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ id: "trip-1", status: "PLANNED", originHubId: hubA, destinationHubId: hubB }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      cancelTrip: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.cancelTrip("trip-1", "Đổi kế hoạch", context)).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.cancelTrip).not.toHaveBeenCalled();
  });

  it("maps the cancellation guards to their API codes", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ id: "trip-1", status: "LOADING", originHubId: hubA, destinationHubId: hubB }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      cancelTrip: vi.fn().mockRejectedValue(new TmsDomainError("TRIP_HAS_LOADED_PACKAGES", "loaded", { loadedCount: 2 })),
    };
    const service = serviceWith(repository);
    await expect(service.cancelTrip("trip-1", "Hủy", context)).rejects.toMatchObject({ statusCode: 409, code: "TRIP_HAS_LOADED_PACKAGES" });
  });

  it("archives finished trips and audits what was moved", async () => {
    const repository = {
      archiveTrips: vi.fn().mockResolvedValue({ archived: ["TRP-1", "TRP-2"], restored: [], skipped: [{ tripNumber: "TRP-3", code: "TRIP_NOT_ARCHIVABLE", status: "DEPARTED" }] }),
    };
    const audit = { record: vi.fn() };
    const service = serviceWith(repository, audit);

    const result = await service.archiveTrips(["trip-1", "trip-2", "trip-3"], true, context);

    expect(result).toMatchObject({ archived: ["TRP-1", "TRP-2"] });
    expect(repository.archiveTrips).toHaveBeenCalledWith(["trip-1", "trip-2", "trip-3"], true);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "TRIPS_ARCHIVED",
      metadata: expect.objectContaining({ skipped: [expect.objectContaining({ code: "TRIP_NOT_ARCHIVABLE" })] }),
    }));
  });

  it("restores archived trips with the same command", async () => {
    const repository = { archiveTrips: vi.fn().mockResolvedValue({ archived: [], restored: ["TRP-1"], skipped: [] }) };
    const audit = { record: vi.fn() };
    const service = serviceWith(repository, audit);

    await expect(service.archiveTrips(["trip-1"], false, context)).resolves.toMatchObject({ restored: ["TRP-1"] });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TRIPS_RESTORED" }));
  });

  it("purges archived trips and audits exactly what was destroyed", async () => {
    const repository = {
      purgeTrips: vi.fn().mockResolvedValue({
        deleted: ["TRP-1"],
        skipped: [{ tripNumber: "TRP-2", code: "TRIP_HAS_DOCUMENTS", status: "CLOSED" }],
      }),
    };
    const audit = { record: vi.fn() };
    const service = serviceWith(repository, audit);

    const result = await service.purgeTrips(["trip-1", "trip-2"], context);

    expect(result).toMatchObject({ deleted: ["TRP-1"] });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "TRIPS_PURGED",
      metadata: expect.objectContaining({ requested: 2, deleted: ["TRP-1"] }),
    }));
  });
});

describe("TmsService start loading hub scope", () => {
  it("denies starting a loading session without origin hub access", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ id: "trip-1", originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      startLoading: vi.fn(),
    };
    const service = serviceWith(repository);
    await expect(service.startLoading("trip-1", "user-1", context)).rejects.toMatchObject({
      statusCode: 403,
      code: "HUB_ACCESS_DENIED",
    });
    expect(repository.startLoading).not.toHaveBeenCalled();
  });

  it("starts the loading session inside the operator hub", async () => {
    const repository = {
      findTransferContext: vi.fn().mockResolvedValue({ id: "trip-1", originHubId: hubA }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      startLoading: vi.fn().mockResolvedValue({ id: "trip-1", status: "LOADING" }),
    };
    const service = serviceWith(repository);
    await expect(service.startLoading("trip-1", "user-1", context)).resolves.toMatchObject({ status: "LOADING" });
    expect(repository.startLoading).toHaveBeenCalledWith("trip-1");
  });
});
