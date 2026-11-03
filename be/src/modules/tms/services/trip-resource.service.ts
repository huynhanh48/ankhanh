import type { AuditService } from "../../audit/services/audit.service.js";
import type { TmsRepository } from "../repositories/tms.repository.js";
import type { DriverRow, TripResourceRepository, VehicleRow } from "../repositories/trip-resource.repository.js";
import { mapTmsError, tmsError } from "../tms.errors.js";
import {
  conflictOf,
  DEFAULT_TRIP_DURATION_MINUTES,
  tripWindow,
  type ConflictTrip,
  type ResourceCode,
  type ResourceEvaluation,
  type ResourceMode,
} from "./trip-resource.rules.js";

type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };

export type ResourceListQuery = {
  hubId?: string;
  from?: string;
  estimatedMinutes?: number;
  mode: ResourceMode;
  search?: string;
};

export type ResourceAvailability = {
  state: ResourceEvaluation["state"];
  /** Refusal code (VEHICLE_BUSY, DRIVER_BUSY, …); null when the resource may take the trip. */
  reasonCode: ResourceCode | null;
  blockingTrip: ConflictTrip | null;
  conflicts: ConflictTrip[];
};

export type VehicleAvailability = VehicleRow & ResourceAvailability & {
  currentHubId: string | null;
  wrongHub: boolean;
};

export type DriverAvailability = DriverRow & ResourceAvailability;

/** A resource may be written: free now (READY) or queued behind a busy commitment (WAITING). */
const isUsable = (evaluation: ResourceEvaluation | null): boolean =>
  Boolean(evaluation && (evaluation.state === "AVAILABLE" || evaluation.state === "WAITING"));

const matches = (search: string | undefined, values: Array<string | null | undefined>): boolean => {
  const needle = search?.trim().toLowerCase();
  if (!needle) return true;
  return values.some((value) => value?.toLowerCase().includes(needle));
};

/**
 * Availability of trucks and drivers, and the assignment command of a planned trip.
 *
 * Every method answers the same question the write path asks ("may this truck/driver take this trip
 * now, or is it queued behind another one?"), so the create screen, the waiting plan and the
 * departure guard can never disagree.
 */
