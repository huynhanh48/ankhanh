import { Prisma, PrismaClient, type PackageStatus, type ShipmentStatus } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import { evaluateShipmentStatusChange } from "../services/shipment-status.rules.js";
import { dateRangeFilter, orderByFrom, type SortOrder } from "../../../shared/utils/table-query.js";
import { hasHubAccess } from "../../../shared/authorization/hub-scope.js";
import type { CustomerDetails, CreatePackageInput, CreateShipmentInput, CreateShipmentStatusUpdateInput, ListPackagesQuery, ListShipmentsQuery, UpdateMeasurementsInput, UpdateShipmentInput, UpdateShipmentStatusUpdateInput } from "../dtos/oms.dto.js";

type CustomerRecordInput = CustomerDetails & { provinceName?: string; wardName?: string };
type ShipmentCreateInput = Omit<CreateShipmentInput, "sender" | "recipient"> & { sender: string | CustomerRecordInput; recipient: string | CustomerRecordInput };

const packageInclude = {
  shipment: true,
  currentHub: true,
  assignedRoute: true,
  locations: { where: { isCurrent: true }, include: { warehouseLocation: true } },
} satisfies Prisma.PackageInclude;

export class OmsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createShipment(input: ShipmentCreateInput, trackingNumber: string, nextCustomerCode: () => string) {
    return this.prisma.$transaction(async (tx) => {
      const findOrCreateCustomer = async (value: string | CustomerRecordInput): Promise<string> => {
        if (typeof value === "string") {
          const customer = await tx.customer.findUnique({ where: { id: value }, select: { id: true } });
          if (!customer) throw new Error("CUSTOMER_NOT_FOUND");
          return customer.id;
        }
        const { addressLine, provinceName, wardName, ...fields } = value;
        const address = fields.address ?? [addressLine, wardName, provinceName].filter(Boolean).join(", ");
        return (await tx.customer.create({ data: {
          code: nextCustomerCode(),
          name: fields.name,
          phone: fields.phone,
          email: fields.email,
          taxCode: fields.taxCode,
          address: address || undefined,
          provinceCode: fields.provinceCode,
          provinceName,
          wardCode: fields.wardCode,
          wardName,
        } })).id;
      };
      const senderId = await findOrCreateCustomer(input.sender);
      const recipientId = await findOrCreateCustomer(input.recipient);
      return tx.shipment.create({ data: { senderId, recipientId, trackingNumber, originAddress: input.originAddress, destinationAddress: input.destinationAddress, declaredValue: new Prisma.Decimal(input.declaredValue), notes: input.notes }, include: { sender: true, recipient: true, packages: true } });
    });
  }

  /**
   * Moves a shipment to the next status under a row lock, so two screens cannot confirm and cancel
   * the same shipment at the same time, and refuses the move while a package is loaded on a trip.
   */
  async updateShipmentStatus(id: string, status: ShipmentStatus) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "shipments" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const shipment = await tx.shipment.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true } });
      if (!shipment) throw new AppError("Shipment not found", 404, "NOT_FOUND");

      const activePackages = await tx.package.count({
        where: {
          shipmentId: id,
          currentTrip: { status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] } },
        },
      });
      if (status === "DELIVERED") {
        const [packageCount, deliveredPackages] = await Promise.all([
          tx.package.count({ where: { shipmentId: id, deletedAt: null } }),
          tx.packageEvent.findMany({
            where: {
              eventType: "DELIVERED",
              package: { shipmentId: id, deletedAt: null },
            },
            select: { packageId: true },
            distinct: ["packageId"],
          }),
        ]);
        if (packageCount === 0 || deliveredPackages.length !== packageCount) {
          throw new AppError(
            "All packages must have a delivery confirmation before the shipment can be marked delivered",
            409,
            "SHIPMENT_PACKAGES_NOT_DELIVERED",
          );
        }
      }
      const decision = evaluateShipmentStatusChange({ current: shipment.status, next: status, activePackages });
      if (!decision.ok) throw new AppError(decision.refusal.message, 409, decision.refusal.code);

      const updated = await tx.shipment.update({ where: { id }, data: { status } });
      return { shipment: updated, from: shipment.status, to: status, activePackages };
    });
  }

  shipmentExists(id: string) {
    return this.prisma.shipment.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
  }

  updateShipment(id: string, input: UpdateShipmentInput) {
    const data = {
      ...input,
      ...(input.declaredValue !== undefined ? { declaredValue: new Prisma.Decimal(input.declaredValue) } : {}),
    };
    return this.prisma.shipment.updateMany({ where: { id, deletedAt: null }, data }).then(async (result) =>
      result.count ? this.findShipment(id) : null,
    );
  }

  async archiveShipments(ids: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const shipments = await tx.shipment.findMany({
        where: { id: { in: ids }, deletedAt: null },
        select: { id: true, trackingNumber: true },
      });
      if (shipments.length !== ids.length) throw new AppError("One or more shipments are not available", 404, "NOT_FOUND");
      const activePackages = await tx.package.count({
        where: {
          shipmentId: { in: ids },
          deletedAt: null,
          OR: [
            { currentTrip: { status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] } } },
            { tripPackages: { some: { status: { in: ["PLANNED", "LOADED"] }, trip: { status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] } } } } },
          ],
        },
      });
      if (activePackages) throw new AppError("Shipment has packages assigned to an active trip", 409, "SHIPMENT_HAS_ACTIVE_PACKAGES");
      await tx.shipment.updateMany({ where: { id: { in: ids }, deletedAt: null }, data: { deletedAt: new Date() } });
      return shipments;
    });
  }

  async restoreShipments(ids: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const shipments = await tx.shipment.findMany({
        where: { id: { in: ids }, deletedAt: { not: null } },
        select: { id: true, trackingNumber: true },
      });
      if (shipments.length !== ids.length) throw new AppError("One or more shipments are not archived", 404, "NOT_FOUND");
      await tx.shipment.updateMany({ where: { id: { in: ids }, deletedAt: { not: null } }, data: { deletedAt: null } });
      return shipments;
    });
  }

  async findPackagesForArchive(ids: string[]) {
    return this.prisma.package.findMany({
      where: { id: { in: ids }, deletedAt: null, shipment: { deletedAt: null } },
      select: { id: true, trackingNumber: true, currentHubId: true },
    });
  }

  async findPackagesForRestore(ids: string[]) {
    return this.prisma.package.findMany({
      where: { id: { in: ids }, deletedAt: { not: null }, shipment: { deletedAt: null } },
      select: { id: true, trackingNumber: true, currentHubId: true },
    });
  }

  findShipmentStatusUpdates(shipmentId: string) {
    return this.prisma.shipmentStatusUpdate.findMany({
      where: { shipmentId, deletedAt: null },
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
    });
  }

  findShipmentStatusUpdate(shipmentId: string, updateId: string) {
    return this.prisma.shipmentStatusUpdate.findFirst({
      where: { id: updateId, shipmentId, deletedAt: null },
    });
  }

  createShipmentStatusUpdate(shipmentId: string, input: CreateShipmentStatusUpdateInput) {
    return this.prisma.shipmentStatusUpdate.create({ data: { shipmentId, ...input } });
  }

  async updateShipmentStatusUpdate(
    shipmentId: string,
    updateId: string,
    input: UpdateShipmentStatusUpdateInput,
  ) {
    const result = await this.prisma.shipmentStatusUpdate.updateMany({
      where: { id: updateId, shipmentId, deletedAt: null },
      data: input,
    });
    if (!result.count) return null;
    return this.prisma.shipmentStatusUpdate.findUnique({ where: { id: updateId } });
  }

  async deleteShipmentStatusUpdate(shipmentId: string, updateId: string) {
    const result = await this.prisma.shipmentStatusUpdate.updateMany({
      where: { id: updateId, shipmentId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return result.count > 0;
  }

  findShipment(id: string) {
    return this.prisma.shipment.findFirst({ where: { id, deletedAt: null }, include: { sender: true, recipient: true, packages: { where: { deletedAt: null }, include: { currentHub: true, assignedRoute: true }, orderBy: { createdAt: "asc" } } } });
  }

  async listShipments(query: ListShipmentsQuery) {
    const createdAt = dateRangeFilter(query.createdFrom, query.createdTo);
    const where: Prisma.ShipmentWhereInput = {
      deletedAt: query.archived === "true" ? { not: null } : null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.trackingNumber ? { trackingNumber: { contains: query.trackingNumber, mode: "insensitive" } } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(query.search
        ? {
            OR: [
              { trackingNumber: { contains: query.search, mode: "insensitive" } },
              { sender: { name: { contains: query.search, mode: "insensitive" } } },
              { sender: { phone: { contains: query.search } } },
              { recipient: { name: { contains: query.search, mode: "insensitive" } } },
              { recipient: { phone: { contains: query.search } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.shipment.findMany({
        where,
        include: {
          sender: true,
          recipient: true,
          packages: { where: { deletedAt: null }, include: { currentHub: true }, orderBy: { createdAt: "asc" } },
        },
        orderBy: orderByFrom<Prisma.ShipmentOrderByWithRelationInput>(
          query,
          {
            trackingNumber: (order: SortOrder) => ({ trackingNumber: order }),
            status: (order: SortOrder) => ({ status: order }),
            createdAt: (order: SortOrder) => ({ createdAt: order }),
          },
          () => ({ createdAt: "desc" }),
        ),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.shipment.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  findPackage(id: string) {
    return this.prisma.package.findFirst({
      where: { id, deletedAt: null, shipment: { deletedAt: null } },
      include: packageInclude,
    });
  }

  /** Label printing data: package, its shipment, and the hubs printed on the sticker. */
  findPackagesForLabels(ids: string[]) {
    return this.prisma.package.findMany({
      where: { id: { in: ids }, deletedAt: null, shipment: { deletedAt: null } },
      include: {
        shipment: { select: { id: true, trackingNumber: true } },
        currentHub: true,
        assignedRoute: { include: { originHub: true, destinationHub: true } },
        tripPackages: {
          where: { status: { in: ["LOADED", "UNLOADED"] } },
          orderBy: { plannedAt: "desc" },
          take: 1,
          include: { trip: { include: { originHub: true, destinationHub: true } } },
        },
      },
    });
  }

  /** Shipment slip data including packages and their destination hub. */
  findShipmentForDocument(id: string) {
    return this.prisma.shipment.findFirst({
      where: { id, deletedAt: null },
      include: {
        sender: true,
        recipient: true,
        packages: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          include: { currentHub: true, assignedRoute: { include: { destinationHub: true } } },
        },
      },
    });
  }

  /** Freight totals per currency, used only when the caller may read billing data. */
  async freightSummary(shipmentId: string) {
    const charges = await this.prisma.freightCharge.findMany({
      where: { shipmentId, status: { notIn: ["VOID"] } },
      include: { payments: { select: { amount: true } } },
    });
    const totals = new Map<string, { charged: Prisma.Decimal; paid: Prisma.Decimal }>();
    for (const charge of charges) {
      const current = totals.get(charge.currency) ?? { charged: new Prisma.Decimal(0), paid: new Prisma.Decimal(0) };
      current.charged = current.charged.add(charge.amount);
      for (const payment of charge.payments) current.paid = current.paid.add(payment.amount);
      totals.set(charge.currency, current);
    }
    const preferred = totals.get("VND") ?? [...totals.values()][0];
    if (!preferred) return null;
    const currency = totals.get("VND") ? "VND" : [...totals.keys()][0] as string;
    return {
      currency,
      chargedTotal: preferred.charged.toFixed(2),
      paidTotal: preferred.paid.toFixed(2),
      outstandingTotal: preferred.charged.sub(preferred.paid).toFixed(2),
    };
  }
  async listPackages(query: ListPackagesQuery, userId: string) {
    const createdAt = dateRangeFilter(query.createdFrom, query.createdTo);
    const where: Prisma.PackageWhereInput = {
      deletedAt: query.archived === "true" ? { not: null } : null,
      shipment: { deletedAt: null },
      ...(query.status ? { status: query.status } : {}),
      ...(query.trackingNumber ? { trackingNumber: { contains: query.trackingNumber, mode: "insensitive" } } : {}),
      ...(query.shipmentId ? { shipmentId: query.shipmentId } : {}),
      ...(query.currentHubId ? { currentHubId: query.currentHubId } : {}),
      ...(createdAt ? { createdAt } : {}),
      AND: [
        {
          OR: [
            { currentHubId: null },
            { currentHub: { userAccess: { some: { userId, isActive: true } } } },
          ],
        },
        ...(query.search
          ? [
              {
                OR: [
                  { trackingNumber: { contains: query.search, mode: "insensitive" as const } },
                  { shipment: { trackingNumber: { contains: query.search, mode: "insensitive" as const } } },
                  { description: { contains: query.search, mode: "insensitive" as const } },
                ],
              },
            ]
          : []),
      ],
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.package.findMany({
        where,
        include: packageInclude,
        orderBy: orderByFrom<Prisma.PackageOrderByWithRelationInput>(
          query,
          {
            trackingNumber: (order: SortOrder) => ({ trackingNumber: order }),
            status: (order: SortOrder) => ({ status: order }),
            weightKg: (order: SortOrder) => ({ weightKg: { sort: order, nulls: "last" } }),
            createdAt: (order: SortOrder) => ({ createdAt: order }),
            updatedAt: (order: SortOrder) => ({ updatedAt: order }),
          },
          () => ({ createdAt: "desc" }),
        ),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.package.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  async archivePackages(ids: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const parcels = await tx.package.findMany({
        where: { id: { in: ids }, deletedAt: null, shipment: { deletedAt: null } },
        select: { id: true, trackingNumber: true, currentHubId: true, currentTripId: true },
      });
      if (parcels.length !== ids.length) throw new AppError("One or more packages are not available", 404, "NOT_FOUND");
      const activePackages = await tx.package.count({
        where: {
          id: { in: ids },
          deletedAt: null,
          OR: [
            { currentTrip: { status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] } } },
            { tripPackages: { some: { status: { in: ["PLANNED", "LOADED"] }, trip: { status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] } } } } },
          ],
        },
      });
      if (activePackages) throw new AppError("Packages assigned to an active trip cannot be archived", 409, "PACKAGE_ON_ACTIVE_TRIP");
      await tx.package.updateMany({ where: { id: { in: ids }, deletedAt: null }, data: { deletedAt: new Date() } });
      return parcels;
    });
  }

  async restorePackages(ids: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const parcels = await tx.package.findMany({
        where: { id: { in: ids }, deletedAt: { not: null }, shipment: { deletedAt: null } },
        select: { id: true, trackingNumber: true, currentHubId: true },
      });
      if (parcels.length !== ids.length) throw new AppError("One or more packages are not archived or their shipment is archived", 404, "NOT_FOUND");
      await tx.package.updateMany({ where: { id: { in: ids }, deletedAt: { not: null } }, data: { deletedAt: null } });
      return parcels;
    });
  }
  findPackageEvents(id: string) { return this.prisma.packageEvent.findMany({ where: { packageId: id }, orderBy: { occurredAt: "desc" } }); }

  async createPackage(input: CreatePackageInput, shipmentId: string, trackingNumber: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.findFirst({ where: { id: shipmentId, deletedAt: null }, select: { id: true } });
      if (!shipment) throw new Error("SHIPMENT_NOT_FOUND");
      if (input.currentHubId) {
        const hub = await tx.hub.findFirst({ where: { id: input.currentHubId, isActive: true }, select: { id: true } });
        if (!hub) throw new Error("HUB_NOT_FOUND");
      }
      if (input.warehouseLocationId) {
        const location = await tx.warehouseLocation.findFirst({ where: { id: input.warehouseLocationId, hubId: input.currentHubId, isActive: true }, select: { id: true } });
        if (!location) throw new Error("WAREHOUSE_LOCATION_INVALID");
      }
      const packageStatus: PackageStatus = input.currentHubId ? "AT_HUB" : "CREATED";
      const parcel = await tx.package.create({ data: {
        shipmentId, trackingNumber, currentHubId: input.currentHubId, status: packageStatus,
        weightKg: input.weightKg ? new Prisma.Decimal(input.weightKg) : undefined,
        lengthCm: input.lengthCm ? new Prisma.Decimal(input.lengthCm) : undefined,
        widthCm: input.widthCm ? new Prisma.Decimal(input.widthCm) : undefined,
        heightCm: input.heightCm ? new Prisma.Decimal(input.heightCm) : undefined,
        volumeCbm: input.volumeCbm === null ? null : input.volumeCbm ? new Prisma.Decimal(input.volumeCbm) : undefined,
        description: input.description,
      } });
      if (input.warehouseLocationId) await tx.packageLocation.create({ data: { packageId: parcel.id, warehouseLocationId: input.warehouseLocationId } });
      await tx.packageEvent.create({ data: { packageId: parcel.id, hubId: input.currentHubId, eventType: "CREATED", status: packageStatus, metadata: { actorId, qrTrackingNumber: trackingNumber } } });
      return tx.package.findUniqueOrThrow({ where: { id: parcel.id }, include: packageInclude });
    });
  }

  async updateMeasurements(id: string, input: UpdateMeasurementsInput, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const parcel = await tx.package.findFirst({ where: { id, deletedAt: null }, include: { tripPackages: { where: { status: "LOADED" }, select: { tripId: true } } } });
      if (!parcel) throw new Error("PACKAGE_NOT_FOUND");
      if (parcel.tripPackages.length || parcel.currentTripId) throw new Error("PACKAGE_ON_LOADED_TRIP");
      const measurements = {
        description: input.description,
        weightKg: input.weightKg ? new Prisma.Decimal(input.weightKg) : undefined,
        lengthCm: input.lengthCm ? new Prisma.Decimal(input.lengthCm) : undefined,
        widthCm: input.widthCm ? new Prisma.Decimal(input.widthCm) : undefined,
        heightCm: input.heightCm ? new Prisma.Decimal(input.heightCm) : undefined,
        volumeCbm: input.volumeCbm === null ? null : input.volumeCbm ? new Prisma.Decimal(input.volumeCbm) : undefined,
      };
      const updated = await tx.package.update({ where: { id }, data: measurements, include: packageInclude });
      if (input.weightKg || input.lengthCm || input.widthCm || input.heightCm || input.volumeCbm !== undefined) {
        await tx.packageEvent.create({ data: { packageId: id, hubId: updated.currentHubId, eventType: "MEASURED", status: updated.status, metadata: { actorId, ...Object.fromEntries(Object.entries(input).filter(([key]) => key !== "description")) } } });
      }
      return updated;
    });
  }

  async confirmPackageDelivery(id: string, input: { recipientName: string; note?: string }, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "packages" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const parcel = await tx.package.findFirst({
        where: { id, deletedAt: null, shipment: { deletedAt: null } },
        select: {
          id: true,
          shipmentId: true,
          status: true,
          currentHubId: true,
          currentTripId: true,
          shipment: { select: { status: true } },
        },
      });
      if (!parcel) throw new AppError("Package not found", 404, "NOT_FOUND");
      if (
        !parcel.currentHubId ||
        parcel.currentTripId ||
        !["AT_HUB", "RECEIVED"].includes(parcel.status)
      ) {
        throw new AppError(
          "Package must be physically received at a hub before delivery confirmation",
          409,
          "PACKAGE_NOT_READY_FOR_DELIVERY",
        );
      }
      if (parcel.shipment.status === "CANCELLED") {
        throw new AppError("A cancelled shipment cannot be delivered", 409, "SHIPMENT_CANCELLED");
      }
      if (!await hasHubAccess(tx, actorId, parcel.currentHubId)) {
        throw new AppError("Active hub access is required", 403, "HUB_ACCESS_DENIED");
      }

      await tx.$queryRaw`SELECT "id" FROM "shipments" WHERE "id" = ${parcel.shipmentId}::uuid FOR UPDATE`;
      const alreadyDelivered = await tx.packageEvent.findFirst({
        where: { packageId: parcel.id, eventType: "DELIVERED" },
        select: { id: true },
      });
      if (alreadyDelivered) {
        throw new AppError("Package delivery has already been confirmed", 409, "PACKAGE_ALREADY_DELIVERED");
      }

      const occurredAt = new Date();
      const event = await tx.packageEvent.create({
        data: {
          packageId: parcel.id,
          hubId: parcel.currentHubId,
          eventType: "DELIVERED",
          status: "DELIVERED",
          occurredAt,
          metadata: {
            actorId,
            proofOfDelivery: {
              recipientName: input.recipientName,
              note: input.note ?? null,
            },
          },
        },
        select: { id: true },
      });
      await tx.package.update({
        where: { id: parcel.id },
        data: { status: "DELIVERED", currentHubId: null, currentTripId: null },
      });

      const [shipment, packageCount, deliveryEvents] = await Promise.all([
        tx.shipment.findUnique({ where: { id: parcel.shipmentId }, select: { status: true } }),
        tx.package.count({ where: { shipmentId: parcel.shipmentId, deletedAt: null } }),
        tx.packageEvent.findMany({
          where: {
            eventType: "DELIVERED",
            package: { shipmentId: parcel.shipmentId, deletedAt: null },
          },
          select: { packageId: true },
          distinct: ["packageId"],
        }),
      ]);
      const allPackagesDelivered = packageCount > 0 && deliveryEvents.length === packageCount;
      if (allPackagesDelivered && shipment?.status === "IN_TRANSIT") {
        await tx.shipment.update({
          where: { id: parcel.shipmentId },
          data: { status: "DELIVERED" },
        });
        await tx.shipmentStatusUpdate.create({
          data: {
            shipmentId: parcel.shipmentId,
            label: "Đã giao toàn bộ kiện",
            occurredAt,
          },
        });
      }

      return {
        id: event.id,
        packageId: parcel.id,
        status: "DELIVERED" as const,
        deliveredAt: occurredAt,
        hubId: parcel.currentHubId,
        allPackagesDelivered,
      };
    });
  }

  /** Hub scope: an explicit grant, or organization-wide scope for the hub administrator. */
  hasHubAccess(userId: string, hubId: string): Promise<boolean> {
    return hasHubAccess(this.prisma, userId, hubId);
  }
}
