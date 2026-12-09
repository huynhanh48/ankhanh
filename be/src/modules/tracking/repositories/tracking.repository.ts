import type { Prisma, PrismaClient } from "@prisma/client";

const trackedPackageSelect = {
  volumeCbm: true,
  lengthCm: true,
  widthCm: true,
  heightCm: true,
  trackingNumber: true,
  status: true,
  updatedAt: true,
  currentHubId: true,
  currentHub: { select: { code: true, name: true } },
  currentTripId: true,
  tripPackages: {
    orderBy: { plannedAt: "desc" },
    select: {
      tripId: true,
      status: true,
      trip: { select: { tripNumber: true, status: true } },
    },
  },
  events: {
    orderBy: { occurredAt: "desc" },
    take: 100,
    select: {
      eventType: true,
      status: true,
      occurredAt: true,
      hub: { select: { code: true, name: true } },
      trip: { select: { tripNumber: true } },
      metadata: true,
    },
  },
} satisfies Prisma.PackageSelect;

const publicShipmentStatusUpdateSelect = {
  id: true,
  label: true,
  occurredAt: true,
} satisfies Prisma.ShipmentStatusUpdateSelect;

export class TrackingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findShipment(trackingNumber: string) {
    return this.prisma.shipment.findFirst({
      where: { trackingNumber, deletedAt: null },
      select: {
        trackingNumber: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        statusUpdates: {
          where: { deletedAt: null },
          orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
          select: publicShipmentStatusUpdateSelect,
        },
        packages: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          select: trackedPackageSelect,
        },
      },
    });
  }

  findPackage(trackingNumber: string) {
    return this.prisma.package.findFirst({
      where: { trackingNumber, deletedAt: null, shipment: { deletedAt: null } },
      select: {
        ...trackedPackageSelect,
        createdAt: true,
        shipment: {
          select: {
            trackingNumber: true,
            status: true,
            statusUpdates: {
              where: { deletedAt: null },
              orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
              select: publicShipmentStatusUpdateSelect,
            },
          },
        },
      },
    });
  }

  findShipmentByTrackingNumber(trackingNumber: string) {
    return this.prisma.shipment.findFirst({ where: { trackingNumber, deletedAt: null }, select: { id: true } });
  }
  findPackageByTrackingNumber(trackingNumber: string) {
    return this.prisma.package.findFirst({ where: { trackingNumber, deletedAt: null, shipment: { deletedAt: null } }, select: { id: true } });
  }
  findShipmentTrackingNumber(id: string) {
    return this.prisma.shipment.findUnique({ where: { id }, select: { trackingNumber: true } });
  }
  findPackageTrackingNumber(id: string) {
    return this.prisma.package.findUnique({ where: { id }, select: { trackingNumber: true } });
  }
}
