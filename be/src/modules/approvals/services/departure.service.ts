import type { AuditService } from "../../audit/services/audit.service.js";
import { DepartureRepository } from "../repositories/departure.repository.js";
type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };
export class DepartureService {
  constructor(private readonly repository: DepartureRepository, private readonly audit: AuditService) {}
  async readiness(tripId: string, actorId: string) {
    const { canDepart, blocking, facts } = await this.repository.readiness(tripId, actorId);
    return {
      tripId,
      tripNumber: facts.trip.tripNumber,
      status: facts.trip.status,
      planVersion: facts.trip.planVersion,
      canDepart,
      blocking,
      plannedCount: facts.plannedCount,
      loadedCount: facts.loadedCount,
      missingCount: facts.missingCount,
      loadedWeightKg: facts.loadedWeightKg,
      maxPayloadKg: facts.maxPayloadKg,
      vehicle: facts.vehicle ? { id: facts.vehicle.id, plateNumber: facts.vehicle.plateNumber } : null,
      driver: facts.driver,
      manifest: facts.manifest,
      draftManifest: facts.draftManifest,
      draftManifestCount: facts.draftManifestCount,
      approvalId: facts.approvalId,
      approvalStale: facts.approvalStale,
      fullyLoaded: facts.plannedCount > 0 && facts.missingCount === 0,
    };
  }

  async depart(tripId: string, context: Context) {
    const result = await this.repository.depart(tripId, context.actorId);
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_DEPARTED", entityType: "trip", entityId: tripId, metadata: { manifestId: result.manifestId, approvalId: result.approvalId, loadedCount: result.loadedCount, plannedCount: result.plannedCount } });
    return result;
  }
}