export class TripResourceService {
  constructor(
    private readonly resources: TripResourceRepository,
    private readonly trips: TmsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Vehicles with their availability for the candidate window and loading hub. */
  async listVehicles(query: ResourceListQuery, actorId: string) {
    if (query.hubId) await this.assertHubAccess(actorId, query.hubId);
    const candidate = this.candidate(query);
    const items: VehicleAvailability[] = [];
    for (const vehicle of await this.resources.listVehicles()) {
      if (!matches(query.search, [vehicle.plateNumber, vehicle.type, vehicle.ownership])) continue;
      const evaluated = await this.resources.evaluateVehicle(undefined, {
        vehicleId: vehicle.id,
        candidate,
        originHubId: query.hubId,
      });
      if (!evaluated) continue;
      items.push({ ...evaluated.vehicle, ...this.availability(evaluated.evaluation), currentHubId: evaluated.evaluation.currentHubId, wrongHub: evaluated.evaluation.wrongHub });
    }
    return { mode: query.mode, window: this.window(query), items };
  }

  /** Drivers with their availability for the candidate window. */
  async listDrivers(query: ResourceListQuery, actorId: string) {
    if (query.hubId) await this.assertHubAccess(actorId, query.hubId);
    const candidate = this.candidate(query);
    const items: DriverAvailability[] = [];
    for (const driver of await this.resources.listDrivers()) {
      if (!matches(query.search, [driver.fullName, driver.code, driver.phone])) continue;
      const evaluated = await this.resources.evaluateDriver(undefined, { driverId: driver.id, candidate });
      if (!evaluated) continue;
      items.push({ ...evaluated.driver, ...this.availability(evaluated.evaluation) });
    }
    return { mode: query.mode, window: this.window(query), items };
  }

  /** Dry run for the create form: exactly the guard the create call will apply. */
  async check(input: {
    vehicleId?: string;
    driverId?: string;
    originHubId: string;
    plannedDepartureAt?: string;
    estimatedMinutes?: number;
    mode: ResourceMode;
    excludeTripId?: string;
  }, actorId: string) {
    await this.assertHubAccess(actorId, input.originHubId);
    const candidate = {
      plannedDepartureAt: input.plannedDepartureAt ? new Date(input.plannedDepartureAt) : null,
      estimatedMinutes: input.estimatedMinutes ?? null,
      mode: input.mode,
    };
    const vehicleResult = input.vehicleId
      ? await this.resources.evaluateVehicle(undefined, {
          vehicleId: input.vehicleId,
          candidate,
          originHubId: input.originHubId,
          excludeTripId: input.excludeTripId,
        })
      : null;
    if (input.vehicleId && !vehicleResult) throw tmsError("VEHICLE_NOT_FOUND");
    const driverResult = input.driverId
      ? await this.resources.evaluateDriver(undefined, { driverId: input.driverId, candidate, excludeTripId: input.excludeTripId })
      : null;
    if (input.driverId && !driverResult) throw tmsError("DRIVER_NOT_FOUND");

    const vehicle = vehicleResult?.evaluation ?? null;
    const driver = driverResult?.evaluation ?? null;
    const usable = isUsable(vehicle) && isUsable(driver);
    const waiting = vehicle?.state === "WAITING" || driver?.state === "WAITING";
    const blockingEvaluation = [vehicle, driver].find((evaluation) => evaluation && !isUsable(evaluation));
    return {
      ok: usable,
      state: waiting ? "WAITING" : "READY",
      canStartNow: usable && !waiting,
      reasonCode: blockingEvaluation?.code ?? null,
      window: vehicleResult ? { from: vehicleResult.window.from.toISOString(), to: vehicleResult.window.to.toISOString() } : this.window({ from: input.plannedDepartureAt, estimatedMinutes: input.estimatedMinutes }),
      vehicle: vehicleResult ? this.vehiclePayload(vehicleResult) : null,
      driver: driverResult ? { ...driverResult.driver, ...this.availability(driverResult.evaluation) } : null,
    };
  }

  /** Availability of the resources already assigned to a trip, and whether it may start now. */
  async tripState(tripId: string, actorId: string) {
    const trip = await this.trips.findTripResources(tripId);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    const [originAccess, destinationAccess] = await Promise.all([
      this.trips.hasHubAccess(actorId, trip.originHubId),
      this.trips.hasHubAccess(actorId, trip.destinationHubId),
    ]);
    if (!originAccess && !destinationAccess) throw tmsError("HUB_ACCESS_DENIED");

    const window = tripWindow({
      tripId: trip.id,
      tripNumber: trip.tripNumber,
      status: trip.status,
      originHubId: trip.originHubId,
      destinationHubId: trip.destinationHubId,
      plannedDepartureAt: trip.plannedDepartureAt,
      departedAt: trip.departedAt,
      arrivedAt: trip.arrivedAt,
      closedAt: trip.closedAt,
      estimatedMinutes: trip.route?.estimatedMinutes ?? null,
      resourceState: trip.resourceState,
    });
    const candidate = {
      plannedDepartureAt: trip.plannedDepartureAt,
      estimatedMinutes: trip.route?.estimatedMinutes ?? null,
      mode: "READY" as ResourceMode,
    };
    const vehicleResult = trip.vehicleId
      ? await this.resources.evaluateVehicle(undefined, {
          vehicleId: trip.vehicleId,
          candidate,
          originHubId: trip.originHubId,
          excludeTripId: trip.id,
        })
      : null;
    const driverResult = trip.driverId
      ? await this.resources.evaluateDriver(undefined, { driverId: trip.driverId, candidate, excludeTripId: trip.id })
      : null;
    const earlier = await this.resources.earlierPlannedTrip(undefined, {
      tripId: trip.id,
      vehicleId: trip.vehicleId,
      driverId: trip.driverId,
      plannedDepartureAt: trip.plannedDepartureAt,
    });
    const vehicle = vehicleResult?.evaluation ?? null;
    const driver = driverResult?.evaluation ?? null;
    const usable = isUsable(vehicle) && isUsable(driver);
    const waiting = vehicle?.state === "WAITING" || driver?.state === "WAITING";
    const blocked = !usable || Boolean(earlier);
    // Same shape as every other conflict (window + overdue), so the screen never has to guess.
    const blockingTrip = earlier
      ? conflictOf(earlier)
      : vehicle?.blockingTrip ?? driver?.blockingTrip ?? null;
    return {
      tripId: trip.id,
      tripNumber: trip.tripNumber,
      status: trip.status,
      resourceState: trip.resourceState,
      window: { from: window.from.toISOString(), to: window.to.toISOString() },
      state: blocked ? "BLOCKED" : waiting ? "WAITING" : "READY",
      resourcesReady: !blocked && !waiting,
      canStartLoading: trip.status === "PLANNED" && !blocked && !waiting,
      vehicle: vehicleResult ? this.vehiclePayload(vehicleResult) : null,
      driver: driverResult ? { ...driverResult.driver, ...this.availability(driverResult.evaluation) } : null,
      blockingTrip,
    };
  }

  /**
   * Replaces the vehicle and/or driver of a planned trip. Same locks and rules as creation, and
   * refused once Loading started: a truck that already loaded there cannot be swapped silently.
   */
  async assign(tripId: string, input: { vehicleId?: string; driverId?: string; mode: ResourceMode }, context: Context) {
    const trip = await this.trips.findTripResources(tripId);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (!(await this.trips.hasHubAccess(context.actorId, trip.originHubId))) throw tmsError("HUB_ACCESS_DENIED");
    let result;
    try {
      result = await this.trips.assignTripResources({
        tripId,
        vehicleId: input.vehicleId,
        driverId: input.driverId,
        mode: input.mode,
      });
    } catch (error) {
      // Availability refusals and state guards are domain errors: map them to API error codes.
      return mapTmsError(error);
    }
    await this.audit.record({
      actorId: context.actorId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      action: "TRIP_RESOURCES_ASSIGNED",
      entityType: "trip",
      entityId: tripId,
      metadata: { vehicleId: result.trip.vehicleId, driverId: result.trip.driverId, resourceState: result.state },
    });
    return result.trip;
  }

  /** Vehicle payload of the API: stored position plus the state the Backend computed. */
  private vehiclePayload(result: { vehicle: VehicleRow; evaluation: ResourceEvaluation }): VehicleAvailability {
    return {
      ...result.vehicle,
      ...this.availability(result.evaluation),
      currentHubId: result.evaluation.currentHubId,
      wrongHub: result.evaluation.wrongHub,
    };
  }

  private availability(evaluation: ResourceEvaluation): ResourceAvailability {
    return {
      state: evaluation.state,
      reasonCode: evaluation.code,
      blockingTrip: evaluation.blockingTrip,
      conflicts: evaluation.conflicts,
    };
  }

  private candidate(query: { from?: string; estimatedMinutes?: number; mode: ResourceMode }) {
    return {
      plannedDepartureAt: query.from ? new Date(query.from) : null,
      estimatedMinutes: query.estimatedMinutes ?? null,
      mode: query.mode,
    };
  }

  /** Window echoed to the screen, computed exactly like the guard does. */
  private window(query: { from?: string; estimatedMinutes?: number }) {
    const from = query.from ? new Date(query.from) : new Date();
    const minutes = query.estimatedMinutes ?? DEFAULT_TRIP_DURATION_MINUTES;
    return { from: from.toISOString(), to: new Date(from.getTime() + minutes * 60_000).toISOString() };
  }

  private async assertHubAccess(actorId: string, hubId: string): Promise<void> {
    if (!(await this.trips.hasHubAccess(actorId, hubId))) throw tmsError("HUB_ACCESS_DENIED");
  }
}
