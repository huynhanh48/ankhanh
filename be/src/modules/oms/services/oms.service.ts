import { packageVolumeCbm } from "../../../shared/utils/package-volume.js";
import { createHash, randomUUID } from "node:crypto";
import type { ShipmentStatus } from "@prisma/client";
import type { AuditService } from "../../audit/services/audit.service.js";
import type { TrackingQrService } from "../../tracking/qr.service.js";
import type { IdempotencyService } from "../../../shared/idempotency/idempotency.service.js";
import type { CreatePackageDeliveryInput, CreatePackageInput, CreateShipmentInput, CreateShipmentStatusUpdateInput, CustomerDetails, ListPackagesQuery, ListShipmentsQuery, PackageLabelsInput, UpdateMeasurementsInput, UpdateShipmentInput, UpdateShipmentStatusInput, UpdateShipmentStatusUpdateInput } from "../dtos/oms.dto.js";
import { allowedNextStatuses } from "./shipment-status.rules.js";
import type { OmsDocumentsService, PackageLabelInput, PackageLabelOptions } from "./oms-documents.service.js";
import { omsConflict, omsForbidden, omsNotFound, omsUnavailable, omsValidation } from "../oms.errors.js";
import { OmsRepository } from "../repositories/oms.repository.js";
import { publicQrPath, publicTrackingUrl } from "../../../shared/utils/tracking-url.js";

