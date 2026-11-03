import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { TmsRepository } from "../../../src/modules/tms/repositories/tms.repository.js";

const tripId = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";

const reconciliationRepository = (manifest: unknown, rows: unknown[]) => {
  const prisma = {
    manifest: { findFirst: vi.fn().mockResolvedValue(manifest) },
    tripPackage: { findMany: vi.fn().mockResolvedValue(rows) },
  };
  return { repository: new TmsRepository(prisma as never), prisma };
};

describe("TmsRepository unload reconciliation", () => {
  it("reports remaining, damaged and unexpected packages as exceptions", async () => {
    const { repository } = reconciliationRepository(
      { id: "manifest-1", manifestNumber: "MAN-1", status: "DISPATCHED", items: [{ packageId: "p1" }, { packageId: "p2" }, { packageId: "p3" }] },
      [
        { packageId: "p1", status: "UNLOADED", package: { trackingNumber: "PKG-1", status: "AT_HUB" } },
        { packageId: "p2", status: "UNLOADED", package: { trackingNumber: "PKG-2", status: "DAMAGED" } },
        { packageId: "p3", status: "LOADED", package: { trackingNumber: "PKG-3", status: "IN_TRANSIT" } },
        { packageId: "p4", status: "UNLOADED", package: { trackingNumber: "PKG-4", status: "AT_HUB" } },
      ],
    );

    const result = await repository.unloadReconciliation(tripId);

    expect(result).toMatchObject({
      expectedCount: 3,
      unloadedCount: 2,
      remainingCount: 1,
      damagedCount: 1,
      unexpectedCount: 1,
      missingTrackingNumbers: ["PKG-3"],
      damagedTrackingNumbers: ["PKG-2"],
      unexpectedTrackingNumbers: ["PKG-4"],
      hasException: true,
      complete: false,
    });
  });

  it("marks a clean manifest as complete without exceptions", async () => {
    const { repository } = reconciliationRepository(
      { id: "manifest-1", manifestNumber: "MAN-1", status: "RECEIVED", items: [{ packageId: "p1" }, { packageId: "p2" }] },
      [
        { packageId: "p1", status: "UNLOADED", package: { trackingNumber: "PKG-1", status: "AT_HUB" } },
        { packageId: "p2", status: "UNLOADED", package: { trackingNumber: "PKG-2", status: "AT_HUB" } },
      ],
    );

    const result = await repository.unloadReconciliation(tripId);

    expect(result).toMatchObject({ expectedCount: 2, unloadedCount: 2, remainingCount: 0, hasException: false, complete: true });
  });

  it("falls back to all trip packages when no dispatched manifest exists", async () => {
    const { repository } = reconciliationRepository(null, [
      { packageId: "p1", status: "UNLOADED", package: { trackingNumber: "PKG-1", status: "AT_HUB" } },
      { packageId: "p2", status: "LOADED", package: { trackingNumber: "PKG-2", status: "IN_TRANSIT" } },
    ]);

    const result = await repository.unloadReconciliation(tripId);

    expect(result).toMatchObject({ manifestId: null, expectedCount: 2, unloadedCount: 1, remainingCount: 1, complete: false });
  });
});

