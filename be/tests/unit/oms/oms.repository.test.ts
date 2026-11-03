import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { OmsRepository } from "../../../src/modules/oms/repositories/oms.repository.js";

const shipmentId = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";
const packageId = "d4ce7961-a375-4c36-a69a-14cce05e7e5c";

describe("OmsRepository decimal persistence", () => {
  it("lists shipments with search filters and stable pagination", async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: shipmentId }]);
    const count = vi.fn().mockResolvedValue(26);
    const prisma = {
      $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
      shipment: { findMany, count },
    };
    const repository = new OmsRepository(prisma as never);

    const result = await repository.listShipments({
      page: 2,
      pageSize: 10,
      search: "SHP-",
      status: "IN_TRANSIT",
    });

    expect(result).toEqual({ items: [{ id: shipmentId }], total: 26, page: 2, pageSize: 10 });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 10,
      take: 10,
      where: expect.objectContaining({
        status: "IN_TRANSIT",
        OR: expect.arrayContaining([
          expect.objectContaining({ trackingNumber: expect.objectContaining({ contains: "SHP-" }) }),
        ]),
      }),
    }));
    expect(count).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: "IN_TRANSIT" }),
    }));
  });

  it("limits the package list to unassigned packages and hubs accessible to the user", async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: packageId }]);
    const count = vi.fn().mockResolvedValue(1);
    const prisma = {
      $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
      package: { findMany, count },
    };
    const repository = new OmsRepository(prisma as never);

    await repository.listPackages(
      { page: 1, pageSize: 25, search: "PKG-", status: "AT_HUB" },
      "user-id",
    );

    const query = findMany.mock.calls[0]?.[0];
    expect(query.where).toMatchObject({
      status: "AT_HUB",
      AND: expect.arrayContaining([
        {
          OR: [
            { currentHubId: null },
            { currentHub: { userAccess: { some: { userId: "user-id", isActive: true } } } },
          ],
        },
      ]),
    });
    expect(query.skip).toBe(0);
    expect(query.take).toBe(25);
  });

  it("passes declared shipment value to Prisma as an exact Decimal", async () => {
    const tx = {
      customer: {
        create: vi.fn()
          .mockResolvedValueOnce({ id: "sender-id" })
          .mockResolvedValueOnce({ id: "recipient-id" }),
      },
      shipment: { create: vi.fn().mockResolvedValue({ id: shipmentId }) },
    };
    const prisma = { $transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)) };
    const repository = new OmsRepository(prisma as never);

    await repository.createShipment({
      sender: { name: "Sender", phone: "0900000001" },
      recipient: { name: "Recipient", phone: "0900000002" },
      originAddress: "Ha Noi",
      destinationAddress: "Da Nang",
      declaredValue: "900719925474099.99",
    }, "SHP-1", () => "CUS-1");

    const data = tx.shipment.create.mock.calls[0]?.[0].data;
    expect(data.declaredValue).toBeInstanceOf(Prisma.Decimal);
    expect(data.declaredValue.toString()).toBe("900719925474099.99");
  });

  it("passes package measurements to Prisma as exact Decimals", async () => {
    const tx = {
      package: {
        findFirst: vi.fn().mockResolvedValue({ tripPackages: [], currentTripId: null }),
        update: vi.fn().mockResolvedValue({ id: packageId, currentHubId: null, status: "CREATED" }),
      },
      packageEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)) };
    const repository = new OmsRepository(prisma as never);

    await repository.updateMeasurements(packageId, {
      weightKg: "123456789.123",
      lengthCm: "10.500",
      widthCm: "20.250",
      heightCm: "30.125",
    }, "actor-id");

    const data = tx.package.update.mock.calls[0]?.[0].data;
    for (const field of ["weightKg", "lengthCm", "widthCm", "heightCm"] as const) {
      expect(data[field]).toBeInstanceOf(Prisma.Decimal);
    }
    expect(data.weightKg.toString()).toBe("123456789.123");
    expect(data.lengthCm.toString()).toBe("10.5");
  });
});

