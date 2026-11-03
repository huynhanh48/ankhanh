import { describe, expect, it, vi } from "vitest";
import { WmsRepository } from "../../../src/modules/wms/repositories/wms.repository.js";

const hubA = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";
const hubB = "7a3e2efb-7d7f-44d4-b84f-b5b3bdbfe3a7";

const packageRow = (overrides: Record<string, unknown> = {}) => ({
  id: "package-1",
  trackingNumber: "PKG-1",
  status: "CREATED",
  currentHubId: null,
  currentTripId: null,
  assignedRouteId: null,
  assignedRoute: null,
  events: [{ eventType: "CREATED", hubId: null, tripId: null }],
  tripPackages: [],
  ...overrides,
});

const receivingRepository = (
  packages: unknown[],
  result: unknown[] = [{ id: "package-1", status: "RECEIVED", currentHubId: hubA }],
) => {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    package: {
      findMany: vi.fn().mockResolvedValueOnce(packages).mockResolvedValueOnce(result),
      update: vi.fn().mockResolvedValue(undefined),
    },
    packageEvent: { create: vi.fn().mockResolvedValue(undefined) },
    packageLocation: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue(undefined),
    },
    warehouseLocation: { findFirst: vi.fn().mockResolvedValue({ id: "location-1" }) },
  };
  const prisma = {
    $transaction: vi.fn((work: (client: typeof tx) => unknown) => work(tx)),
  };
  return { repository: new WmsRepository(prisma as never), tx };
};