describe("TmsRepository trip list query", () => {
  const listRepository = () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);
    const prisma = {
      $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
      trip: { findMany, count },
    };
    return { repository: new TmsRepository(prisma as never), findMany };
  };

  const base = { page: 1, pageSize: 10, archived: false };

  it("hides archived trips from the working list and shows them on request", async () => {
    const { repository, findMany } = listRepository();
    await repository.listTrips(base);
    expect(findMany.mock.calls[0]?.[0].where.archivedAt).toBeNull();

    await repository.listTrips({ ...base, archived: true });
    expect(findMany.mock.calls[1]?.[0].where.archivedAt).toEqual({ not: null });
  });

  it("defaults to newest trips first", async () => {
    const { repository, findMany } = listRepository();
    await repository.listTrips(base);
    expect(findMany.mock.calls[0]?.[0].orderBy).toEqual({ createdAt: "desc" });
  });

  it("applies a whitelisted sort column and direction", async () => {
    const { repository, findMany } = listRepository();
    await repository.listTrips({ ...base, sortBy: "tripNumber", sortOrder: "asc" });
    expect(findMany.mock.calls[0]?.[0].orderBy).toEqual({ tripNumber: "asc" });
  });

  it("ignores a non-whitelisted sort column instead of passing it to Prisma", async () => {
    const { repository, findMany } = listRepository();
    await repository.listTrips({ ...base, sortBy: "passwordHash", sortOrder: "asc" });
    expect(findMany.mock.calls[0]?.[0].orderBy).toEqual({ createdAt: "desc" });
  });

  it("filters by trip number, route, hubs, vehicle and date ranges", async () => {
    const { repository, findMany } = listRepository();
    await repository.listTrips({
      ...base,
      tripNumber: "TRP-1",
      routeId: "route-1",
      originHubId: "hub-a",
      destinationHubId: "hub-b",
      vehicleId: "vehicle-1",
      status: "LOADING",
      createdFrom: "2026-01-01T00:00:00.000Z",
      createdTo: "2026-02-01T00:00:00.000Z",
      departureFrom: "2026-01-05T00:00:00.000Z",
      departureTo: "2026-01-06T00:00:00.000Z",
    });
    expect(findMany.mock.calls[0]?.[0].where).toMatchObject({
      tripNumber: { contains: "TRP-1", mode: "insensitive" },
      routeId: "route-1",
      originHubId: "hub-a",
      destinationHubId: "hub-b",
      vehicleId: "vehicle-1",
      status: "LOADING",
      createdAt: { gte: new Date("2026-01-01T00:00:00.000Z"), lte: new Date("2026-02-01T00:00:00.000Z") },
      plannedDepartureAt: { gte: new Date("2026-01-05T00:00:00.000Z"), lte: new Date("2026-01-06T00:00:00.000Z") },
    });
  });
});

describe("TmsRepository route update protection", () => {
  const routeRepository = (tripCount: number, currentStops: unknown[] = []) => {
    const tx = {
      route: {
        findFirst: vi.fn().mockResolvedValue({ id: "route-1", originHubId: "hub-a", destinationHubId: "hub-b", _count: { trips: tripCount } }),
        update: vi.fn().mockImplementation(() => Promise.resolve({ id: "route-1" })),
      },
      routeStop: { deleteMany: vi.fn(), createMany: vi.fn(), findMany: vi.fn().mockResolvedValue(currentStops) },
    };
    const prisma = { $transaction: vi.fn((work: (client: typeof tx) => unknown) => work(tx)) };
    return { repository: new TmsRepository(prisma as never), tx };
  };

  it("rewrites stops for an unused route", async () => {
    const { repository, tx } = routeRepository(0);
    await repository.updateRoute("route-1", { name: "Tuyến mới" }, [{ hubId: "hub-a", sequence: 1 }, { hubId: "hub-b", sequence: 2 }]);
    expect(tx.routeStop.deleteMany).toHaveBeenCalledWith({ where: { routeId: "route-1" } });
    expect(tx.routeStop.createMany).toHaveBeenCalledWith({ data: [
      { routeId: "route-1", hubId: "hub-a", sequence: 1, plannedMinutes: undefined },
      { routeId: "route-1", hubId: "hub-b", sequence: 2, plannedMinutes: undefined },
    ] });
  });

  it("refuses to rewrite stops for a route already used by a trip", async () => {
    const { repository, tx } = routeRepository(1);
    await expect(repository.updateRoute("route-1", { name: "Tuyến mới" }, [{ hubId: "hub-a", sequence: 1 }, { hubId: "hub-b", sequence: 2 }]))
      .rejects.toMatchObject({ domainCode: "ROUTE_IN_USE" });
    expect(tx.routeStop.deleteMany).not.toHaveBeenCalled();
    expect(tx.route.update).not.toHaveBeenCalled();
  });

  it("allows a used route to be resubmitted with an unchanged stop plan", async () => {
    const { repository, tx } = routeRepository(4, [
      { hubId: "hub-a", sequence: 1, plannedMinutes: null },
      { hubId: "hub-b", sequence: 2, plannedMinutes: null },
    ]);
    await repository.updateRoute("route-1", { name: "Tuyến cũ" }, [
      { hubId: "hub-a", sequence: 1 },
      { hubId: "hub-b", sequence: 2 },
    ]);
    expect(tx.routeStop.deleteMany).not.toHaveBeenCalled();
    expect(tx.route.update).toHaveBeenCalled();
  });

  it("blocks a used route when the stop order changes", async () => {
    const { repository } = routeRepository(2, [
      { hubId: "hub-a", sequence: 1, plannedMinutes: null },
      { hubId: "hub-b", sequence: 2, plannedMinutes: null },
    ]);
    await expect(repository.updateRoute("route-1", { name: "Tuyến cũ" }, [
      { hubId: "hub-b", sequence: 1 },
      { hubId: "hub-a", sequence: 2 },
    ])).rejects.toMatchObject({ domainCode: "ROUTE_IN_USE" });
  });

  it("still allows metadata-only updates for a used route", async () => {
    const { repository, tx } = routeRepository(3);
    await repository.updateRoute("route-1", { estimatedMinutes: 90 }, undefined);
    expect(tx.route.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estimatedMinutes: 90 }) }));
  });
});

