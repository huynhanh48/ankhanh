import { randomUUID } from "node:crypto";
import type { AuditService } from "../../audit/services/audit.service.js";
import type { LatestTripPosition, SharingSession, TripPositionCache } from "../../../shared/cache/trip-position.cache.js";
import { SHARING_SESSION_TTL_SECONDS } from "../../../shared/cache/trip-position.cache.js";
import { TmsRepository } from "../repositories/tms.repository.js";
import { TripPositionRepository } from "../repositories/trip-position.repository.js";
import { tmsError } from "../tms.errors.js";
import type { TripPositionHistoryQuery, TripPositionInput } from "../dtos/trip-position.dto.js";
import {
  evaluateFleetState,
  evaluatePosition,
  isActiveTripStatus,
  isSignalLost,
  sanitizeSample,
  shouldStoreHistory,
  SIGNAL_LOST_AFTER_MS,
  type FleetVehicleState,
  type LastAcceptedPosition,
  type PositionSample,
} from "./trip-position.rules.js";

export type PositionContext = { actorId: string; ipAddress?: string | null; userAgent?: string | null };

/** Fan-out port: the Socket.IO gateway in production, a recorder in tests. */
export interface TripPositionPublisher {
  publish(position: LatestTripPosition, scope: { originHubId: string; destinationHubId: string }): void;
  /** Liveness only: a parked truck keeps its last spot, it does not move on the map. */
  publishContact(tripId: string, lastContactAt: string, scope: { originHubId: string; destinationHubId: string }): void;
}

/** Turns a stored history row into the same shape the fleet map expects from the cache. */
const fallbackPosition = (
  tripId: string,
  row: { latitude: unknown; longitude: unknown; accuracyM: unknown; speedKph: unknown; headingDeg: unknown; recordedAt: Date; receivedAt: Date },
) => ({
  tripId,
  latitude: Number(row.latitude),
  longitude: Number(row.longitude),
  accuracyM: row.accuracyM === null || row.accuracyM === undefined ? null : Number(row.accuracyM),
  speedKph: row.speedKph === null || row.speedKph === undefined ? null : Number(row.speedKph),
  headingDeg: row.headingDeg === null || row.headingDeg === undefined ? null : Number(row.headingDeg),
  recordedAt: row.recordedAt.toISOString(),
  receivedAt: row.receivedAt.toISOString(),
  // A cold cache has no liveness information: fall back to when the sample reached the server.
  lastContactAt: row.receivedAt.toISOString(),
  sharedById: null,
  sessionId: "",
});

const toLastAccepted = (position: { latitude: unknown; longitude: unknown; recordedAt: Date } | null): LastAcceptedPosition | null =>
  position ? { latitude: Number(position.latitude), longitude: Number(position.longitude), recordedAt: position.recordedAt } : null;

const toCachedLastAccepted = (position: LatestTripPosition | null): LastAcceptedPosition | null =>
  position ? { latitude: position.latitude, longitude: position.longitude, recordedAt: new Date(position.recordedAt) } : null;

const serializePosition = (position: {
  latitude: unknown; longitude: unknown; recordedAt: Date; receivedAt: Date;
  accuracyM?: unknown; speedKph?: unknown; headingDeg?: unknown; sharedById?: string | null;
}, tripId: string) => ({
  tripId,
  latitude: Number(position.latitude),
  longitude: Number(position.longitude),
  accuracyM: position.accuracyM === null || position.accuracyM === undefined ? null : Number(position.accuracyM),
  speedKph: position.speedKph === null || position.speedKph === undefined ? null : Number(position.speedKph),
  headingDeg: position.headingDeg === null || position.headingDeg === undefined ? null : Number(position.headingDeg),
  recordedAt: position.recordedAt.toISOString(),
  receivedAt: position.receivedAt.toISOString(),
  sharedById: position.sharedById ?? null,
});

/**
 * Driver position sharing for one trip.
 *
 * Writes happen only while the driver keeps an ACTIVE sharing session (explicit consent) on an
 * active trip, inside the driver's hub scope. Requests for the same trip are serialized so two
 * concurrent fixes cannot both pass the "newer than the last one" check, and the cache refuses to
 * move a trip backwards in time.
 */
