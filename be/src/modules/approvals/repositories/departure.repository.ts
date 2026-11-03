import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import { TripResourceRepository } from "../../tms/repositories/trip-resource.repository.js";
import { hasHubAccess } from "../../../shared/authorization/hub-scope.js";
import type { ResourceTrip } from "../../tms/services/trip-resource.rules.js";

type MissingSnapshot = Array<{ packageId: string }>;

const snapshotIds = (value: Prisma.JsonValue | null): string[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null || !("packageId" in item)) return [];
    return typeof item.packageId === "string" ? [item.packageId] : [];
  }).sort();
};

const BLOCKING_STATUS: Record<string, number> = {
  // Resource conflicts: 409, the same status the create/assign guard answers with.
  VEHICLE_BUSY: 409,
  DRIVER_BUSY: 409,
  RESOURCE_NOT_READY: 409,
  VEHICLE_WRONG_HUB: 409,
  HUB_ACCESS_DENIED: 403,
  VEHICLE_NOT_FOUND: 404,
  DRIVER_NOT_FOUND: 404,
  NOT_FOUND: 404,
};

export type BlockingIssue = { code: string; message: string };

export type DepartureFacts = {
  trip: {
    id: string; tripNumber: string; status: string; planVersion: number;
    vehicleId: string | null; driverId: string | null; originHubId: string; destinationHubId: string;
    plannedDepartureAt: Date | null; resourceState: string;
  };
  hubAccess: boolean;
  vehicle: { id: string; plateNumber: string; maxPayloadKg: Prisma.Decimal } | null;
  driver: { id: string; fullName: string } | null;
  plannedCount: number;
  loadedCount: number;
  missingCount: number;
  loadedWeightKg: Prisma.Decimal;
  maxPayloadKg: Prisma.Decimal;
  overloaded: boolean;
  weightUnavailable: boolean;
  locationConflict: boolean;
  approvalId: string | null;
  approvalStale: boolean;
  manifest: { id: string; manifestNumber: string; status: string } | null;
  draftManifest: { id: string; manifestNumber: string; status: string } | null;
  draftManifestCount: number;
  manifestPackageMismatch: boolean;
  /**
   * Availability of the assigned truck and driver, evaluated inside the same transaction as the
   * departure: a trip that was planned while the resources were busy can only leave once the
   * earlier trip is really finished.
   */
  resource: {
    vehicleBusyTrip: ResourceTrip | null;
    driverBusyTrip: ResourceTrip | null;
    earlierPlannedTrip: ResourceTrip | null;
    vehicleCurrentHubId: string | null;
    resourceState: string;
  };
};

const conflictLabel = (trip: ResourceTrip): string => `${trip.tripNumber} (${trip.status})`;

/**
 * Single source of truth for departure rules. The readiness endpoint and the depart command
 * both evaluate this function, so the UI can never drift from the guard that blocks departure.
 */
export const evaluateDeparture = (facts: DepartureFacts): { canDepart: boolean; blocking: BlockingIssue[] } => {
  const blocking: BlockingIssue[] = [];
  const push = (code: string, message: string) => blocking.push({ code, message });

  if (facts.trip.status !== "LOADING") push("TRIP_NOT_LOADING", "Trip must be LOADING before departure");
  if (!facts.hubAccess) push("HUB_ACCESS_DENIED", "Active hub access is required at the trip origin hub");
  if (!facts.trip.vehicleId || !facts.vehicle) push("VEHICLE_NOT_FOUND", "Trip has no active vehicle");
  if (!facts.trip.driverId || !facts.driver) push("DRIVER_NOT_FOUND", "Trip has no active driver");
  if (facts.resource.vehicleBusyTrip) push("VEHICLE_BUSY", `Vehicle is still on trip ${conflictLabel(facts.resource.vehicleBusyTrip)}`);
  if (facts.resource.driverBusyTrip) push("DRIVER_BUSY", `Driver is still on trip ${conflictLabel(facts.resource.driverBusyTrip)}`);
  if (facts.resource.earlierPlannedTrip) push("RESOURCE_NOT_READY", `Trip ${conflictLabel(facts.resource.earlierPlannedTrip)} is scheduled before this one and is not finished`);
  if (facts.resource.vehicleCurrentHubId && facts.resource.vehicleCurrentHubId !== facts.trip.originHubId) {
    push("VEHICLE_WRONG_HUB", "Vehicle is not at the loading hub");
  }
  if (!facts.loadedCount) push("TRIP_HAS_NO_LOADED_PACKAGES", "Trip has no loaded packages");
  if (facts.weightUnavailable) push("PACKAGE_WEIGHT_REQUIRED", "Loaded package has no measured weight");
  if (facts.locationConflict) push("PACKAGE_LOCATION_CONFLICT", "Loaded package has a conflicting current location");
  if (facts.overloaded) push("VEHICLE_OVERLOAD", "Loaded weight exceeds vehicle payload");
  if (facts.missingCount && !facts.approvalId) push("MISSING_PACKAGES_APPROVAL_REQUIRED", "Loaded count is below the plan and no valid departure approval exists");
  if (facts.missingCount && facts.approvalId && facts.approvalStale) push("APPROVAL_STALE", "Departure approval is stale for the current loaded package set");
  if (!facts.manifest) {
    push(facts.draftManifestCount ? "MANIFEST_NOT_CONFIRMED" : "MANIFEST_REQUIRED", facts.draftManifestCount ? "Manifest must be confirmed before departure" : "A confirmed manifest is required");
  } else if (facts.manifestPackageMismatch) {
    push("MANIFEST_PACKAGE_MISMATCH", "Manifest package set does not match the loaded packages");
  }
  return { canDepart: blocking.length === 0, blocking };
};