describe("TmsRepository load summary", () => {
  const summaryRepository = (rows: unknown[]) => {
    const prisma = {
      trip: {
        findUnique: vi.fn().mockResolvedValue({
          id: tripId,
          status: "LOADING",
          planVersion: 2,
          vehicleId: "vehicle-1",
          vehicle: { id: "vehicle-1", maxPayloadKg: new Prisma.Decimal(1000) },
          packages: rows,
        }),
      },
    };
    return new TmsRepository(prisma as never);
  };

  it("keeps planned as the plan denominator and reports remaining, loaded and totals", async () => {
    const repository = summaryRepository([
      { status: "LOADED", package: { weightKg: new Prisma.Decimal(100) } },
      { status: "LOADED", package: { weightKg: new Prisma.Decimal(200) } },
      { status: "PLANNED", package: { weightKg: new Prisma.Decimal(300) } },
      { status: "UNLOADED", package: { weightKg: new Prisma.Decimal(50) } },
    ]);

    const summary = await repository.loadSummary(tripId);

    expect(summary).toMatchObject({
      plannedCount: 3,
      remainingCount: 1,
      loadedCount: 2,
      unloadedCount: 1,
      totalCount: 4,
    });
    expect(summary.plannedWeightKg.toString()).toBe("600");
    expect(summary.loadedWeightKg.toString()).toBe("300");
    expect(summary.totalWeightKg.toString()).toBe("650");
    expect(summary.remainingPayloadKg.toString()).toBe("700");
  });

  it("treats missing package weights as zero without failing", async () => {
    const repository = summaryRepository([
      { status: "LOADED", package: { weightKg: null } },
      { status: "PLANNED", package: { weightKg: null } },
    ]);

    const summary = await repository.loadSummary(tripId);

    expect(summary).toMatchObject({ plannedCount: 2, remainingCount: 1, loadedCount: 1 });
    expect(summary.totalWeightKg.toString()).toBe("0");
    expect(summary.remainingPayloadKg.toString()).toBe("1000");
  });
});