describe("WmsRepository package receipt", () => {
  it("locks package rows and records receipt, Hub, actor and storage location atomically", async () => {
    const parcel = packageRow();
    const { repository, tx } = receivingRepository([parcel]);

    await expect(repository.receivePackages(
      hubA,
      { packageIds: ["package-1"], warehouseLocationId: "location-1" },
      "user-1",
    )).resolves.toMatchObject([{ id: "package-1", status: "RECEIVED" }]);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.package.update).toHaveBeenCalledWith({
      where: { id: "package-1" },
      data: { currentHubId: hubA, status: "RECEIVED" },
    });
    expect(tx.packageLocation.updateMany).toHaveBeenCalledWith({
      where: { packageId: "package-1", isCurrent: true },
      data: expect.objectContaining({ isCurrent: false }),
    });
    expect(tx.packageLocation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        packageId: "package-1",
        warehouseLocationId: "location-1",
      }),
    });
    expect(tx.packageEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        packageId: "package-1",
        hubId: hubA,
        eventType: "RECEIVED",
        status: "RECEIVED",
        metadata: { actorId: "user-1", warehouseLocationId: "location-1" },
      }),
    });
  });

  describe("WmsRepository receipt reversal", () => {
    const reversiblePackage = (overrides: Record<string, unknown> = {}) => ({
      id: "package-1",
      currentHubId: hubA,
      currentTripId: null,
      assignedRouteId: null,
      assignedRoute: null,
      status: "RECEIVED",
      shipment: { status: "CONFIRMED", deletedAt: null },
      events: [
        {
          id: "receipt-1",
          eventType: "RECEIVED",
          status: "RECEIVED",
          hubId: hubA,
          tripId: null,
          metadata: { actorId: "user-1" },
        },
        {
          id: "created-1",
          eventType: "CREATED",
          status: "CREATED",
          hubId: null,
          tripId: null,
          metadata: null,
        },
      ],
      tripPackages: [],
      ...overrides,
    });

    const reversalRepository = (parcel: unknown) => {
      const tx = {
        $queryRaw: vi.fn().mockResolvedValue([{ id: "package-1" }]),
        package: {
          findFirst: vi.fn().mockResolvedValue(parcel),
          update: vi.fn().mockResolvedValue(undefined),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: "package-1",
            status: "CREATED",
            currentHubId: null,
          }),
        },
        packageLocation: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        packageEvent: { create: vi.fn().mockResolvedValue(undefined) },
      };
      const prisma = {
        $transaction: vi.fn((work: (client: typeof tx) => unknown) => work(tx)),
      };
      return { repository: new WmsRepository(prisma as never), tx };
    };

    it("reverses an eligible receipt with a reason and preserves event history", async () => {
      const { repository, tx } = reversalRepository(reversiblePackage());

      await expect(repository.undoPackageReceipt(
        hubA,
        "package-1",
        { reason: "Nhập nhầm kiện" },
        "user-1",
      )).resolves.toMatchObject({ status: "CREATED", currentHubId: null });

      expect(tx.$queryRaw).toHaveBeenCalledOnce();
      expect(tx.package.update).toHaveBeenCalledWith({
        where: { id: "package-1" },
        data: { status: "CREATED", currentHubId: null },
      });
      expect(tx.packageEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          packageId: "package-1",
          hubId: hubA,
          eventType: "EXCEPTION",
          status: "CREATED",
          note: "Nhập nhầm kiện",
          metadata: expect.objectContaining({
            action: "PACKAGE_RECEIPT_REVERSED",
            actorId: "user-1",
            reversedEventId: "receipt-1",
          }),
        }),
      });
      expect(tx.packageEvent.create).toHaveBeenCalledOnce();
    });

    it("returns a first receipt at the origin Hub to the not-received state", async () => {
      const parcel = reversiblePackage({
        events: [
          {
            id: "receipt-1",
            eventType: "RECEIVED",
            status: "RECEIVED",
            hubId: hubA,
            tripId: null,
            metadata: { actorId: "user-1" },
          },
          {
            id: "created-1",
            eventType: "CREATED",
            status: "AT_HUB",
            hubId: hubA,
            tripId: null,
            metadata: null,
          },
        ],
      });
      const { repository, tx } = reversalRepository(parcel);

      await repository.undoPackageReceipt(
        hubA,
        "package-1",
        { reason: "Nhập nhầm kiện" },
        "user-1",
      );

      expect(tx.package.update).toHaveBeenCalledWith({
        where: { id: "package-1" },
        data: { status: "CREATED", currentHubId: null },
      });
    });

    it("reverses a first receipt when the receipt is the only movement event", async () => {
      const parcel = reversiblePackage({
        events: [
          {
            id: "receipt-1",
            eventType: "RECEIVED",
            status: "RECEIVED",
            hubId: hubA,
            tripId: null,
            metadata: { actorId: "user-1" },
          },
        ],
      });
      const { repository, tx } = reversalRepository(parcel);

      await expect(repository.undoPackageReceipt(
        hubA,
        "package-1",
        { reason: "Nhập nhầm kiện" },
        "user-1",
      )).resolves.toMatchObject({ status: "CREATED", currentHubId: null });

      expect(tx.package.update).toHaveBeenCalledWith({
        where: { id: "package-1" },
        data: { status: "CREATED", currentHubId: null },
      });
      expect(tx.packageEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: "CREATED",
          metadata: expect.objectContaining({
            action: "PACKAGE_RECEIPT_REVERSED",
            restoredStatus: "CREATED",
            restoredHubId: null,
            previousMovementEventType: "CREATED",
            previousMovementTripId: null,
          }),
        }),
      });
    });

    it("keeps a valid arrival at this Hub when reversing its receipt", async () => {
      const parcel = reversiblePackage({
        assignedRouteId: "route-1",
        assignedRoute: { id: "route-1", originHubId: hubB },
        events: [
          {
            id: "receipt-1",
            eventType: "RECEIVED",
            status: "RECEIVED",
            hubId: hubA,
            tripId: "trip-1",
            metadata: { actorId: "user-1" },
          },
          {
            id: "unloaded-1",
            eventType: "UNLOADED",
            status: "AT_HUB",
            hubId: hubA,
            tripId: "trip-1",
            metadata: null,
          },
        ],
        tripPackages: [{
          tripId: "trip-1",
          status: "UNLOADED",
          trip: { status: "CLOSED", routeId: "route-1", destinationHubId: hubA },
        }],
      });
      const { repository, tx } = reversalRepository(parcel);

      await repository.undoPackageReceipt(
        hubA,
        "package-1",
        { reason: "Nhập nhầm kiện" },
        "user-1",
      );

      expect(tx.package.update).toHaveBeenCalledWith({
        where: { id: "package-1" },
        data: { status: "AT_HUB", currentHubId: hubA },
      });
    });

    it("refuses to reverse a receipt while the package is planned on a trip", async () => {
      const { repository, tx } = reversalRepository(reversiblePackage({
        tripPackages: [{ tripId: "trip-1", status: "PLANNED" }],
      }));

      await expect(repository.undoPackageReceipt(
        hubA,
        "package-1",
        { reason: "Nhập nhầm kiện" },
        "user-1",
      )).rejects.toThrow("PACKAGE_ALREADY_ASSIGNED");
      expect(tx.package.update).not.toHaveBeenCalled();
      expect(tx.packageEvent.create).not.toHaveBeenCalled();
    });

    it("allows a reversed first receipt to be searched for receiving again", async () => {
      const parcel = reversiblePackage({
        status: "CREATED",
        currentHubId: null,
        events: [{
          id: "reversal-1",
          eventType: "EXCEPTION",
          status: "CREATED",
          hubId: hubA,
          tripId: null,
          metadata: {
            action: "PACKAGE_RECEIPT_REVERSED",
            restoredStatus: "CREATED",
            restoredHubId: null,
          },
        }],
      });
      const prisma = {
        package: { findMany: vi.fn().mockResolvedValue([parcel]) },
      };
      const repository = new WmsRepository(prisma as never);

      await expect(repository.listReceivablePackages(hubA, { page: 1, pageSize: 25 }))
        .resolves.toMatchObject({ items: [expect.objectContaining({ id: "package-1" })], total: 1 });
    });
  });

  it("lists first-receipt CREATED packages by default without requiring a search", async () => {
    const parcel = packageRow({ events: [] });
    const prisma = {
      package: { findMany: vi.fn().mockResolvedValue([parcel]) },
    };
    const repository = new WmsRepository(prisma as never);

    await expect(repository.listReceivablePackages(hubA, {
      page: 1,
      pageSize: 25,
    })).resolves.toMatchObject({
      items: [expect.objectContaining({ id: "package-1", trackingNumber: "PKG-1" })],
      total: 1,
    });
    expect(prisma.package.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                { status: "CREATED", currentHubId: null },
              ]),
            }),
          ]),
        }),
      }),
    );
  });

  it("rejects a package at another Hub without changing any package in the batch", async () => {
    const { repository, tx } = receivingRepository([
      packageRow(),
      packageRow({
        id: "package-2",
        trackingNumber: "PKG-2",
        status: "AT_HUB",
        currentHubId: hubB,
        events: [{ eventType: "UNLOADED", hubId: hubB, tripId: "trip-1" }],
      }),
    ]);

    await expect(repository.receivePackages(
      hubA,
      { packageIds: ["package-1", "package-2"] },
      "user-1",
    )).rejects.toThrow("PACKAGE_NOT_AT_ORIGIN_HUB");
    expect(tx.package.update).not.toHaveBeenCalled();
    expect(tx.packageEvent.create).not.toHaveBeenCalled();
  });

  it("accepts a transfer only after a matching trip unload at the current Hub", async () => {
    const parcel = packageRow({
      status: "AT_HUB",
      currentHubId: hubB,
      assignedRouteId: "route-1",
      assignedRoute: {
        originHubId: hubA,
        originHub: { id: hubA, code: "A", name: "Hub A" },
        stops: [{ hubId: hubA }, { hubId: hubB }],
      },
      events: [{ eventType: "UNLOADED", hubId: hubB, tripId: "trip-1" }],
      tripPackages: [{
        tripId: "trip-1",
        status: "UNLOADED",
        trip: { status: "CLOSED", routeId: "route-1", destinationHubId: hubB },
      }],
    });
    const { repository, tx } = receivingRepository([parcel]);

    await repository.receivePackages(hubB, { packageIds: ["package-1"] }, "user-1");

    expect(tx.packageEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        hubId: hubB,
        tripId: "trip-1",
        eventType: "RECEIVED",
      }),
    });
  });

  it("rejects an unload whose trip does not match the fixed package route", async () => {
    const parcel = packageRow({
      status: "AT_HUB",
      currentHubId: hubB,
      assignedRouteId: "route-1",
      assignedRoute: {
        originHubId: hubA,
        originHub: { id: hubA, code: "A", name: "Hub A" },
        stops: [{ hubId: hubA }, { hubId: hubB }],
      },
      events: [{ eventType: "UNLOADED", hubId: hubB, tripId: "trip-1" }],
      tripPackages: [{
        tripId: "trip-1",
        status: "UNLOADED",
        trip: { status: "CLOSED", routeId: "route-2", destinationHubId: hubB },
      }],
    });
    const { repository, tx } = receivingRepository([parcel]);

    await expect(repository.receivePackages(
      hubB,
      { packageIds: ["package-1"] },
      "user-1",
    )).rejects.toThrow("PACKAGE_HANDOVER_REQUIRED");
    expect(tx.package.update).not.toHaveBeenCalled();
  });
});
