import { randomUUID } from "node:crypto";
import type { AuditService } from "../../audit/services/audit.service.js";
import { AppError } from "../../../shared/errors/app-error.js";
import type { CreateManifestInput } from "../dtos/manifests.dto.js";
import { ManifestRepository } from "../repositories/manifest.repository.js";

const manifestNumber = () => `MAN-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };

export class ManifestService {
  constructor(private readonly repository: ManifestRepository, private readonly audit: AuditService) {}

  async create(input: CreateManifestInput, context: Context) {
    const trip = await this.repository.findTripContext(input.tripId);
    if (!trip) throw new AppError("Trip not found", 404, "NOT_FOUND");
    if (trip.status !== "LOADING") throw new AppError("Manifest can only be created for a LOADING trip", 409, "TRIP_NOT_LOADING");
    const loaded = trip.packages.filter((row) => row.status === "LOADED").map((row) => row.package);
    const packageIds = input.packageIds ?? loaded.map((parcel) => parcel.id);
    if (!packageIds.length) throw new AppError("Manifest has no loaded packages", 409, "MANIFEST_EMPTY");
    const loadedIds = new Set(loaded.map((parcel) => parcel.id));
    if (packageIds.some((packageId) => !loadedIds.has(packageId))) throw new AppError("Manifest can only contain packages loaded on this trip", 409, "PACKAGE_NOT_LOADED");
    const manifest = await this.repository.create(trip.id, trip.originHubId, manifestNumber(), packageIds);
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "MANIFEST_CREATED", entityType: "manifest", entityId: manifest.id, metadata: { tripId: trip.id, packageCount: packageIds.length } });
    return manifest;
  }

  async get(id: string) {
    const manifest = await this.repository.get(id);
    if (!manifest) throw new AppError("Manifest not found", 404, "NOT_FOUND");
    return manifest;
  }

  async confirm(id: string, context: Context) {
    const manifest = await this.repository.confirm(id);
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "MANIFEST_CONFIRMED", entityType: "manifest", entityId: manifest.id, metadata: { tripId: manifest.tripId } });
    return manifest;
  }
}
