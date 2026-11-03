import { createHash, randomUUID } from "node:crypto";
import type { AuditService } from "../../audit/services/audit.service.js";
import type { IdempotencyService } from "../../../shared/idempotency/idempotency.service.js";
import type { CreateRouteInput, CreateTripInput, ListEligiblePackagesQuery, ListPlanningCandidatesQuery, ListTripsQuery, PaginationInput, RouteStopInput, ScanUnloadInput, TransferOptionsQuery, UpdateRouteInput, UpdateTripInput } from "../dtos/tms.dto.js";
import { TmsDomainError, mapTmsError, tmsError } from "../tms.errors.js";
import { TmsRepository } from "../repositories/tms.repository.js";

const code = (prefix: string) => `${prefix}-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
type Context = { actorId: string; permissions?: ReadonlySet<string>; ipAddress?: string | null; userAgent?: string | null };
const unique = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

export class TmsService {
  constructor(
    private readonly repository: TmsRepository,
    private readonly audit: AuditService,
    private readonly idempotency?: IdempotencyService,
  ) {}

  async createRoute(input: CreateRouteInput, context: Context) {
    if (input.originHubId === input.destinationHubId) throw tmsError("ROUTE_STOP_INVALID");
    const stops = this.normalizeStops(input.stops, input.originHubId, input.destinationHubId);
    const hubIds = [...new Set(stops.map((stop) => stop.hubId))];
    if (await this.repository.countActiveHubs(hubIds) !== hubIds.length) throw tmsError("ROUTE_STOP_INVALID");
    try {
      const route = await this.repository.createRoute(input, stops, input.originHubId, input.destinationHubId);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "ROUTE_CREATED", entityType: "route", entityId: route.id });
      return route;
    } catch (error) {
      if (unique(error)) throw tmsError("ROUTE_EXISTS");
      throw error;
    }
  }
  async getRoute(id: string) { const route = await this.repository.findRoute(id); if (!route || !route.isActive) throw tmsError("ROUTE_NOT_FOUND"); return route; }
  listRoutes(input: PaginationInput) { return this.repository.listRoutes(input); }

  async updateRoute(id: string, input: UpdateRouteInput, context: Context) {
    const route = await this.repository.findRoute(id);
    if (!route || !route.isActive) throw tmsError("ROUTE_NOT_FOUND");
    const stops = input.stops ? this.normalizeStops(input.stops, route.originHubId, route.destinationHubId) : undefined;
    if (stops) {
      const hubIds = [...new Set(stops.map((stop) => stop.hubId))];
      if (await this.repository.countActiveHubs(hubIds) !== hubIds.length) throw tmsError("ROUTE_STOP_INVALID");
    }
    try {
      const updated = await this.repository.updateRoute(id, input, stops);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "ROUTE_UPDATED", entityType: "route", entityId: id, metadata: { stopsChanged: Boolean(stops), stopCount: stops?.length } });
      return updated;
    } catch (error) { mapTmsError(error); }
  }

  async createTrip(input: CreateTripInput, context: Context) {
    const route = await this.repository.findRoute(input.routeId);
    if (!route || !route.isActive) throw tmsError("ROUTE_NOT_FOUND");
    const originHubId = input.originHubId ?? route.originHubId;
    const destinationHubId = input.destinationHubId ?? route.destinationHubId;
    const origin = route.stops.find((stop) => stop.hubId === originHubId);
    const destination = route.stops.find((stop) => stop.hubId === destinationHubId);
    if (!origin || !destination || origin.sequence >= destination.sequence) throw tmsError("ROUTE_STOP_INVALID");
    if (!await this.repository.hasHubAccess(context.actorId, originHubId)) {
      throw tmsError("HUB_ACCESS_DENIED");
    }
    if (!await this.repository.findActiveVehicle(input.vehicleId)) throw tmsError("VEHICLE_NOT_FOUND");
    if (!await this.repository.findActiveDriver(input.driverId)) throw tmsError("DRIVER_NOT_FOUND");

    try {
      const trip = await this.repository.createTrip({
        routeId: route.id,
        vehicleId: input.vehicleId,
        driverId: input.driverId,
        originHubId,
        destinationHubId,
        tripNumber: code("TRP"),
        plannedDepartureAt: input.plannedDepartureAt ? new Date(input.plannedDepartureAt) : undefined,
        packageIds: input.packageIds,
        resourceMode: input.resourceMode,
        estimatedMinutes: route.estimatedMinutes ?? null,
      });
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_CREATED", entityType: "trip", entityId: trip.id, metadata: { packageCount: input.packageIds.length, resourceMode: input.resourceMode, resourceState: trip.resourceState } });
      return trip;
    } catch (error) {
      mapTmsError(error);
    }
  }

  async updateTrip(id: string, input: UpdateTripInput, context: Context) {
    const current = await this.repository.getTrip(id);
    if (!current) throw tmsError("TRIP_NOT_FOUND");
    if (current.status !== "PLANNED") throw tmsError("TRIP_NOT_EDITABLE");
    const currentPackageIds = current.packages
      .filter((item) => item.status === "PLANNED" || item.status === "LOADED")
      .map((item) => item.packageId)
      .sort();
    const requestedPackageIds = [...input.packageIds].sort();
    const packagePlanChanged = currentPackageIds.length !== requestedPackageIds.length
      || currentPackageIds.some((packageId, index) => packageId !== requestedPackageIds[index]);
    if (
      packagePlanChanged &&
      !context.permissions?.has("trip.plan") &&
      !context.permissions?.has("tms:manage")
    ) {
      throw tmsError("TRIP_PLAN_PERMISSION_REQUIRED");
    }
    if (!await this.repository.hasHubAccess(context.actorId, current.originHubId)) {
      throw tmsError("HUB_ACCESS_DENIED");
    }

    const routeId = input.routeId ?? current.routeId;
    const route = await this.repository.findRoute(routeId);
    if (!route || (!route.isActive && routeId !== current.routeId)) throw tmsError("ROUTE_NOT_FOUND");
    const originHubId = input.originHubId ?? current.originHubId;
    const destinationHubId = input.destinationHubId ?? current.destinationHubId;
    const origin = route.stops.find((stop) => stop.hubId === originHubId);
    const destination = route.stops.find((stop) => stop.hubId === destinationHubId);
    if (!origin || !destination || origin.sequence >= destination.sequence) {
      throw tmsError("ROUTE_STOP_INVALID");
    }
    if (await this.repository.countActiveHubs([originHubId, destinationHubId]) !== 2) {
      throw tmsError("HUB_NOT_FOUND");
    }
    if (!await this.repository.hasHubAccess(context.actorId, originHubId)) {
      throw tmsError("HUB_ACCESS_DENIED");
    }

    try {
      const updated = await this.repository.updateTrip({
        tripId: id,
        routeId,
        originHubId,
        destinationHubId,
        packageIds: input.packageIds,
        ...(input.plannedDepartureAt !== undefined
          ? {
              plannedDepartureAt: input.plannedDepartureAt === null
                ? null
                : new Date(input.plannedDepartureAt),
            }
          : {}),
        resourceMode: input.resourceMode,
      });
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "TRIP_UPDATED",
        entityType: "trip",
        entityId: id,
        metadata: {
          routeId,
          originHubId,
          destinationHubId,
          plannedDepartureAt: updated.plannedDepartureAt,
          packageIds: input.packageIds,
        },
      });
      return updated;
    } catch (error) {
      mapTmsError(error);
    }
  }

  async getTrip(id: string) { const trip = await this.repository.getTrip(id); if (!trip) throw tmsError("TRIP_NOT_FOUND"); return trip; }
  async getLoadingSession(id: string, actorId: string) {
    const trip = await this.repository.getTrip(id);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (trip.status !== "LOADING") throw tmsError("TRIP_NOT_LOADING");
    if (!await this.repository.hasHubAccess(actorId, trip.originHubId)) throw tmsError("HUB_ACCESS_DENIED");
    return { trip, summary: await this.repository.loadSummary(id) };
  }
  async getUnloadingSession(id: string, actorId: string) {
    const trip = await this.repository.getTrip(id);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (trip.status !== "ARRIVED" && trip.status !== "CLOSED") throw tmsError("TRIP_NOT_ARRIVED");
    if (!trip.unloadingStartedAt) throw tmsError("UNLOADING_NOT_STARTED");
    if (trip.status === "CLOSED" && !trip.unloadingCompletedAt) throw tmsError("TRIP_NOT_ARRIVED");
    if (!await this.repository.hasHubAccess(actorId, trip.destinationHubId)) throw tmsError("HUB_ACCESS_DENIED");
    const [summary, reconciliation] = await Promise.all([
      this.repository.loadSummary(id),
      this.repository.unloadReconciliation(id),
    ]);
    return { trip, summary, reconciliation };
  }
  listTrips(query: ListTripsQuery) { return this.repository.listTrips(query); }

  async listTransferOptions(query: TransferOptionsQuery, actorId: string) {
    if (await this.repository.countActiveHubs([query.originHubId, query.destinationHubId]) !== 2) {
      throw tmsError("HUB_NOT_FOUND");
    }
    if (!await this.repository.hasHubAccess(actorId, query.originHubId)) {
      throw tmsError("HUB_ACCESS_DENIED");
    }
    return this.repository.listTransferOptions(query);
  }

  /** Packages that may be planned on this trip; the operator only edits trips they can reach. */
  async listEligiblePackages(id: string, query: ListEligiblePackagesQuery, actorId: string) {
    const trip = await this.repository.getTrip(id);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (!await this.repository.hasHubAccess(actorId, trip.originHubId)) throw tmsError("HUB_ACCESS_DENIED");
    return this.repository.listPlanningCandidates(trip, query);
  }

  async listPlanningCandidatesForRoute(
    query: ListPlanningCandidatesQuery,
    actorId: string,
  ) {
    const route = await this.repository.findRoute(query.routeId);
    if (!route || !route.isActive) throw tmsError("ROUTE_NOT_FOUND");
    const origin = route.stops.find((stop) => stop.hubId === query.originHubId);
    const destination = route.stops.find((stop) => stop.hubId === query.destinationHubId);
    if (!origin || !destination || origin.sequence >= destination.sequence) {
      throw tmsError("ROUTE_STOP_INVALID");
    }
    if (!await this.repository.hasHubAccess(actorId, query.originHubId)) {
      throw tmsError("HUB_ACCESS_DENIED");
    }
    return this.repository.listPlanningCandidates(
      { routeId: route.id, originHubId: query.originHubId },
      query,
    );
  }

  async addPackages(id: string, packageIds: string[], reason: string, context: Context) {
    try {
      await this.ensureOriginHubAccess(id, context.actorId);
      const trip = await this.repository.addPackages(id, packageIds);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_PACKAGES_PLANNED", entityType: "trip", entityId: id, metadata: { packageIds, planVersion: trip.planVersion, reason } });
      return trip;
    } catch (error) { mapTmsError(error); }
  }

  async removePackage(id: string, packageId: string, context: Context) {
    try {
      await this.ensureOriginHubAccess(id, context.actorId);
      const trip = await this.repository.removePackage(id, packageId);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_PACKAGE_UNPLANNED", entityType: "trip", entityId: id, metadata: { packageId, planVersion: trip.planVersion } });
      return trip;
    } catch (error) { mapTmsError(error); }
  }

  /**
   * Deletes archived trips for good. Only rows without documents or movement history disappear, so
   * the audit trail of a real transport keeps its manifest, approvals, package scans and GPS fixes.
   */
  async purgeTrips(tripIds: string[], context: Context) {
    try {
      const result = await this.repository.purgeTrips(tripIds);
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "TRIPS_PURGED",
        entityType: "trip",
        metadata: { requested: tripIds.length, deleted: result.deleted, skipped: result.skipped },
      });
      return result;
    } catch (error) { mapTmsError(error); }
  }

  /**
   * Archives (or restores) finished trips so the working list stays short. Nothing is deleted: the
   * packages, documents and history of an archived trip are still there, only hidden from the list.
   */
  async archiveTrips(tripIds: string[], archived: boolean, context: Context) {
    try {
      const result = await this.repository.archiveTrips(tripIds, archived);
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: archived ? "TRIPS_ARCHIVED" : "TRIPS_RESTORED",
        entityType: "trip",
        metadata: { tripIds, archived: result.archived, restored: result.restored, skipped: result.skipped },
      });
      return result;
    } catch (error) { mapTmsError(error); }
  }

  /** Cancels a trip that never left and releases the truck/driver for other plans. */
  async cancelTrip(id: string, reason: string, context: Context) {
    try {
      await this.ensureOriginHubAccess(id, context.actorId);
      const trip = await this.repository.cancelTrip(id, reason);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_CANCELLED", entityType: "trip", entityId: id, metadata: { reason } });
      return trip;
    } catch (error) { mapTmsError(error); }
  }

  async startLoading(id: string, actorId: string, context: Context) {
    // Starting the loading session is an origin-hub operation, exactly like the scan that follows it.
    await this.ensureOriginHubAccess(id, actorId);
    try {
      const trip = await this.repository.startLoading(id);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_LOADING_STARTED", entityType: "trip", entityId: id });
      return trip;
    } catch (error) { mapTmsError(error); }
  }

  async scanLoad(id: string, trackingNumber: string, idempotencyKey: string, context: Context) {
    const requestHash = createHash("sha256").update(`${context.actorId}:${id}:${trackingNumber}`).digest("hex");
    const work = async () => {
      const trip = await this.repository.findLoadContext(id);
      if (!trip) throw tmsError("TRIP_NOT_FOUND");
      if (!await this.repository.hasHubAccess(context.actorId, trip.originHubId)) throw tmsError("HUB_ACCESS_DENIED");
      try {
        const result = await this.repository.scanLoad(id, trackingNumber, context.actorId);
        await this.audit.record({
          actorId: context.actorId,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          action: "PACKAGE_LOADED",
          entityType: "package",
          entityId: result.packageId,
          metadata: { tripId: id, trackingNumber, loadedWeightKg: result.loadedWeightKg, remainingPayloadKg: result.remainingPayloadKg },
        });
        return result;
      } catch (error) { mapTmsError(error); }
    };
    if (!this.idempotency) return work();
    const executed = await this.idempotency.execute("trip.scan-load", idempotencyKey, requestHash, work);
    return executed.result;
  }

  async arrive(id: string, context: Context) {
    const trip = await this.ensureDestinationHubAccess(id, context.actorId);
    try {
      const result = await this.repository.arrive(id);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_ARRIVED", entityType: "trip", entityId: trip.id, metadata: { destinationHubId: trip.destinationHubId } });
      return result;
    } catch (error) { mapTmsError(error); }
  }

  async startUnloading(id: string, context: Context) {
    const trip = await this.ensureDestinationHubAccess(id, context.actorId);
    try {
      const result = await this.repository.startUnloading(id);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "TRIP_UNLOADING_STARTED", entityType: "trip", entityId: trip.id, metadata: { destinationHubId: trip.destinationHubId } });
      return result;
    } catch (error) { mapTmsError(error); }
  }

  async scanUnload(id: string, input: ScanUnloadInput, idempotencyKey: string, context: Context) {
    const requestHash = createHash("sha256").update(JSON.stringify({ actorId: context.actorId, tripId: id, input })).digest("hex");
    const work = async () => {
      const trip = await this.ensureDestinationHubAccess(id, context.actorId);
      try {
        const result = await this.repository.scanUnload(id, input.trackingNumber, input, context.actorId);
        await this.audit.record({
          actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent,
          action: "PACKAGE_UNLOADED", entityType: "package", entityId: result.packageId,
          metadata: { tripId: id, destinationHubId: trip.destinationHubId, condition: result.condition, remainingCount: result.remainingCount },
        });
        return result;
      } catch (error) { mapTmsError(error); }
    };
    if (!this.idempotency) return work();
    return (await this.idempotency.execute("trip.scan-unload", idempotencyKey, requestHash, work)).result;
  }

  private async ensureDestinationHubAccess(tripId: string, actorId: string) {
    const trip = await this.repository.findTransferContext(tripId);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (!await this.repository.hasHubAccess(actorId, trip.destinationHubId)) throw tmsError("HUB_ACCESS_DENIED");
    return trip;
  }

  private async ensureOriginHubAccess(tripId: string, actorId: string) {
    const trip = await this.repository.findTransferContext(tripId);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (!await this.repository.hasHubAccess(actorId, trip.originHubId)) throw tmsError("HUB_ACCESS_DENIED");
    return trip;
  }

  async loadSummary(id: string) {
    try { return await this.repository.loadSummary(id); } catch (error) { mapTmsError(error); }
  }

  private normalizeStops(input: RouteStopInput[] | undefined, originHubId: string, destinationHubId: string): RouteStopInput[] {
    const stops = input
      ? [...input].sort((left, right) => left.sequence - right.sequence)
      : [{ hubId: originHubId, sequence: 1 }, { hubId: destinationHubId, sequence: 2 }];
    if (stops.length < 2) throw tmsError("ROUTE_STOP_INVALID");
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last || first.hubId !== originHubId || last.hubId !== destinationHubId) throw tmsError("ROUTE_STOP_INVALID");
    const hubs = new Set<string>();
    let previous = 0;
    for (const stop of stops) {
      if (stop.sequence <= previous || hubs.has(stop.hubId)) throw tmsError("ROUTE_STOP_INVALID");
      previous = stop.sequence;
      hubs.add(stop.hubId);
    }
    return stops;
  }
}
