import type { AuditService } from "../../audit/services/audit.service.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { ApprovalRepository } from "../repositories/approval.repository.js";
import type { PaginationInput } from "../../tms/dtos/tms.dto.js";

type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };

export class ApprovalService {
  constructor(private readonly repository: ApprovalRepository, private readonly audit: AuditService) {}
  list(query: PaginationInput & { status?: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" }) {
    return this.repository.list(query);
  }

  async request(tripId: string, reason: string, context: Context) {
    const trip = await this.repository.findTripContext(tripId);
    if (!trip) throw new AppError("Trip not found", 404, "NOT_FOUND");
    if (trip.status !== "LOADING") throw new AppError("Departure approval can only be requested for a LOADING trip", 409, "TRIP_NOT_LOADING");
    const planned = trip.packages.filter((row) => row.status === "PLANNED" || row.status === "LOADED");
    const loaded = planned.filter((row) => row.status === "LOADED");
    const missing = planned.filter((row) => row.status === "PLANNED");
    if (!missing.length) throw new AppError("All planned packages are loaded; departure approval is not required", 409, "APPROVAL_NOT_REQUIRED");
    if (await this.repository.findActive(tripId, trip.planVersion)) throw new AppError("A pending or approved departure approval already exists for this plan version", 409, "APPROVAL_EXISTS");
    const approval = await this.repository.create({
      tripId,
      requestedById: context.actorId,
      planVersion: trip.planVersion,
      plannedCount: planned.length,
      loadedCount: loaded.length,
      missingPackageSnapshot: missing.map((row) => ({ packageId: row.package.id, trackingNumber: row.package.trackingNumber, weightKg: row.package.weightKg?.toString() ?? null })),
      reason,
    });
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_DEPARTURE_APPROVAL_REQUESTED", entityType: "trip", entityId: tripId, metadata: { approvalId: approval.id, planVersion: trip.planVersion, plannedCount: planned.length, loadedCount: loaded.length } });
    return approval;
  }

  async approve(id: string, comment: string | undefined, context: Context) {
    const approval = await this.repository.decide(id, context.actorId, "APPROVED", comment);
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_DEPARTURE_APPROVED", entityType: "trip", entityId: approval.tripId, metadata: { approvalId: id } });
    return approval;
  }
  async reject(id: string, comment: string | undefined, context: Context) {
    const approval = await this.repository.decide(id, context.actorId, "REJECTED", comment);
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_DEPARTURE_REJECTED", entityType: "trip", entityId: approval.tripId, metadata: { approvalId: id } });
    return approval;
  }
}
