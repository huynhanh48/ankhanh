import { Prisma, type PrismaClient } from "@prisma/client";
import { orderByFrom, type SortOrder } from "../../../shared/utils/table-query.js";
import { hasHubAccess } from "../../../shared/authorization/hub-scope.js";
import type { CreateHubInput, CreateLocationInput, HubPackagesQuery, ListHubsQuery, PaginationInput, ReceivablePackagesQuery, ReceivePackagesInput, UndoPackageReceiptInput, UpdateHubInput } from "../dtos/wms.dto.js";

const activeTripPackageStatuses = ["PLANNED", "LOADED"] as const;
const packageMovementEvents = ["CREATED", "RECEIVED", "LOADED", "UNLOADED", "DELIVERED", "EXCEPTION"] as const;
const isReceiptReversal = (
  metadata: Prisma.JsonValue | null,
): metadata is Prisma.JsonObject =>
  typeof metadata === "object" &&
  metadata !== null &&
  !Array.isArray(metadata) &&
  metadata.action === "PACKAGE_RECEIPT_REVERSED";

export class WmsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findActiveHub(id: string) { return this.prisma.hub.findFirst({ where: { id, isActive: true }, select: { id: true, code: true, name: true } }); }
  getHub(id: string) { return this.prisma.hub.findUnique({ where: { id }, include: { warehouseLocations: { orderBy: { code: "asc" } } } }); }
  createHub(input: CreateHubInput) {
    return this.prisma.hub.create({
      data: { code: input.code, name: input.name, address: input.address, province: input.province,
        latitude: input.latitude ? new Prisma.Decimal(input.latitude) : undefined,
        longitude: input.longitude ? new Prisma.Decimal(input.longitude) : undefined },
    });
  }
  updateHub(id: string, input: UpdateHubInput) {
    return this.prisma.hub.update({ where: { id }, data: input });
  }
  deactivateHub(id: string) {
    return this.prisma.hub.update({ where: { id }, data: { isActive: false } });
  }
  async getHubUsage(id: string) {
    const [currentPackages, activeRoutes, activeTrips] = await Promise.all([
      this.prisma.package.count({ where: { currentHubId: id, deletedAt: null, shipment: { deletedAt: null } } }),
      this.prisma.route.count({
        where: {
          isActive: true,
          OR: [
            { originHubId: id },
            { destinationHubId: id },
            { stops: { some: { hubId: id } } },
          ],
        },
      }),
      this.prisma.trip.count({
        where: {
          status: { in: ["PLANNED", "LOADING"] },
          OR: [{ originHubId: id }, { destinationHubId: id }],
        },
      }),
    ]);
    return { currentPackages, activeRoutes, activeTrips };
  }
  async listHubs(input: ListHubsQuery) {
    const where: Prisma.HubWhereInput = {
      isActive: true,
      ...(input.province ? { province: { contains: input.province, mode: "insensitive" } } : {}),
      ...(input.search
        ? { OR: [
            { code: { contains: input.search, mode: "insensitive" } },
            { name: { contains: input.search, mode: "insensitive" } },
            { address: { contains: input.search, mode: "insensitive" } },
            { province: { contains: input.search, mode: "insensitive" } },
          ] }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.hub.findMany({
        where,
        orderBy: orderByFrom<Prisma.HubOrderByWithRelationInput>(
          input,
          {
            code: (order: SortOrder) => ({ code: order }),
            name: (order: SortOrder) => ({ name: order }),
            province: (order: SortOrder) => ({ province: { sort: order, nulls: "last" } }),
            createdAt: (order: SortOrder) => ({ createdAt: order }),
          },
          () => ({ code: "asc" }),
        ),
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.prisma.hub.count({ where }),
    ]);
    return { items, total, page: input.page, pageSize: input.pageSize };
  }
  createLocation(hubId: string, input: CreateLocationInput) {
    return this.prisma.warehouseLocation.create({ data: { hubId, code: input.code, name: input.name } });
  }
  async listLocations(hubId: string, input: PaginationInput) {
    const where = { hubId, isActive: true };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.warehouseLocation.findMany({ where, orderBy: { code: "asc" }, skip: (input.page - 1) * input.pageSize, take: input.pageSize }),
      this.prisma.warehouseLocation.count({ where }),
    ]);
    return { items, total, page: input.page, pageSize: input.pageSize };
  }
  /** Hub scope: an explicit grant, or organization-wide scope for the hub administrator. */
  hasHubAccess(userId: string, hubId: string) { return hasHubAccess(this.prisma, userId, hubId); }
  async listCurrentPackages(hubId: string, query: HubPackagesQuery) {
    const skip = (query.page - 1) * query.pageSize;
    const where: Prisma.PackageWhereInput = {
      currentHubId: hubId,
      deletedAt: null,
      shipment: { deletedAt: null },
      ...(query.search
        ? { OR: [
            { trackingNumber: { contains: query.search, mode: "insensitive" } },
            { shipment: { trackingNumber: { contains: query.search, mode: "insensitive" } } },
          ] }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.package.findMany({
        where,
        skip,
        take: query.pageSize,
        orderBy: orderByFrom<Prisma.PackageOrderByWithRelationInput>(
          query,
          {
            trackingNumber: (order: SortOrder) => ({ trackingNumber: order }),
            status: (order: SortOrder) => ({ status: order }),
            updatedAt: (order: SortOrder) => ({ updatedAt: order }),
          },
          () => ({ updatedAt: "desc" }),
        ),
        include: {
          shipment: { select: { id: true, trackingNumber: true } },
          locations: { where: { isCurrent: true }, include: { warehouseLocation: true } },
          events: {
            where: { eventType: { in: [...packageMovementEvents] } },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { id: true, eventType: true, hubId: true, tripId: true },
          },
          tripPackages: {
            where: { status: { in: [...activeTripPackageStatuses] } },
            select: { tripId: true, status: true },
          },
        },
      }),
      this.prisma.package.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async listReceivablePackages(hubId: string, query: ReceivablePackagesQuery) {
    const search = query.search?.trim();
    const where: Prisma.PackageWhereInput = {
      deletedAt: null,
      shipment: { deletedAt: null, status: { notIn: ["DELIVERED", "CANCELLED"] } },
      currentTripId: null,
      tripPackages: { none: { status: { in: [...activeTripPackageStatuses] } } },
      AND: [
        {
          OR: [
            { status: "AT_HUB", currentHubId: hubId },
            { status: "CREATED", currentHubId: null },
          ],
        },
        ...(search
          ? [{ OR: [
              { trackingNumber: { contains: search, mode: "insensitive" as const } },
              { shipment: { trackingNumber: { contains: search, mode: "insensitive" as const } } },
            ] }]
          : []),
      ],
    };
    const packages = await this.prisma.package.findMany({
      where,
      orderBy: { trackingNumber: "asc" },
      include: {
        shipment: { select: { id: true, trackingNumber: true, status: true } },
        currentHub: { select: { id: true, code: true, name: true } },
        assignedRoute: {
          include: {
            originHub: { select: { id: true, code: true, name: true } },
            stops: { select: { hubId: true } },
          },
        },
        locations: {
          where: { isCurrent: true },
          include: { warehouseLocation: true },
        },
        events: {
          where: { eventType: { in: [...packageMovementEvents] } },
          orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { eventType: true, hubId: true, tripId: true, status: true, metadata: true },
        },
        tripPackages: {
          where: {
            OR: [
              { status: { in: [...activeTripPackageStatuses] } },
              { status: "UNLOADED" },
            ],
          },
          select: {
            tripId: true,
            status: true,
            trip: { select: { status: true, routeId: true, destinationHubId: true } },
          },
        },
      },
    });
    const eligible = packages.filter((parcel) =>
      this.isReceivableAtHub(parcel, hubId),
    );
    const skip = (query.page - 1) * query.pageSize;
    return {
      items: eligible.slice(skip, skip + query.pageSize).map((parcel) => ({
        ...parcel,
        expectedHub: parcel.currentHub ?? parcel.assignedRoute?.originHub,
      })),
      total: eligible.length,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async receivePackages(
    hubId: string,
    input: ReceivePackagesInput,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const packageIds = [...input.packageIds].sort();
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "packages"
        WHERE "id" IN (${Prisma.join(packageIds.map((id) => Prisma.sql`${id}::uuid`))})
        ORDER BY "id"
        FOR UPDATE
      `;
      const packages = await tx.package.findMany({
        where: {
          id: { in: packageIds },
          deletedAt: null,
          shipment: { deletedAt: null, status: { notIn: ["DELIVERED", "CANCELLED"] } },
        },
        include: {
          shipment: { select: { id: true, trackingNumber: true, status: true } },
          currentHub: { select: { id: true, code: true, name: true } },
          assignedRoute: {
            include: {
              originHub: { select: { id: true, code: true, name: true } },
              stops: { select: { hubId: true } },
            },
          },
          events: {
            where: { eventType: { in: [...packageMovementEvents] } },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { eventType: true, hubId: true, tripId: true, status: true, metadata: true },
          },
          tripPackages: {
            where: {
              OR: [
                { status: { in: [...activeTripPackageStatuses] } },
                { status: "UNLOADED" },
              ],
            },
            select: {
              tripId: true,
              status: true,
              trip: { select: { status: true, routeId: true, destinationHubId: true } },
            },
          },
        },
      });
      if (packages.length !== packageIds.length) {
        throw new Error("PACKAGE_NOT_FOUND");
      }

      for (const parcel of packages) {
        if (parcel.status === "RECEIVED") throw new Error("PACKAGE_ALREADY_RECEIVED");
        if (parcel.status !== "CREATED" && parcel.status !== "AT_HUB") {
          throw new Error("PACKAGE_NOT_RECEIVABLE");
        }
        if (
          parcel.currentTripId ||
          parcel.tripPackages.some((row) =>
            row.status === "PLANNED" || row.status === "LOADED",
          )
        ) {
          throw new Error("PACKAGE_ALREADY_ASSIGNED");
        }
        if (
          (parcel.status === "CREATED" && parcel.currentHubId !== null && parcel.currentHubId !== hubId) ||
          (parcel.status === "AT_HUB" && parcel.currentHubId !== hubId)
        ) {
          throw new Error("PACKAGE_NOT_AT_ORIGIN_HUB");
        }
        if (
          parcel.assignedRoute &&
          !parcel.assignedRoute.stops.some((stop) => stop.hubId === hubId)
        ) {
          throw new Error("PACKAGE_ROUTE_MISMATCH");
        }
        if (
          parcel.events[0]?.eventType === "CREATED" &&
          parcel.assignedRoute &&
          parcel.assignedRoute.originHubId !== hubId
        ) {
          throw new Error("PACKAGE_NOT_AT_ORIGIN_HUB");
        }
        if (!this.isReceivableAtHub(parcel, hubId)) {
          throw new Error("PACKAGE_HANDOVER_REQUIRED");
        }
      }

      if (input.warehouseLocationId) {
        const location = await tx.warehouseLocation.findFirst({
          where: {
            id: input.warehouseLocationId,
            hubId,
            isActive: true,
          },
          select: { id: true },
        });
        if (!location) throw new Error("WAREHOUSE_LOCATION_INVALID");
      }

      const receivedAt = new Date();
      for (const parcel of packages) {
        if (input.warehouseLocationId) {
          await tx.packageLocation.updateMany({
            where: { packageId: parcel.id, isCurrent: true },
            data: { isCurrent: false, removedAt: receivedAt },
          });
          await tx.packageLocation.create({
            data: {
              packageId: parcel.id,
              warehouseLocationId: input.warehouseLocationId,
              storedAt: receivedAt,
            },
          });
        }
        const handoverTripId = parcel.events[0]?.eventType === "UNLOADED"
          ? parcel.events[0].tripId
          : null;
        await tx.package.update({
          where: { id: parcel.id },
          data: { currentHubId: hubId, status: "RECEIVED" },
        });
        await tx.packageEvent.create({
          data: {
            packageId: parcel.id,
            hubId,
            tripId: handoverTripId,
            eventType: "RECEIVED",
            status: "RECEIVED",
            occurredAt: receivedAt,
            metadata: {
              actorId,
              warehouseLocationId: input.warehouseLocationId ?? null,
            },
          },
        });
      }

      return tx.package.findMany({
        where: { id: { in: packageIds } },
        include: {
          shipment: { select: { id: true, trackingNumber: true } },
          currentHub: true,
          locations: {
            where: { isCurrent: true },
            include: { warehouseLocation: true },
          },
        },
      });
    });
  }

  async undoPackageReceipt(
    hubId: string,
    packageId: string,
    input: UndoPackageReceiptInput,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "packages" WHERE "id" = ${packageId}::uuid FOR UPDATE
      `;
      const parcel = await tx.package.findFirst({
        where: { id: packageId, deletedAt: null },
        include: {
          shipment: { select: { status: true, deletedAt: true } },
          assignedRoute: { select: { id: true, originHubId: true } },
          events: {
            where: { eventType: { in: [...packageMovementEvents] } },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            take: 2,
            select: {
              id: true,
              eventType: true,
              status: true,
              hubId: true,
              tripId: true,
              metadata: true,
            },
          },
          tripPackages: {
            where: { OR: [{ status: { in: [...activeTripPackageStatuses] } }, { status: "UNLOADED" }] },
            select: {
              tripId: true,
              status: true,
              trip: { select: { status: true, routeId: true, destinationHubId: true } },
            },
          },
        },
      });
      if (!parcel) throw new Error("PACKAGE_NOT_FOUND");
      if (parcel.currentHubId !== hubId) throw new Error("PACKAGE_NOT_AT_HUB");
      const receipt = parcel.events[0];
      if (parcel.status !== "RECEIVED" || receipt?.eventType !== "RECEIVED" || receipt.hubId !== hubId) {
        throw new Error("PACKAGE_RECEIPT_NOT_REVERSIBLE");
      }
      if (
        parcel.currentTripId ||
        parcel.tripPackages.some((tripPackage) =>
          tripPackage.status === "PLANNED" || tripPackage.status === "LOADED",
        )
      ) {
        throw new Error("PACKAGE_ALREADY_ASSIGNED");
      }
      if (parcel.shipment.deletedAt || parcel.shipment.status === "DELIVERED" || parcel.shipment.status === "CANCELLED") {
        throw new Error("PACKAGE_RECEIPT_NOT_REVERSIBLE");
      }

      const previousEvent = parcel.events[1];
      let restoredStatus = previousEvent?.status ?? "CREATED";
      let restoredHubId = previousEvent?.hubId ?? null;
      let previousMovementEventType = previousEvent?.eventType ?? "CREATED";
      let previousMovementTripId = previousEvent?.tripId ?? null;
      if (previousEvent && isReceiptReversal(previousEvent.metadata)) {
        const reversal = previousEvent.metadata;
        if (reversal.restoredStatus !== "CREATED" && reversal.restoredStatus !== "AT_HUB") {
          throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
        }
        if (
          reversal.previousMovementEventType !== "CREATED" &&
          reversal.previousMovementEventType !== "UNLOADED"
        ) {
          throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
        }
        if (
          reversal.restoredHubId !== null &&
          typeof reversal.restoredHubId !== "string"
        ) {
          throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
        }
        if (
          reversal.previousMovementTripId !== null &&
          typeof reversal.previousMovementTripId !== "string"
        ) {
          throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
        }
        restoredStatus = reversal.restoredStatus;
        restoredHubId = reversal.restoredHubId;
        previousMovementEventType = reversal.previousMovementEventType;
        previousMovementTripId = reversal.previousMovementTripId;
      }

      if (previousMovementEventType === "CREATED") {
        if (
          (restoredHubId !== null && restoredHubId !== hubId) ||
          previousMovementTripId !== null ||
          (parcel.assignedRoute && parcel.assignedRoute.originHubId !== hubId)
        ) {
          throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
        }
        restoredStatus = "CREATED";
        restoredHubId = null;
      } else if (previousMovementEventType === "UNLOADED") {
        const handover = parcel.tripPackages.find((tripPackage) =>
          tripPackage.tripId === previousMovementTripId &&
          tripPackage.status === "UNLOADED" &&
          ["ARRIVED", "CLOSED"].includes(tripPackage.trip.status) &&
          tripPackage.trip.destinationHubId === hubId &&
          (!parcel.assignedRouteId || tripPackage.trip.routeId === parcel.assignedRouteId),
        );
        if (
          restoredStatus !== "AT_HUB" ||
          restoredHubId !== hubId ||
          !handover
        ) {
          throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
        }
      } else {
        throw new Error("PACKAGE_RECEIPT_HISTORY_INVALID");
      }

      const occurredAt = new Date();
      await tx.packageLocation.updateMany({
        where: { packageId, isCurrent: true },
        data: { isCurrent: false, removedAt: occurredAt },
      });
      await tx.package.update({
        where: { id: packageId },
        data: { status: restoredStatus, currentHubId: restoredHubId },
      });
      await tx.packageEvent.create({
        data: {
          packageId,
          hubId,
          eventType: "EXCEPTION",
          status: restoredStatus,
          occurredAt,
          note: input.reason,
          metadata: {
            action: "PACKAGE_RECEIPT_REVERSED",
            actorId,
            restoredStatus,
            restoredHubId,
            reversedEventId: receipt.id,
            previousMovementEventType,
            previousMovementTripId,
          },
        },
      });
      return tx.package.findUniqueOrThrow({
        where: { id: packageId },
        include: {
          shipment: { select: { id: true, trackingNumber: true } },
          currentHub: true,
          locations: { where: { isCurrent: true }, include: { warehouseLocation: true } },
        },
      });
    });
  }

  private isReceivableAtHub(
    parcel: {
      status: string;
      currentHubId: string | null;
      currentTripId: string | null;
      assignedRouteId: string | null;
      assignedRoute: { originHubId: string; stops: { hubId: string }[] } | null;
      events: {
        eventType: string;
        hubId: string | null;
        tripId: string | null;
        metadata: Prisma.JsonValue | null;
      }[];
      tripPackages: {
        tripId: string;
        status: string;
        trip: { status: string; routeId: string; destinationHubId: string };
      }[];
    },
    hubId: string,
  ): boolean {
    if (parcel.currentTripId) return false;
    if (
      parcel.assignedRoute &&
      !parcel.assignedRoute.stops.some((stop) => stop.hubId === hubId)
    ) {
      return false;
    }

    const lastMovement = parcel.events[0];
    if (
      lastMovement?.eventType === "EXCEPTION" &&
      isReceiptReversal(lastMovement.metadata)
    ) {
      const reversal = lastMovement.metadata;
      if (
        reversal.restoredStatus === "CREATED" &&
        parcel.status === "CREATED" &&
        parcel.currentHubId === null
      ) {
        return !parcel.assignedRoute || parcel.assignedRoute.originHubId === hubId;
      }
      if (
        reversal.restoredStatus === "AT_HUB" &&
        parcel.status === "AT_HUB" &&
        parcel.currentHubId === hubId
      ) {
        if (reversal.previousMovementEventType === "CREATED") {
          return !parcel.assignedRoute || parcel.assignedRoute.originHubId === hubId;
        }
        return parcel.tripPackages.some((row) =>
          row.tripId === reversal.previousMovementTripId &&
          row.status === "UNLOADED" &&
          ["ARRIVED", "CLOSED"].includes(row.trip.status) &&
          row.trip.destinationHubId === hubId &&
          (!parcel.assignedRouteId || row.trip.routeId === parcel.assignedRouteId),
        );
      }
      return false;
    }
    if (
      parcel.status === "CREATED" &&
      parcel.currentHubId === null &&
      (!lastMovement || lastMovement.eventType === "CREATED")
    ) {
      return !parcel.assignedRoute || parcel.assignedRoute.originHubId === hubId;
    }

    if (
      parcel.status !== "AT_HUB" ||
      parcel.currentHubId !== hubId ||
      !lastMovement ||
      lastMovement.hubId !== hubId
    ) {
      return false;
    }

    if (lastMovement.eventType === "CREATED") {
      return !parcel.assignedRoute || parcel.assignedRoute.originHubId === hubId;
    }

    if (lastMovement.eventType !== "UNLOADED" || !lastMovement.tripId) return false;
    return parcel.tripPackages.some((row) =>
      row.tripId === lastMovement.tripId &&
      row.status === "UNLOADED" &&
      ["ARRIVED", "CLOSED"].includes(row.trip.status) &&
      row.trip.destinationHubId === hubId &&
      (!parcel.assignedRouteId || row.trip.routeId === parcel.assignedRouteId),
    );
  }
}