export class TripPositionService {
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly positions: TripPositionRepository,
    private readonly trips: TmsRepository,
    private readonly cache: TripPositionCache,
    private readonly publisher: TripPositionPublisher,
    private readonly audit: AuditService,
  ) {}

  /** Driver opts in: the consent flag that allows storing positions for this trip. */
  async startSharing(tripId: string, context: PositionContext) {
    const trip = await this.assertSharingAccess(tripId, context.actorId);
    if (!isActiveTripStatus(trip.status)) throw tmsError("TRIP_NOT_ACTIVE");
    const startedAt = new Date();
    const session: SharingSession = {
      sessionId: randomUUID(),
      tripId,
      actorId: context.actorId,
      startedAt: startedAt.toISOString(),
      status: "ACTIVE",
    };
    await this.cache.putSession(session);
    await this.audit.record({
      actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent,
      action: "TRIP_POSITION_SHARING_STARTED", entityType: "trip", entityId: tripId,
      metadata: { sessionId: session.sessionId },
    });
    return {
      sessionId: session.sessionId,
      startedAt: session.startedAt,
      expiresAt: new Date(startedAt.getTime() + SHARING_SESSION_TTL_SECONDS * 1_000).toISOString(),
      trip: { id: trip.id, status: trip.status, originHubId: trip.originHubId, destinationHubId: trip.destinationHubId },
    };
  }

  /**
   * Driver stops on purpose. The session stays STOPPED, so a stale tab (or a reloaded page) cannot
   * resume sharing on its own — only a new explicit start does.
   */
  async stopSharing(tripId: string, context: PositionContext) {
    await this.assertSharingAccess(tripId, context.actorId);
    const existing = await this.cache.getSession(tripId);
    const stoppedAt = new Date();
    const session: SharingSession = {
      sessionId: existing?.sessionId ?? randomUUID(),
      tripId,
      actorId: context.actorId,
      startedAt: existing?.startedAt ?? stoppedAt.toISOString(),
      status: "STOPPED",
    };
    await this.cache.putSession(session);
    await this.audit.record({
      actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent,
      action: "TRIP_POSITION_SHARING_STOPPED", entityType: "trip", entityId: tripId,
      metadata: { sessionId: session.sessionId },
    });
    return { stopped: true, stoppedAt: stoppedAt.toISOString() };
  }

  async recordPosition(tripId: string, input: TripPositionInput, context: PositionContext) {
    const trip = await this.assertSharingAccess(tripId, context.actorId);
    if (!isActiveTripStatus(trip.status)) throw tmsError("TRIP_NOT_ACTIVE");

    return this.withTripLock(tripId, async () => {
      const session = await this.cache.getSession(tripId);
      if (!session || session.status !== "ACTIVE" || session.sessionId !== input.sessionId || session.actorId !== context.actorId) {
        throw tmsError("POSITION_SHARING_INACTIVE");
      }
      const last = toCachedLastAccepted(await this.cache.getLatest(tripId)) ?? toLastAccepted(await this.positions.findLastStored(tripId));
      const sample: PositionSample = { ...input, recordedAt: new Date(input.recordedAt) };
      const decision = evaluatePosition(sample, last);
      if (decision.outcome === "REJECT") throw tmsError(decision.code);
      const scope = { originHubId: trip.originHubId, destinationHubId: trip.destinationHubId };
      if (decision.outcome === "IGNORE") {
        // A parked truck or a heartbeat still proves the sharing session is alive, so the fleet
        // screen reads "Đang dừng" instead of "Mất tín hiệu" — no position and no history change.
        const contactAt = new Date().toISOString();
        await this.cache.touchLatest(tripId, contactAt);
        // The fleet screen recomputes "Đang dừng" from this contact without moving the marker.
        this.publisher.publishContact(tripId, contactAt, scope);
        return {
          accepted: false as const,
          reason: decision.reason,
          distanceM: Math.round(decision.distanceM),
          historyStored: false,
          lastContactAt: contactAt,
        };
      }

      const metrics = sanitizeSample(sample);
      const receivedAt = new Date();
      const payload: LatestTripPosition = {
        tripId,
        latitude: sample.latitude,
        longitude: sample.longitude,
        accuracyM: metrics.accuracyM,
        speedKph: metrics.speedKph,
        headingDeg: metrics.headingDeg,
        recordedAt: sample.recordedAt.toISOString(),
        receivedAt: receivedAt.toISOString(),
        lastContactAt: receivedAt.toISOString(),
        sharedById: context.actorId,
        sessionId: session.sessionId,
      };
      const lastStored = toLastAccepted(await this.positions.findLastStored(tripId));
      const historyStored = shouldStoreHistory(decision, sample, lastStored)
        ? (await this.positions.insertSample(tripId, context.actorId, { ...sample, ...metrics })) !== null
        : false;

      await this.cache.putLatest(payload);
      this.publisher.publish(payload, scope);
      return {
        accepted: true as const,
        position: payload,
        distanceM: Math.round(decision.distanceM),
        historyStored,
      };
    });
  }

  /** Latest known position for the dispatcher map, plus whether the signal is still alive. */
  async getLatest(tripId: string, actorId: string) {
    const trip = await this.assertTripAccess(tripId, actorId);
    const cached = await this.cache.getLatest(tripId);
    const stored = cached ? null : await this.positions.findLatest(tripId);
    const position = cached
      ? { ...cached, lastContactAt: cached.lastContactAt ?? cached.receivedAt }
      : stored
        ? { ...serializePosition(stored, tripId), lastContactAt: null }
        : null;
    return {
      tripId,
      tripStatus: trip.status,
      position,
      state: evaluateFleetState({
        hasPosition: Boolean(position),
        lastContactAt: position ? new Date(position.lastContactAt ?? position.receivedAt) : null,
        movedAt: position ? new Date(position.recordedAt) : null,
      }),
      signalLost: isSignalLost(position ? new Date(position.lastContactAt ?? position.receivedAt) : null),
      signalLostAfterMs: SIGNAL_LOST_AFTER_MS,
    };
  }

  /**
   * Every vehicle the operator may monitor, with the newest position the Backend knows about.
   * Redis answers for trucks that shared recently; the stored history covers a cold cache, and
   * Redis is used without reloading from the database when the cache is warm.
   */
  async listFleet(filters: { search?: string; state?: FleetVehicleState }, actorId: string) {
    const hubIds = await this.positions.listUserHubIds(actorId);
    if (!hubIds.length) return { items: [], total: 0, generatedAt: new Date().toISOString() };

    const trips = await this.positions.listMonitoredTrips(hubIds);
    const cached = await Promise.all(trips.map((trip) => this.cache.getLatest(trip.id)));
    const missing = trips.filter((_trip, index) => !cached[index]).map((trip) => trip.id);
    const stored = await this.positions.latestStoredByTrip(missing);
    const storedByTrip = new Map(stored.map((row) => [row.tripId, row]));

    // Trucks of the hub scope that are not running: they stay in the list with their last known fix,
    // otherwise the monitoring screen would go blank whenever no trip is active.
    const parkedVehicles = await this.positions.listVehiclesInScope(hubIds);
    const runningVehicleIds = new Set(trips.map((trip) => trip.vehicle?.id).filter((id): id is string => Boolean(id)));
    const parked = parkedVehicles.filter((vehicle) => !runningVehicleIds.has(vehicle.id));
    const storedByVehicle = new Map(
      (await this.positions.latestStoredByVehicle(parked.map((vehicle) => vehicle.id))).map((row) => [row.vehicleId, row]),
    );

    const now = new Date();
    const search = filters.search?.trim().toLowerCase();
    const items = trips.flatMap((trip, index) => {
      const cachedPosition = cached[index];
      const storedPosition = storedByTrip.get(trip.id);
      const position = cachedPosition ?? (storedPosition ? fallbackPosition(trip.id, storedPosition) : null);
      const lastContactAt = position ? new Date(position.lastContactAt ?? position.receivedAt) : null;
      const state = evaluateFleetState({
        hasPosition: Boolean(position),
        lastContactAt,
        movedAt: position ? new Date(position.recordedAt) : null,
      }, now);
      const item = {
        tripId: trip.id,
        tripNumber: trip.tripNumber,
        tripStatus: trip.status,
        vehicle: trip.vehicle,
        driver: trip.driver
          ? { id: trip.driver.id, code: trip.driver.code, fullName: trip.driver.fullName, accountEmail: trip.driver.user?.email ?? null }
          : null,
        route: trip.route,
        originHub: trip.originHub,
        destinationHub: trip.destinationHub,
        plannedDepartureAt: trip.plannedDepartureAt,
        departedAt: trip.departedAt,
        position,
        state,
        lastContactAt: lastContactAt?.toISOString() ?? null,
        signalLostAfterMs: SIGNAL_LOST_AFTER_MS,
      };
      if (filters.state && state !== filters.state) return [];
      if (search) {
        const haystack = [trip.tripNumber, trip.vehicle?.plateNumber, trip.driver?.fullName, trip.route?.code]
          .filter((value): value is string => Boolean(value))
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return [];
      }
      return [item];
    });

    const parkedItems = parked.flatMap((vehicle) => {
      const stored = storedByVehicle.get(vehicle.id);
      const position = stored
        ? {
            ...fallbackPosition("", stored),
            // The last fix of a truck that is not running is history, not a live position.
            tripId: "",
          }
        : null;
      const lastContactAt = position ? new Date(position.lastContactAt ?? position.receivedAt) : null;
      const state = evaluateFleetState(
        { hasPosition: Boolean(position), lastContactAt, movedAt: position ? new Date(position.recordedAt) : null },
        now,
      );
      const item = {
        tripId: null,
        tripNumber: null,
        tripStatus: null,
        vehicle: { id: vehicle.id, plateNumber: vehicle.plateNumber, ownership: vehicle.ownership },
        driver: null,
        route: null,
        originHub: null,
        destinationHub: null,
        currentHub: vehicle.currentHub,
        plannedDepartureAt: null,
        departedAt: null,
        position,
        state,
        lastContactAt: lastContactAt?.toISOString() ?? null,
        signalLostAfterMs: SIGNAL_LOST_AFTER_MS,
      };
      if (filters.state && state !== filters.state) return [];
      if (search) {
        const haystack = [vehicle.plateNumber, vehicle.currentHub?.name, vehicle.currentHub?.code]
          .filter((value): value is string => Boolean(value))
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return [];
      }
      return [item];
    });

    return { items: [...items, ...parkedItems], total: items.length + parkedItems.length, generatedAt: now.toISOString() };
  }

  /** Trips of the signed-in driver, for the mobile "Chuyến xe của tôi" screen. */
  async listMyTrips(actorId: string) {
    let driver = await this.positions.findDriverIdByUserId(actorId);
    let isAdminViewing = false;
    if (!driver) {
      const isElevated = await this.positions.isUserAdminOrOperator(actorId);
      if (isElevated) {
        driver = await this.positions.findFirstDriver();
        isAdminViewing = true;
      }
    }
    if (!driver) throw tmsError("DRIVER_PROFILE_MISSING");
    const trips = await this.positions.listDriverTrips(driver.id);
    const cached = await Promise.all(trips.map((trip) => this.cache.getLatest(trip.id)));
    const items = trips.map((trip, index) => ({
      tripId: trip.id,
      tripNumber: trip.tripNumber,
      tripStatus: trip.status,
      plannedDepartureAt: trip.plannedDepartureAt,
      departedAt: trip.departedAt,
      vehicle: trip.vehicle,
      route: trip.route,
      originHub: trip.originHub,
      destinationHub: trip.destinationHub,
      canSharePosition: isActiveTripStatus(trip.status),
      position: cached[index] ?? null,
    }));
    return { driverId: driver.id, items, total: items.length, isAdminViewing };
  }

  async listHistory(tripId: string, query: TripPositionHistoryQuery, actorId: string) {
    await this.assertTripAccess(tripId, actorId);
    const items = await this.positions.listHistory(tripId, {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.limit,
    });
    return { tripId, limit: query.limit, items: items.map((row) => serializePosition(row, tripId)) };
  }

  /** Hubs whose trucks the operator may watch; an empty list means the fleet map stays empty. */
  async fleetScope(userId: string): Promise<string[]> {
    return this.positions.listUserHubIds(userId);
  }

  /** Hub scope of the live stream: the dispatcher must reach one end of the trip. */
  async canViewTrip(tripId: string, userId: string): Promise<boolean> {
    const trip = await this.trips.findTransferContext(tripId);
    if (!trip) return false;
    return this.hasHubScope(userId, trip);
  }

  /** Reads of one trip: hub scope, same rule as every other trip endpoint. */
  private async assertTripAccess(tripId: string, actorId: string) {
    const trip = await this.positions.findPositionContext(tripId);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    if (!(await this.hasHubScope(actorId, trip))) throw tmsError("HUB_ACCESS_DENIED");
    return trip;
  }

  /**
   * Writes of one trip (start/stop sharing and the fixes themselves).
   * The linked account of the assigned driver is the only one allowed to share that trip; when the
   * driver profile is not linked to any account yet, the hub scope of the operator still applies.
   */
  private async assertSharingAccess(tripId: string, actorId: string) {
    const trip = await this.positions.findPositionContext(tripId);
    if (!trip) throw tmsError("TRIP_NOT_FOUND");
    const driverUserId = trip.driver?.userId ?? null;
    if (driverUserId) {
      if (driverUserId !== actorId) {
        const isElevated = await this.positions.isUserAdminOrOperator(actorId);
        if (!isElevated) throw tmsError("DRIVER_NOT_ASSIGNED");
      }
      return trip;
    }
    if (!(await this.hasHubScope(actorId, trip))) throw tmsError("DRIVER_NOT_ASSIGNED");
    return trip;
  }

  private hasHubScope(actorId: string, trip: { originHubId: string; destinationHubId: string }) {
    return Promise.all([
      this.trips.hasHubAccess(actorId, trip.originHubId),
      this.trips.hasHubAccess(actorId, trip.destinationHubId),
    ]).then(([origin, destination]) => origin || destination);
  }

  /** One queue per trip: fixes are applied in arrival order, never in parallel. */
  private withTripLock<T>(tripId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(tripId) ?? Promise.resolve();
    const next = previous.then(work, work);
    const tail = next.catch(() => undefined);
    this.locks.set(tripId, tail);
    void tail.then(() => {
      if (this.locks.get(tripId) === tail) this.locks.delete(tripId);
    });
    return next;
  }
}
