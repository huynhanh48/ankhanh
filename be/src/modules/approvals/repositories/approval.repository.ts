import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import type { PaginationInput } from "../../tms/dtos/tms.dto.js";

export class ApprovalRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findTripContext(tripId: string) {
    return this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true, status: true, planVersion: true,
        packages: { select: { status: true, package: { select: { id: true, trackingNumber: true, weightKg: true } } } },
      },
    });
  }

  findActive(tripId: string, planVersion: number) {
    return this.prisma.tripDepartureApproval.findFirst({
      where: { tripId, planVersion, status: { in: ["PENDING", "APPROVED"] } },
      orderBy: { requestedAt: "desc" },
    });
  }

  create(data: { tripId: string; requestedById: string; planVersion: number; plannedCount: number; loadedCount: number; missingPackageSnapshot: object[]; reason: string }) {
    return this.prisma.tripDepartureApproval.create({ data });
  }

  get(id: string) {
    return this.prisma.tripDepartureApproval.findUnique({ where: { id }, include: { trip: { select: { id: true, tripNumber: true, status: true, planVersion: true } } } });
  }
  async list(query: PaginationInput & { status?: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" }) {
    const where = query.status ? { status: query.status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tripDepartureApproval.findMany({
        where,
        include: {
          trip: { select: { id: true, tripNumber: true, status: true, planVersion: true } },
        },
        orderBy: { requestedAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.tripDepartureApproval.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async decide(id: string, actorId: string, status: "APPROVED" | "REJECTED", comment?: string) {
    return this.prisma.$transaction(async (tx) => {
      const approval = await tx.tripDepartureApproval.findUnique({ where: { id }, include: { trip: { select: { id: true, status: true, planVersion: true } } } });
      if (!approval) throw new AppError("Departure approval not found", 404, "NOT_FOUND");
      if (approval.status !== "PENDING") throw new AppError("Departure approval has already been decided", 409, "APPROVAL_ALREADY_DECIDED");
      if (approval.trip.planVersion !== approval.planVersion) throw new AppError("Trip plan changed; this approval request is stale", 409, "APPROVAL_STALE");
      if (approval.trip.status !== "LOADING") throw new AppError("Trip is not LOADING", 409, "TRIP_NOT_LOADING");
      const updated = await tx.tripDepartureApproval.updateMany({
        where: { id, status: "PENDING" },
        data: { status, decidedById: actorId, decidedAt: new Date(), comment },
      });
      if (updated.count !== 1) throw new AppError("Departure approval has already been decided", 409, "APPROVAL_ALREADY_DECIDED");
      return tx.tripDepartureApproval.findUniqueOrThrow({ where: { id }, include: { trip: { select: { id: true, tripNumber: true, status: true, planVersion: true } } } });
    });
  }
}
