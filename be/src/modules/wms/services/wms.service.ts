import type { AuditService } from "../../audit/services/audit.service.js";
import type { CreateHubInput, CreateLocationInput, HubPackagesQuery, ListHubsQuery, PaginationInput, ReceivablePackagesQuery, ReceivePackagesInput, UndoPackageReceiptInput, UpdateHubInput } from "../dtos/wms.dto.js";
import { wmsBadRequest, wmsConflict, wmsForbidden, wmsNotFound } from "../wms.errors.js";
import { WmsRepository } from "../repositories/wms.repository.js";
import { publicQrPath, publicTrackingUrl } from "../../../shared/utils/tracking-url.js";

type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };
const unique = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

export class WmsService {
  constructor(private readonly repository: WmsRepository, private readonly audit?: AuditService) {}

  async createHub(input: CreateHubInput, context: Context) {
    try {
      const hub = await this.repository.createHub(input);
      await this.audit?.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "HUB_CREATED", entityType: "hub", entityId: hub.id });
      return hub;
    } catch (error) {
      if (unique(error)) throw wmsConflict("Hub code already exists", "HUB_EXISTS");
      throw error;
    }
  }
  async updateHub(id: string, input: UpdateHubInput, context: Context) {
    if (!await this.repository.findActiveHub(id)) throw wmsNotFound("Active hub not found");
    try {
      const hub = await this.repository.updateHub(id, input);
      await this.audit?.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "HUB_UPDATED", entityType: "hub", entityId: hub.id });
      return hub;
    } catch (error) {
      if (unique(error)) throw wmsConflict("Hub code already exists", "HUB_EXISTS");
      throw error;
    }
  }
  async deactivateHub(id: string, context: Context) {
    if (!await this.repository.findActiveHub(id)) throw wmsNotFound("Active hub not found");
    const usage = await this.repository.getHubUsage(id);
    if (usage.currentPackages || usage.activeRoutes || usage.activeTrips) {
      throw wmsConflict("Hub is still used by packages, active routes, or active trips", "HUB_IN_USE");
    }
    const hub = await this.repository.deactivateHub(id);
    await this.audit?.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "HUB_DEACTIVATED", entityType: "hub", entityId: hub.id });
    return hub;
  }
  async getHub(id: string) { const hub = await this.repository.getHub(id); if (!hub || !hub.isActive) throw wmsNotFound("Hub not found"); return hub; }
  listHubs(input: ListHubsQuery) { return this.repository.listHubs(input); }

  async createLocation(hubId: string, input: CreateLocationInput, context: Context) {
    if (!await this.repository.findActiveHub(hubId)) throw wmsNotFound("Active hub not found");
    try {
      const location = await this.repository.createLocation(hubId, input);
      await this.audit?.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "WAREHOUSE_LOCATION_CREATED", entityType: "warehouseLocation", entityId: location.id, metadata: { hubId } });
      return location;
    } catch (error) {
      if (unique(error)) throw wmsConflict("Warehouse location code already exists in this hub", "LOCATION_EXISTS");
      throw error;
    }
  }
  async listLocations(hubId: string, input: PaginationInput) {
    if (!await this.repository.findActiveHub(hubId)) throw wmsNotFound("Active hub not found");
    return this.repository.listLocations(hubId, input);
  }

  async listHubPackages(hubId: string, userId: string, query: HubPackagesQuery) {
    const hub = await this.repository.findActiveHub(hubId);
    if (!hub) throw wmsNotFound("Active hub not found");
    if (!await this.repository.hasHubAccess(userId, hubId)) throw wmsForbidden();
    const result = await this.repository.listCurrentPackages(hubId, query);
    return {
      hub,
      ...result,
      items: result.items.map((parcel) => ({
        ...parcel,
        qrCodeUrl: publicQrPath(parcel.trackingNumber),
        trackingUrl: publicTrackingUrl(parcel.trackingNumber),
      })),
    };
  }

  async listReceivablePackages(
    hubId: string,
    userId: string,
    query: ReceivablePackagesQuery,
  ) {
    const hub = await this.repository.findActiveHub(hubId);
    if (!hub) throw wmsNotFound("Active hub not found");
    if (!await this.repository.hasHubAccess(userId, hubId)) throw wmsForbidden();
    return {
      hub,
      ...await this.repository.listReceivablePackages(hubId, query),
    };
  }

  async receivePackages(
    hubId: string,
    input: ReceivePackagesInput,
    context: Context,
  ) {
    const hub = await this.repository.findActiveHub(hubId);
    if (!hub) throw wmsNotFound("Active hub not found");
    if (!await this.repository.hasHubAccess(context.actorId, hubId)) throw wmsForbidden();

    let packages;
    try {
      packages = await this.repository.receivePackages(hubId, input, context.actorId);
    } catch (error) {
      if (error instanceof Error) {
        const failures: Record<string, { message: string; code: string; status: 400 | 404 | 409 }> = {
          PACKAGE_NOT_FOUND: { message: "One or more packages were not found", code: "PACKAGE_NOT_FOUND", status: 404 },
          PACKAGE_ALREADY_RECEIVED: { message: "One or more packages have already been received", code: "PACKAGE_ALREADY_RECEIVED", status: 409 },
          PACKAGE_ALREADY_ASSIGNED: { message: "A package is already assigned to an active trip", code: "PACKAGE_ALREADY_ASSIGNED", status: 409 },
          PACKAGE_NOT_RECEIVABLE: { message: "Package status does not allow warehouse receipt", code: "PACKAGE_NOT_RECEIVABLE", status: 409 },
          PACKAGE_NOT_AT_ORIGIN_HUB: { message: "A package is currently at another hub", code: "PACKAGE_NOT_AT_ORIGIN_HUB", status: 409 },
          PACKAGE_ROUTE_MISMATCH: { message: "Package route does not include this hub", code: "PACKAGE_ROUTE_MISMATCH", status: 409 },
          PACKAGE_HANDOVER_REQUIRED: { message: "A valid arrival handover is required before receiving this package", code: "PACKAGE_HANDOVER_REQUIRED", status: 409 },
          WAREHOUSE_LOCATION_INVALID: { message: "Warehouse location does not belong to this active hub", code: "WAREHOUSE_LOCATION_INVALID", status: 400 },
        };
        const failure = failures[error.message];
        if (failure?.status === 404) throw wmsNotFound(failure.message, failure.code);
        if (failure?.status === 400) throw wmsBadRequest(failure.message, failure.code);
        if (failure) throw wmsConflict(failure.message, failure.code);
      }
      throw error;
    }

    for (const parcel of packages) {
      await this.audit?.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "PACKAGE_RECEIVED",
        entityType: "package",
        entityId: parcel.id,
        metadata: { hubId, warehouseLocationId: input.warehouseLocationId ?? null },
      });
    }
    return packages;
  }

  async undoPackageReceipt(
    hubId: string,
    packageId: string,
    input: UndoPackageReceiptInput,
    context: Context,
  ) {
    const hub = await this.repository.findActiveHub(hubId);
    if (!hub) throw wmsNotFound("Active hub not found");
    if (!await this.repository.hasHubAccess(context.actorId, hubId)) throw wmsForbidden();

    let parcel;
    try {
      parcel = await this.repository.undoPackageReceipt(
        hubId,
        packageId,
        input,
        context.actorId,
      );
    } catch (error) {
      if (error instanceof Error) {
        const failures: Record<string, { message: string; code: string }> = {
          PACKAGE_NOT_FOUND: { message: "Package not found", code: "PACKAGE_NOT_FOUND" },
          PACKAGE_NOT_AT_HUB: { message: "Package is not currently at this hub", code: "PACKAGE_NOT_AT_HUB" },
          PACKAGE_RECEIPT_NOT_REVERSIBLE: { message: "The latest package movement is not a reversible warehouse receipt", code: "PACKAGE_RECEIPT_NOT_REVERSIBLE" },
          PACKAGE_ALREADY_ASSIGNED: { message: "Package is assigned to an active trip and cannot be moved", code: "PACKAGE_ALREADY_ASSIGNED" },
          PACKAGE_RECEIPT_HISTORY_INVALID: { message: "Package receipt history does not allow this reversal", code: "PACKAGE_RECEIPT_HISTORY_INVALID" },
        };
        const failure = failures[error.message];
        if (failure) throw wmsConflict(failure.message, failure.code);
      }
      throw error;
    }

    await this.audit?.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "PACKAGE_RECEIPT_REVERSED",
      entityType: "package",
      entityId: packageId,
      before: { status: "RECEIVED", hubId },
      after: { status: parcel.status, hubId: parcel.currentHubId },
      metadata: { reason: input.reason },
    });
    return parcel;
  }
}