const deliverySetup = ({
  parcel = {
    id: packageId,
    shipmentId,
    status: "AT_HUB",
    currentHubId: "hub-1",
    currentTripId: null,
    shipment: { status: "IN_TRANSIT" },
  },
  hasHubAccess = true,
  packageCount = 1,
  deliveredPackageIds = [packageId],
}: {
  parcel?: Record<string, unknown> | null;
  hasHubAccess?: boolean;
  packageCount?: number;
  deliveredPackageIds?: string[];
} = {}) => {
  const tx = {
    $queryRaw: vi.fn(),
    user: { findFirst: vi.fn().mockResolvedValue({ id: "user-1" }) },
    userHubAccess: { count: vi.fn().mockResolvedValue(hasHubAccess ? 1 : 0) },
    userRole: { findMany: vi.fn().mockResolvedValue([]) },
    package: {
      findFirst: vi.fn().mockResolvedValue(parcel),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(packageCount),
    },
    packageEvent: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: "delivery-event-1" }),
      findMany: vi.fn().mockResolvedValue(deliveredPackageIds.map((id) => ({ packageId: id }))),
    },
    shipment: {
      findUnique: vi.fn().mockResolvedValue({ status: "IN_TRANSIT" }),
      update: vi.fn().mockResolvedValue({}),
    },
    shipmentStatusUpdate: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    $transaction: vi.fn((operation: (transaction: typeof tx) => unknown) => operation(tx)),
  };
  return { repository: new OmsRepository(prisma as never), tx };
};

describe("OmsRepository package delivery confirmation", () => {
  it("records POD, clears current location, and completes a fully delivered Shipment", async () => {
    const { repository, tx } = deliverySetup();

    await expect(repository.confirmPackageDelivery(
      packageId,
      { recipientName: "Nguyen Van A", note: "Received" },
      "user-1",
    )).resolves.toMatchObject({
      status: "DELIVERED",
      hubId: "hub-1",
      allPackagesDelivered: true,
    });

    expect(tx.packageEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        eventType: "DELIVERED",
        hubId: "hub-1",
        metadata: {
          actorId: "user-1",
          proofOfDelivery: { recipientName: "Nguyen Van A", note: "Received" },
        },
      }),
    }));
    expect(tx.package.update).toHaveBeenCalledWith({
      where: { id: packageId },
      data: { status: "DELIVERED", currentHubId: null, currentTripId: null },
    });
    expect(tx.shipment.update).toHaveBeenCalledWith({
      where: { id: shipmentId },
      data: { status: "DELIVERED" },
    });
  });

  it("rejects a package that remains assigned to a Trip", async () => {
    const { repository, tx } = deliverySetup({
      parcel: {
        id: packageId,
        shipmentId,
        status: "AT_HUB",
        currentHubId: "hub-1",
        currentTripId: "trip-1",
        shipment: { status: "IN_TRANSIT" },
      },
    });

    await expect(repository.confirmPackageDelivery(
      packageId,
      { recipientName: "Nguyen Van A" },
      "user-1",
    )).rejects.toMatchObject({ statusCode: 409, code: "PACKAGE_NOT_READY_FOR_DELIVERY" });
    expect(tx.packageEvent.create).not.toHaveBeenCalled();
  });

  it("enforces Hub access inside the transaction", async () => {
    const { repository, tx } = deliverySetup({ hasHubAccess: false });

    await expect(repository.confirmPackageDelivery(
      packageId,
      { recipientName: "Nguyen Van A" },
      "user-1",
    )).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(tx.packageEvent.create).not.toHaveBeenCalled();
  });

  it("does not mark a Shipment delivered after only one of multiple packages", async () => {
    const { repository, tx } = deliverySetup({
      packageCount: 2,
      deliveredPackageIds: [packageId],
    });

    await expect(repository.confirmPackageDelivery(
      packageId,
      { recipientName: "Nguyen Van A" },
      "user-1",
    )).resolves.toMatchObject({ allPackagesDelivered: false });
    expect(tx.shipment.update).not.toHaveBeenCalled();
  });
});