describe("TmsRepository package planning", () => {
  const hubA = "11111111-1111-1111-1111-111111111111";
  const hubB = "22222222-2222-2222-2222-222222222222";

  const plannablePackage = (overrides: Record<string, unknown> = {}) => ({
    id: "package-1",
    trackingNumber: "PKG-1",
    currentHubId: hubA,
    currentTripId: null,
    assignedRouteId: null,
    status: "RECEIVED",
    weightKg: new Prisma.Decimal(5),
    shipment: { status: "CONFIRMED" },
    events: [{ eventType: "RECEIVED", hubId: hubA }],
    tripPackages: [],
    ...overrides,
  });

  const tripRow = { id: "trip-1", routeId: "route-1", vehicleId: "vehicle-1", originHubId: hubA, planVersion: 1, status: "PLANNED" };

  const planningRepository = (packages: unknown[], tripStatus = "PLANNED") => {
    const tx = {
      $queryRaw: vi.fn(),
      trip: {
        create: vi.fn().mockResolvedValue(tripRow),
        findUnique: vi.fn().mockResolvedValue({ ...tripRow, status: tripStatus }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "trip-1" }),
        update: vi.fn().mockResolvedValue({ planVersion: 2 }),
        // No other commitment of this truck/driver, so the availability guard passes.
        findMany: vi.fn().mockResolvedValue([]),
      },
      vehicle: {
        findFirst: vi.fn().mockResolvedValue({ id: "vehicle-1", isActive: true, maxPayloadKg: new Prisma.Decimal(1000) }),
        // Availability guard: the stub truck is free, so creation only exercises the package rules.
        findUnique: vi.fn().mockResolvedValue({ id: "vehicle-1", plateNumber: "29A-12345", type: "Truck", ownership: "COMPANY", maxPayloadKg: new Prisma.Decimal(1000), isActive: true }),
      },
      driver: {
        findUnique: vi.fn().mockResolvedValue({ id: "driver-1", code: "DRV-1", fullName: "Nguyen Van A", phone: null, isActive: true }),
      },
      package: { findMany: vi.fn().mockResolvedValue(packages), updateMany: vi.fn(), findUnique: vi.fn().mockResolvedValue(packages[0]), findFirst: vi.fn() },
      tripPackage: { createMany: vi.fn(), findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([]), update: vi.fn() },
      tripDepartureApproval: { updateMany: vi.fn() },
      packageLocation: { updateMany: vi.fn() },
      packageEvent: { create: vi.fn() },
    };
    const prisma = {
      $transaction: vi.fn((work: unknown) => (Array.isArray(work) ? Promise.all(work) : (work as (client: typeof tx) => unknown)(tx))),
      package: { findMany: vi.fn().mockResolvedValue(packages), count: vi.fn().mockResolvedValue(packages.length) },
    };
    return { repository: new TmsRepository(prisma as never), tx, prisma };
  };

  it("plans every package when the whole batch is eligible", async () => {
    const { repository, tx } = planningRepository([
      plannablePackage(),
      plannablePackage({ id: "package-2", trackingNumber: "PKG-2" }),
    ]);

    await repository.addPackages("trip-1", ["package-1", "package-2"]);

    expect(tx.tripPackage.createMany).toHaveBeenCalledWith({
      data: [
        { tripId: "trip-1", packageId: "package-1", status: "PLANNED" },
        { tripId: "trip-1", packageId: "package-2", status: "PLANNED" },
      ],
    });
  });

  it("rejects a package stored at another hub and writes nothing", async () => {
    const { repository, tx } = planningRepository([
      plannablePackage(),
      plannablePackage({ id: "package-2", trackingNumber: "PKG-EEF61AEA69D74ED3", currentHubId: hubB }),
    ]);

    await expect(repository.addPackages("trip-1", ["package-1", "package-2"])).rejects.toMatchObject({
      domainCode: "PACKAGE_NOT_AT_ORIGIN_HUB",
      details: {
        packages: [{ packageId: "package-2", trackingNumber: "PKG-EEF61AEA69D74ED3", code: "PACKAGE_NOT_AT_ORIGIN_HUB" }],
      },
    });
    expect(tx.tripPackage.createMany).not.toHaveBeenCalled();
    expect(tx.package.updateMany).not.toHaveBeenCalled();
    expect(tx.trip.update).not.toHaveBeenCalled();
  });

  it("reports every rejected package of a batch, not just the first", async () => {
    const { repository } = planningRepository([
      plannablePackage({ id: "package-1", trackingNumber: "PKG-1", currentHubId: hubB }),
      plannablePackage({ id: "package-2", trackingNumber: "PKG-2", weightKg: null }),
      plannablePackage({ id: "package-3", trackingNumber: "PKG-3" }),
    ]);

    const error = await repository
      .addPackages("trip-1", ["package-1", "package-2", "package-3"])
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ domainCode: "PACKAGE_NOT_AT_ORIGIN_HUB" });
    const issues = (error as { details: { packages: Array<{ trackingNumber: string; code: string }> } }).details.packages;
    expect(issues.map((issue) => issue.trackingNumber)).toEqual(["PKG-1", "PKG-2"]);
    expect(issues.map((issue) => issue.code)).toEqual(["PACKAGE_NOT_AT_ORIGIN_HUB", "PACKAGE_WEIGHT_REQUIRED"]);
  });

  it("names unknown package ids instead of silently planning the rest", async () => {
    const { repository, tx } = planningRepository([plannablePackage()]);

    await expect(repository.addPackages("trip-1", ["package-1", "package-missing"])).rejects.toMatchObject({
      domainCode: "PACKAGE_NOT_FOUND",
      details: { packages: [{ packageId: "package-missing", code: "PACKAGE_NOT_FOUND" }] },
    });
    expect(tx.tripPackage.createMany).not.toHaveBeenCalled();
  });

  it("keeps rejecting at scan time when the package left the hub after planning", async () => {
    const { repository, tx } = planningRepository(
      [plannablePackage({ currentHubId: hubB, assignedRouteId: "route-1" })],
      "LOADING",
    );
    tx.tripPackage.findUnique.mockResolvedValue({ tripId: "trip-1", packageId: "package-1", status: "PLANNED" });
    tx.$queryRaw.mockResolvedValue([{ id: "package-1" }]);

    await expect(repository.scanLoad("trip-1", "PKG-1", "user-1")).rejects.toMatchObject({
      domainCode: "PACKAGE_NOT_AT_ORIGIN_HUB",
    });
    expect(tx.tripPackage.update).not.toHaveBeenCalled();
  });

  it("rejects scan-load after an unload until the destination hub records receipt", async () => {
    const { repository, tx } = planningRepository(
      [plannablePackage({
        status: "AT_HUB",
        assignedRouteId: "route-1",
        events: [{ eventType: "UNLOADED", hubId: hubA }],
      })],
      "LOADING",
    );
    tx.tripPackage.findUnique.mockResolvedValue({ tripId: "trip-1", packageId: "package-1", status: "PLANNED" });
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "package-1" }]);

    await expect(repository.scanLoad("trip-1", "PKG-1", "user-1")).rejects.toMatchObject({
      domainCode: "PACKAGE_NOT_RECEIVED",
    });
    expect(tx.tripPackage.update).not.toHaveBeenCalled();
  });

  it("still blocks a load that would exceed vehicle payload", async () => {
    const { repository, tx } = planningRepository([
      plannablePackage({ assignedRouteId: "route-1" }),
    ], "LOADING");
    tx.tripPackage.findUnique.mockResolvedValue({ tripId: "trip-1", packageId: "package-1", status: "PLANNED" });
    tx.$queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "package-1" }])
      .mockResolvedValueOnce([{ total: new Prisma.Decimal(1000) }]);

    await expect(repository.scanLoad("trip-1", "PKG-1", "user-1")).rejects.toMatchObject({
      domainCode: "VEHICLE_OVERLOAD",
    });
    expect(tx.tripPackage.update).not.toHaveBeenCalled();
  });

  it("applies the same rules when a trip is created together with its packages", async () => {
    const { repository, tx } = planningRepository([plannablePackage()]);

    await repository.createTrip({
      routeId: "route-1",
      vehicleId: "vehicle-1",
      driverId: "driver-1",
      originHubId: hubA,
      destinationHubId: hubB,
      tripNumber: "TRP-1",
      packageIds: ["package-1"],
      resourceMode: "READY",
      estimatedMinutes: null,
    });

    expect(tx.trip.create).toHaveBeenCalled();
    expect(tx.tripPackage.createMany).toHaveBeenCalledWith({
      data: [{ tripId: "trip-1", packageId: "package-1", status: "PLANNED" }],
    });
  });

  it("refuses to create a trip whose package waits at another hub", async () => {
    const { repository, tx } = planningRepository([
      plannablePackage({ id: "package-2", trackingNumber: "PKG-EEF61AEA69D74ED3", currentHubId: hubB }),
    ]);

    await expect(repository.createTrip({
      routeId: "route-1",
      vehicleId: "vehicle-1",
      driverId: "driver-1",
      originHubId: hubA,
      destinationHubId: hubB,
      tripNumber: "TRP-EBAB748ED4274441",
      packageIds: ["package-2"],
      resourceMode: "READY",
      estimatedMinutes: null,
    })).rejects.toMatchObject({
      domainCode: "PACKAGE_NOT_AT_ORIGIN_HUB",
      details: {
        packages: [{ packageId: "package-2", trackingNumber: "PKG-EEF61AEA69D74ED3", code: "PACKAGE_NOT_AT_ORIGIN_HUB" }],
      },
    });
    expect(tx.tripPackage.createMany).not.toHaveBeenCalled();
    expect(tx.package.updateMany).not.toHaveBeenCalled();
  });

  it("rejects the whole create-trip batch when one package is not eligible", async () => {
    const { repository, tx } = planningRepository([
      plannablePackage(),
      plannablePackage({ id: "package-2", trackingNumber: "PKG-2", currentHubId: hubB }),
    ]);

    await expect(repository.createTrip({
      routeId: "route-1",
      vehicleId: "vehicle-1",
      driverId: "driver-1",
      originHubId: hubA,
      destinationHubId: hubB,
      tripNumber: "TRP-2",
      packageIds: ["package-1", "package-2"],
      resourceMode: "READY",
      estimatedMinutes: null,
    })).rejects.toMatchObject({ domainCode: "PACKAGE_NOT_AT_ORIGIN_HUB" });
    expect(tx.tripPackage.createMany).not.toHaveBeenCalled();
  });

  it("lists only packages the planning rules accept", async () => {
    const { repository, prisma } = planningRepository([
      plannablePackage(),
      plannablePackage({ id: "package-2", trackingNumber: "PKG-2", currentHubId: hubB }),
    ]);
    prisma.package.count.mockResolvedValue(1);

    const result = await repository.listPlanningCandidates(
      { routeId: "route-1", originHubId: hubA },
      { page: 1, pageSize: 25 },
    );

    expect(result.items.map((item) => item.trackingNumber)).toEqual(["PKG-1"]);
    expect(result.total).toBe(1);
  });

  it("searches package and shipment tracking numbers within the exact loading Hub and requested page", async () => {
    const { repository, prisma } = planningRepository([plannablePackage()]);

    await repository.listPlanningCandidates(
      { routeId: "route-1", originHubId: hubA },
      { page: 2, pageSize: 20, search: "PKG-" },
    );

    expect(prisma.package.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 20,
      take: 20,
      where: expect.objectContaining({
        currentHubId: hubA,
        status: { in: ["RECEIVED"] },
        currentTripId: null,
        weightKg: { gt: 0 },
        AND: expect.arrayContaining([
          expect.objectContaining({
            OR: [
              { trackingNumber: { contains: "PKG-", mode: "insensitive" } },
              { shipment: { trackingNumber: { contains: "PKG-", mode: "insensitive" } } },
            ],
          }),
        ]),
      }),
    }));
  });
});