export const departureError = (issue: BlockingIssue): AppError =>
  new AppError(issue.message, BLOCKING_STATUS[issue.code] ?? 409, issue.code);

export class DepartureRepository {
  /** Availability of the assigned truck/driver; shares the client of this repository. */
  private readonly resources: TripResourceRepository;

  constructor(private readonly prisma: PrismaClient) {
    this.resources = new TripResourceRepository(prisma);
  }

  /** Reads every fact the departure rules need without mutating anything. */
  async readiness(tripId: string, actorId: string) {
    const facts = await this.loadFacts(this.prisma, tripId, actorId);
    return { facts, ...evaluateDeparture(facts) };
  }

  async depart(tripId: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${tripId}::uuid FOR UPDATE`;
      const facts = await this.loadFacts(tx, tripId, actorId);
      const { blocking } = evaluateDeparture(facts);
      const first = blocking[0];
      if (first) throw departureError(first);

      const loaded = await tx.tripPackage.findMany({ where: { tripId, status: "LOADED" }, select: { packageId: true } });
      const now = new Date();
      // The resources were re-checked above, so the trip leaves RESOURCE ready from here on.
      await tx.trip.update({ where: { id: tripId }, data: { status: "DEPARTED", departedAt: now, resourceState: "READY" } });
      if (facts.manifest) await tx.manifest.update({ where: { id: facts.manifest.id }, data: { status: "DISPATCHED" } });
      await tx.tripEvent.create({ data: { tripId, eventType: "DEPARTED", note: "Trip departed" } });
      await tx.packageEvent.createMany({
        data: loaded.map((row) => ({ packageId: row.packageId, hubId: facts.trip.originHubId, tripId, eventType: "DEPARTED", status: "IN_TRANSIT" })),
      });
      return {
        tripId,
        tripNumber: facts.trip.tripNumber,
        status: "DEPARTED" as const,
        departedAt: now,
        planVersion: facts.trip.planVersion,
        plannedCount: facts.plannedCount,
        loadedCount: facts.loadedCount,
        missingCount: facts.missingCount,
        loadedWeightKg: facts.loadedWeightKg,
        approvalId: facts.approvalId,
        manifestId: facts.manifest?.id ?? null,
      };
    });
  }

  private async loadFacts(tx: Prisma.TransactionClient | PrismaClient, tripId: string, actorId: string): Promise<DepartureFacts> {
    const trip = await tx.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true, tripNumber: true, status: true, planVersion: true, vehicleId: true, driverId: true,
        originHubId: true, destinationHubId: true, plannedDepartureAt: true, resourceState: true,
      },
    });
    if (!trip) throw new AppError("Trip not found", 404, "NOT_FOUND");

    const [hubAccess, vehicle, driver, rows, approval, manifest, draftManifest, draftManifestCount] = await Promise.all([
      hasHubAccess(tx, actorId, trip.originHubId),
      trip.vehicleId
        ? tx.vehicle.findFirst({ where: { id: trip.vehicleId, isActive: true }, select: { id: true, plateNumber: true, maxPayloadKg: true, currentHubId: true } })
        : Promise.resolve(null),
      trip.driverId ? tx.driver.findFirst({ where: { id: trip.driverId, isActive: true }, select: { id: true, fullName: true } }) : Promise.resolve(null),
      tx.tripPackage.findMany({
        where: { tripId },
        select: { status: true, package: { select: { id: true, trackingNumber: true, weightKg: true, status: true, currentTripId: true, currentHubId: true } } },
      }),
      tx.tripDepartureApproval.findFirst({ where: { tripId, planVersion: trip.planVersion, status: "APPROVED" }, orderBy: { requestedAt: "desc" } }),
      tx.manifest.findFirst({ where: { tripId, status: { in: ["SEALED", "DISPATCHED"] } }, orderBy: { createdAt: "desc" }, include: { items: { select: { packageId: true } } } }),
      tx.manifest.findFirst({ where: { tripId, status: "DRAFT" }, orderBy: { createdAt: "desc" }, select: { id: true, manifestNumber: true, status: true } }),
      tx.manifest.count({ where: { tripId, status: "DRAFT" } }),
    ]);

    const planned = rows.filter((row) => row.status === "PLANNED" || row.status === "LOADED");
    const loaded = rows.filter((row) => row.status === "LOADED");
    const missing = planned.filter((row) => row.status === "PLANNED");

    let loadedWeightKg = new Prisma.Decimal(0);
    let weightUnavailable = false;
    let locationConflict = false;
    for (const row of loaded) {
      if (!row.package.weightKg) weightUnavailable = true;
      else loadedWeightKg = loadedWeightKg.add(row.package.weightKg);
      if (row.package.currentTripId !== tripId || row.package.currentHubId !== null || row.package.status !== "IN_TRANSIT") locationConflict = true;
    }

    const maxPayloadKg = vehicle?.maxPayloadKg ?? new Prisma.Decimal(0);
    const loadedIds = loaded.map((row) => row.package.id).sort();
    const manifestIds = (manifest?.items.map((item) => item.packageId) ?? []).slice().sort();
    const manifestPackageMismatch = Boolean(manifest) && (manifestIds.length !== loadedIds.length || manifestIds.some((packageId, index) => packageId !== loadedIds[index]));
    const approvalStale = Boolean(approval) && (
      approval!.loadedCount !== loaded.length
      || approval!.plannedCount !== planned.length
      || snapshotIds(approval!.missingPackageSnapshot).join(",") !== missing.map((row) => row.package.id).sort().join(",")
    );

    const [vehicleCommitments, driverCommitments, earlierPlannedTrip, vehicleCurrentHubId] = await Promise.all([
      trip.vehicleId ? this.resources.commitments(tx, { vehicleId: trip.vehicleId, excludeTripId: trip.id }) : Promise.resolve([]),
      trip.driverId ? this.resources.commitments(tx, { driverId: trip.driverId, excludeTripId: trip.id }) : Promise.resolve([]),
      this.resources.earlierPlannedTrip(tx, { tripId: trip.id, vehicleId: trip.vehicleId, driverId: trip.driverId, plannedDepartureAt: trip.plannedDepartureAt }),
      trip.vehicleId ? this.resources.currentHubOfVehicle(tx, trip.vehicleId) : Promise.resolve(null),
    ]);
    // The recorded position of an empty truck wins over the destination of its last closed trip.
    const currentHubOfVehicle = vehicle?.currentHubId ?? vehicleCurrentHubId;
    const firstActive = (rows: ResourceTrip[]): ResourceTrip | null =>
      rows.find((row) => row.status === "LOADING" || row.status === "DEPARTED" || row.status === "ARRIVED") ?? null;

    const facts: DepartureFacts = {
      trip,
      resource: {
        vehicleBusyTrip: firstActive(vehicleCommitments),
        driverBusyTrip: firstActive(driverCommitments),
        earlierPlannedTrip,
        vehicleCurrentHubId: currentHubOfVehicle,
        resourceState: trip.resourceState,
      },
      hubAccess,
      vehicle,
      driver,
      plannedCount: planned.length,
      loadedCount: loaded.length,
      missingCount: missing.length,
      loadedWeightKg,
      maxPayloadKg,
      overloaded: loadedWeightKg.greaterThan(maxPayloadKg),
      weightUnavailable,
      locationConflict,
      approvalId: approval?.id ?? null,
      approvalStale,
      manifest: manifest ? { id: manifest.id, manifestNumber: manifest.manifestNumber, status: manifest.status } : null,
      draftManifest,
      draftManifestCount,
      manifestPackageMismatch,
    };

    return facts;
  }
}