const code = (prefix: string) => `${prefix}-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };
type ResolvedCustomer = CustomerDetails & { provinceName?: string; wardName?: string };
export interface CustomerAddressResolver {
  resolve(provinceCode: string, wardCode: string): Promise<{ province: { name: string }; ward: { name: string } }>;
}

export class OmsService {
  constructor(
    private readonly repository: OmsRepository,
    private readonly audit: AuditService,
    private readonly addresses?: CustomerAddressResolver,
    private readonly documents?: OmsDocumentsService,
    private readonly qr?: TrackingQrService,
    private readonly idempotency?: IdempotencyService,
  ) {}

  async createShipment(input: CreateShipmentInput, context: Context) {
    const sender = await this.resolveCustomer(input.sender);
    const recipient = await this.resolveCustomer(input.recipient);
    let shipment;
    try {
      shipment = await this.repository.createShipment({ ...input, sender, recipient }, code("SHP"), () => code("CUS"));
    } catch (error) {
      if (error instanceof Error && error.message === "CUSTOMER_NOT_FOUND") throw omsNotFound("Customer not found");
      throw error;
    }
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "SHIPMENT_CREATED", entityType: "shipment", entityId: shipment.id });
    return this.presentShipment(shipment);
  }

  async getShipment(id: string) { const shipment = await this.repository.findShipment(id); if (!shipment) throw omsNotFound("Shipment not found"); return this.presentShipment(shipment); }

  async updateShipment(id: string, input: UpdateShipmentInput, context: Context) {
    const before = await this.repository.findShipment(id);
    if (!before) throw omsNotFound("Shipment not found");
    const updated = await this.repository.updateShipment(id, input);
    if (!updated) throw omsNotFound("Shipment not found");
    await this.audit.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "SHIPMENT_UPDATED",
      entityType: "shipment",
      entityId: id,
      before: { originAddress: before.originAddress, destinationAddress: before.destinationAddress, declaredValue: before.declaredValue.toString(), notes: before.notes },
      after: { originAddress: updated.originAddress, destinationAddress: updated.destinationAddress, declaredValue: updated.declaredValue.toString(), notes: updated.notes },
    });
    return this.presentShipment(updated);
  }

  async archiveShipments(ids: string[], context: Context) {
    const archived = await this.repository.archiveShipments(ids);
    for (const shipment of archived) {
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "SHIPMENT_ARCHIVED",
        entityType: "shipment",
        entityId: shipment.id,
        before: { trackingNumber: shipment.trackingNumber },
      });
    }
    return archived;
  }

  async restoreShipments(ids: string[], context: Context) {
    const restored = await this.repository.restoreShipments(ids);
    for (const shipment of restored) {
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "SHIPMENT_RESTORED",
        entityType: "shipment",
        entityId: shipment.id,
        after: { trackingNumber: shipment.trackingNumber },
      });
    }
    return restored;
  }

  /**
   * Moves a shipment along the delivery flow (Nháp → Đã xác nhận → Đã lấy hàng → Đang vận chuyển →
   * Đã giao, hoặc hủy trước khi giao). The status list of the screen comes from the same rules.
   */
  async updateShipmentStatus(id: string, input: UpdateShipmentStatusInput, context: Context) {
    const result = await this.repository.updateShipmentStatus(id, input.status);
    await this.audit.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "SHIPMENT_STATUS_CHANGED",
      entityType: "shipment",
      entityId: id,
      metadata: { from: result.from, to: result.to, note: input.note ?? null },
    });
    const shipment = await this.repository.findShipment(id);
    if (!shipment) throw omsNotFound("Shipment not found");
    return this.presentShipment(shipment);
  }

  async listShipmentStatusUpdates(shipmentId: string) {
    if (!await this.repository.shipmentExists(shipmentId)) throw omsNotFound("Shipment not found");
    return this.repository.findShipmentStatusUpdates(shipmentId);
  }

  async createShipmentStatusUpdate(
    shipmentId: string,
    input: CreateShipmentStatusUpdateInput,
    context: Context,
  ) {
    if (!await this.repository.shipmentExists(shipmentId)) throw omsNotFound("Shipment not found");
    const update = await this.repository.createShipmentStatusUpdate(shipmentId, input);
    await this.audit.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "SHIPMENT_STATUS_UPDATE_CREATED",
      entityType: "shipment_status_update",
      entityId: update.id,
      after: { shipmentId, label: update.label, description: update.description, occurredAt: update.occurredAt.toISOString() },
    });
    return update;
  }

  async updateShipmentStatusUpdate(
    shipmentId: string,
    updateId: string,
    input: UpdateShipmentStatusUpdateInput,
    context: Context,
  ) {
    const existing = await this.repository.findShipmentStatusUpdate(shipmentId, updateId);
    if (!existing) throw omsNotFound("Shipment status update not found");
    const update = await this.repository.updateShipmentStatusUpdate(shipmentId, updateId, input);
    if (!update) throw omsNotFound("Shipment status update not found");
    await this.audit.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "SHIPMENT_STATUS_UPDATE_UPDATED",
      entityType: "shipment_status_update",
      entityId: update.id,
      before: { label: existing.label, description: existing.description, occurredAt: existing.occurredAt.toISOString() },
      after: { label: update.label, description: update.description, occurredAt: update.occurredAt.toISOString() },
    });
    return update;
  }

  async deleteShipmentStatusUpdate(
    shipmentId: string,
    updateId: string,
    context: Context,
  ) {
    const existing = await this.repository.findShipmentStatusUpdate(shipmentId, updateId);
    if (!existing) throw omsNotFound("Shipment status update not found");
    const deleted = await this.repository.deleteShipmentStatusUpdate(shipmentId, updateId);
    if (!deleted) throw omsNotFound("Shipment status update not found");
    await this.audit.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "SHIPMENT_STATUS_UPDATE_DELETED",
      entityType: "shipment_status_update",
      entityId: updateId,
      before: { shipmentId, label: existing.label, description: existing.description, occurredAt: existing.occurredAt.toISOString() },
    });
  }

  async listShipments(query: ListShipmentsQuery) {
    const page = await this.repository.listShipments(query);
    // The screen shows only the transitions the Backend would accept.
    return { ...page, items: page.items.map((item: { status: ShipmentStatus }) => ({ ...item, allowedNextStatuses: allowedNextStatuses(item.status) })) };
  }
  async listPackages(query: ListPackagesQuery, userId: string) { const result = await this.repository.listPackages(query, userId); return { ...result, items: result.items.map((parcel) => this.presentPackage(parcel)) }; }
  async getPackage(id: string, actorId: string) { const parcel = await this.loadPackage(id); await this.ensurePackageHubAccess(parcel.currentHubId, actorId); return this.presentPackage(parcel); }
  async getPackageEvents(id: string, actorId: string) { const parcel = await this.loadPackage(id); await this.ensurePackageHubAccess(parcel.currentHubId, actorId); return this.repository.findPackageEvents(id); }

  async createPackage(shipmentId: string, input: CreatePackageInput, context: Context) {
    if (input.currentHubId && !await this.repository.hasHubAccess(context.actorId, input.currentHubId)) throw omsForbidden();
    try {
      const parcel = await this.repository.createPackage(input, shipmentId, code("PKG"), context.actorId);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "PACKAGE_CREATED", entityType: "package", entityId: parcel.id, metadata: { shipmentId } });
      return this.presentPackage(parcel);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      if (error.message === "SHIPMENT_NOT_FOUND") throw omsNotFound("Shipment not found");
      if (error.message === "ROUTE_NOT_FOUND") throw omsNotFound("Active route not found");
      if (error.message === "HUB_NOT_FOUND") throw omsNotFound("Active hub not found");
      if (error.message === "WAREHOUSE_LOCATION_INVALID") throw omsConflict("Warehouse location does not belong to the selected active hub", "WAREHOUSE_LOCATION_INVALID");
      throw error;
    }
  }

  async updateMeasurements(id: string, input: UpdateMeasurementsInput, context: Context) {
    const existing = await this.loadPackage(id);
    await this.ensurePackageHubAccess(existing.currentHubId, context.actorId);
    try {
      const parcel = await this.repository.updateMeasurements(id, input, context.actorId);
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "PACKAGE_UPDATED",
        entityType: "package",
        entityId: id,
        before: { description: existing.description, weightKg: existing.weightKg?.toString() ?? null, lengthCm: existing.lengthCm?.toString() ?? null, widthCm: existing.widthCm?.toString() ?? null, volumeCbm: existing.volumeCbm?.toString() ?? null, heightCm: existing.heightCm?.toString() ?? null },
        after: { description: parcel.description, weightKg: parcel.weightKg?.toString() ?? null, lengthCm: parcel.lengthCm?.toString() ?? null, widthCm: parcel.widthCm?.toString() ?? null, volumeCbm: parcel.volumeCbm?.toString() ?? null, heightCm: parcel.heightCm?.toString() ?? null },
      });
      return this.presentPackage(parcel);
    } catch (error) {
      if (error instanceof Error && error.message === "PACKAGE_NOT_FOUND") throw omsNotFound("Package not found");
      if (error instanceof Error && error.message === "PACKAGE_ON_LOADED_TRIP") throw omsConflict("Measurements cannot change while package is loaded", "PACKAGE_ON_LOADED_TRIP");
      throw error;
    }
  }

  async confirmPackageDelivery(
    id: string,
    input: CreatePackageDeliveryInput,
    idempotencyKey: string,
    context: Context,
  ) {
    if (!this.idempotency) {
      throw omsUnavailable("Delivery confirmation is not configured", "DELIVERY_CONFIRMATION_UNAVAILABLE");
    }
    const requestHash = createHash("sha256")
      .update(JSON.stringify({ actorId: context.actorId, packageId: id, input }))
      .digest("hex");
    const executed = await this.idempotency.execute(
      "package.delivery-confirmation",
      idempotencyKey,
      requestHash,
      async () => {
        const result = await this.repository.confirmPackageDelivery(id, input, context.actorId);
        await this.audit.record({
          actorId: context.actorId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          action: "PACKAGE_DELIVERY_CONFIRMED",
          entityType: "package",
          entityId: id,
          metadata: {
            deliveredAt: result.deliveredAt.toISOString(),
            hubId: result.hubId,
            allPackagesDelivered: result.allPackagesDelivered,
          },
        });
        return result;
      },
    );
    return executed.result;
  }

  async archivePackages(ids: string[], context: Context) {
    const candidates = await this.repository.findPackagesForArchive(ids);
    if (candidates.length !== ids.length) throw omsNotFound("One or more packages are not available");
    await this.ensureHubsAccessible(candidates.map((parcel) => parcel.currentHubId), context.actorId);
    const archived = await this.repository.archivePackages(ids);
    for (const parcel of archived) {
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "PACKAGE_ARCHIVED",
        entityType: "package",
        entityId: parcel.id,
        before: { trackingNumber: parcel.trackingNumber },
      });
    }
    return archived;
  }

  async restorePackages(ids: string[], context: Context) {
    const candidates = await this.repository.findPackagesForRestore(ids);
    if (candidates.length !== ids.length) throw omsNotFound("One or more packages are not available to restore");
    await this.ensureHubsAccessible(candidates.map((parcel) => parcel.currentHubId), context.actorId);
    const restored = await this.repository.restorePackages(ids);
    for (const parcel of restored) {
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "PACKAGE_RESTORED",
        entityType: "package",
        entityId: parcel.id,
        after: { trackingNumber: parcel.trackingNumber },
      });
    }
    return restored;
  }

  /** Sticker PDF: one page per package, QR encodes the public tracking URL only. */
  async packageLabels(input: PackageLabelsInput, options: PackageLabelOptions, actorId: string) {
    const documents = this.requireDocuments();
    const rows = await this.repository.findPackagesForLabels(input.packageIds);
    if (rows.length !== input.packageIds.length) throw omsNotFound("One or more packages were not found");
    await this.ensureHubsAccessible(rows.map((parcel) => parcel.currentHubId), actorId);
    const labels: PackageLabelInput[] = rows.map((parcel) => {
      const trip = parcel.tripPackages[0]?.trip;
      const route = parcel.assignedRoute;
      return {
        trackingNumber: parcel.trackingNumber,
        shipmentTrackingNumber: parcel.shipment.trackingNumber,
        description: parcel.description,
        weightKg: parcel.weightKg?.toString() ?? null,
        originHub: trip?.originHub ?? route?.originHub ?? parcel.currentHub ?? null,
        destinationHub: trip?.destinationHub ?? route?.destinationHub ?? null,
        routeCode: route?.code ?? null,
        damaged: parcel.status === "DAMAGED",
      };
    });
    const qrByPackage = new Map<string, Buffer>();
    for (const label of labels) qrByPackage.set(label.trackingNumber, await this.requireQr().render(label.trackingNumber));
    const buffer = await documents.packageLabels(labels, qrByPackage, options);
    return { buffer, filename: `tem-kien-${labels.length}.pdf` };
  }

  async packageLabel(id: string, options: PackageLabelOptions, actorId: string) {
    const parcel = await this.loadPackage(id);
    await this.ensurePackageHubAccess(parcel.currentHubId, actorId);
    return this.packageLabels({ packageIds: [parcel.id], ...options }, options, actorId);
  }

  /** A4 shipment slip. Freight totals are included only when the caller may read billing data. */
  async shipmentDocument(id: string, includeFreight: boolean, actorId: string) {
    const documents = this.requireDocuments();
    const shipment = await this.repository.findShipmentForDocument(id);
    if (!shipment) throw omsNotFound("Shipment not found");
    await this.ensureHubsAccessible(shipment.packages.map((parcel) => parcel.currentHubId), actorId);
    const freight = includeFreight ? await this.repository.freightSummary(id) : null;
    const buffer = await documents.shipmentDocument({
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      createdAt: shipment.createdAt,
      declaredValue: shipment.declaredValue.toFixed(2),
      notes: shipment.notes,
      originAddress: shipment.originAddress,
      destinationAddress: shipment.destinationAddress,
      sender: { name: shipment.sender.name, phone: shipment.sender.phone, address: shipment.sender.address },
      recipient: { name: shipment.recipient.name, phone: shipment.recipient.phone, address: shipment.recipient.address },
      packages: shipment.packages.map((parcel) => ({
        trackingNumber: parcel.trackingNumber,
        status: parcel.status,
        weightKg: parcel.weightKg?.toString() ?? null,
        description: parcel.description,
        destinationHub: parcel.assignedRoute?.destinationHub ?? parcel.currentHub ?? null,
      })),
      freight,
    }, await this.requireQr().render(shipment.trackingNumber));
    return { buffer, filename: `phieu-van-chuyen-${shipment.trackingNumber}.pdf` };
  }

  private requireDocuments(): OmsDocumentsService {
    if (!this.documents) throw omsUnavailable("PDF documents are not configured", "DOCUMENTS_UNAVAILABLE");
    return this.documents;
  }

  private requireQr(): TrackingQrService {
    if (!this.qr) throw omsUnavailable("QR rendering is not configured", "DOCUMENTS_UNAVAILABLE");
    return this.qr;
  }

  private withTracking<T extends { trackingNumber: string }>(entity: T) {
    return { ...entity, qrCodeUrl: publicQrPath(entity.trackingNumber), trackingUrl: publicTrackingUrl(entity.trackingNumber) };
  }
  private presentPackage<T extends { trackingNumber: string } & Parameters<typeof packageVolumeCbm>[0]>(parcel: T) { return { ...this.withTracking(parcel), effectiveVolumeCbm: packageVolumeCbm(parcel)?.toString() ?? null }; }
  private presentShipment<T extends { trackingNumber: string; status: ShipmentStatus; packages?: Array<{ trackingNumber: string }> }>(shipment: T) {
    return {
      ...this.withTracking(shipment),
      // The screen offers exactly the transitions the Backend would accept.
      allowedNextStatuses: allowedNextStatuses(shipment.status),
      packages: shipment.packages?.map((parcel) => this.presentPackage(parcel)),
    };
  }

  private async resolveCustomer(value: string | CustomerDetails): Promise<string | ResolvedCustomer> {
    if (typeof value === "string" || !value.provinceCode) return value;
    if (!this.addresses) throw omsUnavailable("Vietnam address data is not available", "ADDRESS_DATA_UNAVAILABLE");
    if (!value.wardCode || !value.addressLine) throw omsValidation("addressLine, provinceCode, and wardCode are required together");
    const resolved = await this.addresses.resolve(value.provinceCode, value.wardCode);
    return {
      ...value,
      address: [value.addressLine, resolved.ward.name, resolved.province.name].filter(Boolean).join(", "),
      provinceName: resolved.province.name,
      wardName: resolved.ward.name,
    };
  }

  private async loadPackage(id: string) {
    const parcel = await this.repository.findPackage(id);
    if (!parcel) throw omsNotFound("Package not found");
    return parcel;
  }

  private async ensurePackageHubAccess(hubId: string | null, actorId: string): Promise<void> {
    if (hubId && !await this.repository.hasHubAccess(actorId, hubId)) throw omsForbidden();
  }

  /**
   * Hub scope for a batch of packages: every package that sits in a hub must be in a hub the actor
   * can reach. Packages in transit (no hub) are not hub-scoped, matching the list endpoints. The
   * failure is intentionally generic so it never reveals which package belongs to another hub.
   */
  private async ensureHubsAccessible(hubIds: Array<string | null>, actorId: string): Promise<void> {
    const unique = [...new Set(hubIds.filter((hubId): hubId is string => Boolean(hubId)))];
    for (const hubId of unique) {
      if (!await this.repository.hasHubAccess(actorId, hubId)) throw omsForbidden();
    }
  }

}
