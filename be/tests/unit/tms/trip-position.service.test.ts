import { describe, expect, it, vi } from "vitest";
import { createTripPositionCache, type LatestTripPosition, type TripPositionCache } from "../../../src/shared/cache/trip-position.cache.js";
import { AppError } from "../../../src/shared/errors/app-error.js";
import { TripPositionService } from "../../../src/modules/tms/services/trip-position.service.js";

const tripId = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";
const hubA = "8b50d842-6ebf-499a-8df8-a6e0e8cede0b";
const hubB = "743f4c96-c0b5-4073-b34f-ff1c1feece96";
const actorId = "user-driver";
const context = { actorId };

const trip = { id: tripId, status: "DEPARTED", originHubId: hubA, destinationHubId: hubB };

type BuildOptions = {
  /** Trip context returned by the repository; null simulates a trip that does not exist. */
  trip?: unknown;
  hubAccess?: boolean;
  driverUserId?: string | null;
  hubIds?: string[];
  monitoredTrips?: unknown[];
  driverTrips?: unknown[];
  storedLatest?: unknown[];
  /** Trucks of the hub scope that are not running; they must still appear in the fleet list. */
  parkedVehicles?: unknown[];
  storedByVehicle?: unknown[];
};

const build = async (options: BuildOptions = {}) => {
  const cache: TripPositionCache = await createTripPositionCache();
  const published: LatestTripPosition[] = [];
  const contacts: Array<{ tripId: string; lastContactAt: string }> = [];
  const context = {
    ...trip,
    driver: options.driverUserId === undefined ? null : { id: "driver-1", fullName: "Nguyen Van A", userId: options.driverUserId },
  };
  const positions = {
    findLastStored: vi.fn().mockResolvedValue(null),
    findLatest: vi.fn().mockResolvedValue(null),
    insertSample: vi.fn().mockResolvedValue({ id: "row-1" }),
    listHistory: vi.fn().mockResolvedValue([]),
    findPositionContext: vi.fn().mockResolvedValue(options.trip === undefined ? context : options.trip),
    findDriverIdByUserId: vi.fn().mockResolvedValue({ id: "driver-1" }),
    findFirstDriver: vi.fn().mockResolvedValue({ id: "driver-1" }),
    isUserAdminOrOperator: vi.fn().mockResolvedValue(false),
    listUserHubIds: vi.fn().mockResolvedValue(options.hubIds ?? [hubA]),
    listMonitoredTrips: vi.fn().mockResolvedValue(options.monitoredTrips ?? []),
    listDriverTrips: vi.fn().mockResolvedValue(options.driverTrips ?? []),
    latestStoredByTrip: vi.fn().mockResolvedValue(options.storedLatest ?? []),
    // No parked truck by default: the fleet list is driven by the monitored trips.
    listVehiclesInScope: vi.fn().mockResolvedValue(options.parkedVehicles ?? []),
    latestStoredByVehicle: vi.fn().mockResolvedValue(options.storedByVehicle ?? []),
  };
  const trips = {
    findTransferContext: vi.fn().mockResolvedValue(options.trip === undefined ? context : options.trip),
    hasHubAccess: vi.fn().mockResolvedValue(options.hubAccess ?? true),
  };
  const audit = { record: vi.fn() };
  const service = new TripPositionService(
    positions as never,
    trips as never,
    cache,
    {
      publish: (position) => published.push(position),
      publishContact: (id, lastContactAt) => contacts.push({ tripId: id, lastContactAt }),
    },
    audit as never,
  );
  return { service, cache, positions, trips, audit, published, contacts };
};

const monitoredTrip = (overrides: Record<string, unknown> = {}) => ({
  id: tripId,
  tripNumber: "TRP-1",
  status: "DEPARTED",
  plannedDepartureAt: null,
  departedAt: null,
  vehicle: { id: "vehicle-1", plateNumber: "29A-12345", ownership: "COMPANY" },
  driver: { id: "driver-1", code: "DRV-1", fullName: "Nguyen Van A", user: { email: "driver@ankhanh.vn" } },
  route: { id: "route-1", code: "R1", name: "Route 1" },
  originHub: { id: hubA, code: "HUB-A", name: "Hub A" },
  destinationHub: { id: hubB, code: "HUB-B", name: "Hub B" },
  ...overrides,
});

const fix = (overrides: Record<string, unknown> = {}) => ({
  latitude: 10.7769,
  longitude: 106.7009,
  recordedAt: new Date().toISOString(),
  sessionId: "session-1",
  ...overrides,
});

const startSession = async (service: TripPositionService) => {
  const started = await service.startSharing(tripId, context);
  return started.sessionId;
};

const codeOf = (error: unknown): string | undefined => (error instanceof AppError ? error.code : undefined);

describe("TripPositionService sharing session", () => {
  it("starts sharing for an active trip and audits the consent", async () => {
    const { service, audit } = await build();
    const session = await service.startSharing(tripId, context);
    expect(session.sessionId).toBeTruthy();
    expect(session.trip).toMatchObject({ id: tripId, status: "DEPARTED" });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TRIP_POSITION_SHARING_STARTED", entityId: tripId }));
  });

  it("refuses a trip that is not active yet", async () => {
    const { service } = await build({ trip: { ...trip, status: "PLANNED" } });
    await expect(service.startSharing(tripId, context)).rejects.toMatchObject({ code: "TRIP_NOT_ACTIVE" });
  });

  it("refuses an operator without hub scope when the trip has no linked driver", async () => {
    const { service } = await build({ hubAccess: false });
    await expect(service.startSharing(tripId, context)).rejects.toMatchObject({ code: "DRIVER_NOT_ASSIGNED" });
  });

  it("only lets the assigned driver account share when the driver profile is linked", async () => {
    const assigned = await build({ driverUserId: "driver-user", hubAccess: false });
    await expect(assigned.service.startSharing(tripId, { actorId: "someone-else" })).rejects.toMatchObject({ code: "DRIVER_NOT_ASSIGNED" });
    await expect(assigned.service.startSharing(tripId, { actorId: "driver-user" })).resolves.toMatchObject({ trip: { id: tripId } });
  });

  it("reports an unknown trip", async () => {
    const { service } = await build({ trip: null });
    await expect(service.startSharing(tripId, context)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses a position until the driver opts in", async () => {
    const { service, published, positions } = await build();
    await expect(service.recordPosition(tripId, fix(), context)).rejects.toMatchObject({ code: "POSITION_SHARING_INACTIVE" });
    expect(published).toHaveLength(0);
    expect(positions.insertSample).not.toHaveBeenCalled();
  });

  it("keeps a session stopped by the driver stopped, so nothing resumes on its own", async () => {
    const { service, audit, positions } = await build();
    const sessionId = await startSession(service);
    await service.stopSharing(tripId, context);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "TRIP_POSITION_SHARING_STOPPED" }));

    await expect(service.recordPosition(tripId, fix({ sessionId }), context)).rejects.toMatchObject({ code: "POSITION_SHARING_INACTIVE" });
    expect(positions.insertSample).not.toHaveBeenCalled();

    const restarted = await service.startSharing(tripId, context);
    expect(restarted.sessionId).not.toBe(sessionId);
  });

  it("rejects a position that carries another session id", async () => {
    const { service } = await build();
    await startSession(service);
    await expect(service.recordPosition(tripId, fix({ sessionId: "11111111-2222-3333-4444-555555555555" }), context)).rejects.toMatchObject({
      code: "POSITION_SHARING_INACTIVE",
    });
  });
});

describe("TripPositionService write rules", () => {
  it("accepts, stores and publishes a fresh fix", async () => {
    const { service, positions, published, cache } = await build();
    const sessionId = await startSession(service);
    const result = await service.recordPosition(tripId, fix({ sessionId, accuracyM: 12 }), context);

    expect(result).toMatchObject({ accepted: true, historyStored: true });
    expect(positions.insertSample).toHaveBeenCalledTimes(1);
    expect(published).toHaveLength(1);
    expect(published[0]).toMatchObject({ tripId, latitude: 10.7769, accuracyM: 12, sharedById: actorId });
    expect(await cache.getLatest(tripId)).toMatchObject({ tripId, latitude: 10.7769 });
  });

  it("ignores a duplicate without writing or broadcasting", async () => {
    const { service, positions, published } = await build();
    const sessionId = await startSession(service);
    const first = await service.recordPosition(tripId, fix({ sessionId }), context);
    expect(first.accepted).toBe(true);
    positions.insertSample.mockClear();

    const duplicate = await service.recordPosition(tripId, fix({ sessionId }), context);
    expect(duplicate).toMatchObject({ accepted: false, reason: "DUPLICATE_POSITION" });
    expect(positions.insertSample).not.toHaveBeenCalled();
    expect(published).toHaveLength(1);
  });

  it("refuses a fix older than the last accepted one", async () => {
    const { service } = await build();
    const sessionId = await startSession(service);
    await service.recordPosition(tripId, fix({ sessionId }), context);
    await expect(service.recordPosition(tripId, fix({ sessionId, recordedAt: new Date(Date.now() - 20_000).toISOString() }), context)).rejects.toMatchObject({
      code: "POSITION_OUT_OF_ORDER",
    });
  });

  it("refuses stale, future and impossible coordinates", async () => {
    const { service } = await build();
    const sessionId = await startSession(service);
    await expect(service.recordPosition(tripId, fix({ sessionId, recordedAt: new Date(Date.now() - 600_000).toISOString() }), context)).rejects.toMatchObject({
      code: "POSITION_STALE",
    });
    await expect(service.recordPosition(tripId, fix({ sessionId, recordedAt: new Date(Date.now() + 600_000).toISOString() }), context)).rejects.toMatchObject({
      code: "POSITION_CLOCK_SKEW",
    });
    await expect(service.recordPosition(tripId, fix({ sessionId, latitude: -120 }), context)).rejects.toMatchObject({ code: "INVALID_COORDINATES" });
  });

  it("stores history only once per sampling window", async () => {
    const { service, positions } = await build();
    const sessionId = await startSession(service);
    positions.findLastStored.mockResolvedValue({ latitude: 10.7769, longitude: 106.7009, recordedAt: new Date() });

    const result = await service.recordPosition(
      tripId,
      fix({ sessionId, latitude: 10.7775, recordedAt: new Date(Date.now() + 16_000).toISOString() }),
      context,
    );

    expect(result).toMatchObject({ accepted: true, historyStored: false });
    expect(positions.insertSample).not.toHaveBeenCalled();
  });

  it("serialises concurrent fixes for one trip and never moves the trip backwards", async () => {
    const { service, positions, published, cache } = await build();
    const sessionId = await startSession(service);
    const newer = new Date(Date.now() + 20_000).toISOString();
    const older = new Date(Date.now() + 19_000).toISOString();
    let resolveInsert: (value: unknown) => void = () => undefined;
    positions.insertSample.mockImplementation(() => new Promise((resolve) => { resolveInsert = resolve; }));

    const first = service.recordPosition(tripId, fix({ sessionId, latitude: 10.78, recordedAt: newer }), context);
    const second = service.recordPosition(tripId, fix({ sessionId, latitude: 10.79, recordedAt: older }), context);
    await vi.waitFor(() => expect(positions.insertSample).toHaveBeenCalledTimes(1));
    resolveInsert({ id: "row-1" });

    const [newerResult, olderResult] = await Promise.all([first.catch((error) => error), second.catch((error) => error)]);

    expect(newerResult).toMatchObject({ accepted: true });
    expect(codeOf(olderResult)).toBe("POSITION_OUT_OF_ORDER");
    expect(published).toHaveLength(1);
    expect(await cache.getLatest(tripId)).toMatchObject({ latitude: 10.78 });
  });

  it("falls back to the stored history when the cache is cold", async () => {
    const { service, positions } = await build();
    const sessionId = await startSession(service);
    positions.findLastStored.mockResolvedValue({ latitude: 10.7769, longitude: 106.7009, recordedAt: new Date(Date.now() - 1_000) });

    await expect(service.recordPosition(tripId, fix({ sessionId, recordedAt: new Date(Date.now() - 5_000).toISOString() }), context)).rejects.toMatchObject({
      code: "POSITION_OUT_OF_ORDER",
    });
  });
});

describe("TripPositionService reads", () => {
  it("returns the live position with a healthy signal", async () => {
    const { service } = await build();
    const sessionId = await startSession(service);
    await service.recordPosition(tripId, fix({ sessionId }), context);

    await expect(service.getLatest(tripId, actorId)).resolves.toMatchObject({ tripId, signalLost: false, position: { latitude: 10.7769 } });
  });

  it("marks a silent trip as out of signal", async () => {
    const { service } = await build();
    const cache = (service as unknown as { cache: TripPositionCache }).cache;
    await cache.putLatest({
      tripId, latitude: 1, longitude: 1, accuracyM: null, speedKph: null, headingDeg: null,
      recordedAt: new Date(Date.now() - 600_000).toISOString(), receivedAt: new Date(Date.now() - 120_000).toISOString(),
      lastContactAt: new Date(Date.now() - 120_000).toISOString(),
      sharedById: actorId, sessionId: "session-1",
    });

    await expect(service.getLatest(tripId, actorId)).resolves.toMatchObject({ signalLost: true });
  });

  it("reads history inside the hub scope only", async () => {
    const { service, positions } = await build({ hubAccess: false });
    await expect(service.listHistory(tripId, { limit: 200 }, actorId)).rejects.toMatchObject({ code: "HUB_ACCESS_DENIED" });
    expect(positions.listHistory).not.toHaveBeenCalled();
  });
});

describe("TripPositionService fleet monitoring", () => {
  it("shows nothing when the operator has no hub in scope", async () => {
    const { service, positions } = await build({ hubIds: [] });
    await expect(service.listFleet({}, actorId)).resolves.toMatchObject({ items: [], total: 0 });
    expect(positions.listMonitoredTrips).not.toHaveBeenCalled();
  });

  it("marks a truck without any fix as NO_POSITION and never invents coordinates", async () => {
    const { service } = await build({ monitoredTrips: [monitoredTrip()] });
    const result = await service.listFleet({}, actorId);
    expect(result.items[0]).toMatchObject({ tripId, state: "NO_POSITION", position: null });
  });

  it("reads the newest fix from Redis and calls it MOVING", async () => {
    const { service, cache } = await build({ monitoredTrips: [monitoredTrip()] });
    const now = new Date();
    await cache.putLatest({
      tripId, latitude: 10.7, longitude: 106.7, accuracyM: 8, speedKph: 42, headingDeg: 90,
      recordedAt: now.toISOString(), receivedAt: now.toISOString(), lastContactAt: now.toISOString(),
      sharedById: actorId, sessionId: "session-1",
    });

    const result = await service.listFleet({}, actorId);

    expect(result.items[0]).toMatchObject({ state: "MOVING", position: { latitude: 10.7, speedKph: 42 } });
    expect(result.items[0]?.vehicle?.plateNumber).toBe("29A-12345");
  });

  it("keeps a parked truck with a live heartbeat as STOPPED", async () => {
    const { service, cache } = await build({ monitoredTrips: [monitoredTrip()] });
    const now = new Date();
    await cache.putLatest({
      tripId, latitude: 10.7, longitude: 106.7, accuracyM: 8, speedKph: 0, headingDeg: null,
      recordedAt: new Date(now.getTime() - 300_000).toISOString(),
      receivedAt: new Date(now.getTime() - 300_000).toISOString(),
      lastContactAt: now.toISOString(),
      sharedById: actorId, sessionId: "session-1",
    });

    await expect(service.listFleet({}, actorId)).resolves.toMatchObject({ items: [{ state: "STOPPED" }] });
  });

  it("reports SIGNAL_LOST from the last contact, not from the last movement", async () => {
    const { service, cache } = await build({ monitoredTrips: [monitoredTrip()] });
    await cache.putLatest({
      tripId, latitude: 10.7, longitude: 106.7, accuracyM: 8, speedKph: 0, headingDeg: null,
      recordedAt: new Date(Date.now() - 600_000).toISOString(),
      receivedAt: new Date(Date.now() - 600_000).toISOString(),
      lastContactAt: new Date(Date.now() - 300_000).toISOString(),
      sharedById: actorId, sessionId: "session-1",
    });

    await expect(service.listFleet({}, actorId)).resolves.toMatchObject({ items: [{ state: "SIGNAL_LOST" }] });
  });

  it("falls back to the stored history when Redis is cold", async () => {
    const now = new Date();
    const { service, positions } = await build({
      monitoredTrips: [monitoredTrip()],
      storedLatest: [{
        tripId, latitude: 10.6, longitude: 106.6, accuracyM: null, speedKph: null, headingDeg: null,
        recordedAt: now, receivedAt: now, sharedById: null,
      }],
    });

    const result = await service.listFleet({}, actorId);

    expect(positions.latestStoredByTrip).toHaveBeenCalledWith([tripId]);
    expect(result.items[0]).toMatchObject({ state: "MOVING", position: { latitude: 10.6 } });
  });

  it("filters by vehicle/trip text and by state", async () => {
    const { service, cache } = await build({
      monitoredTrips: [monitoredTrip(), monitoredTrip({ id: "trip-2", tripNumber: "TRP-2", vehicle: { id: "vehicle-2", plateNumber: "51C-999", ownership: "EXTERNAL" } })],
    });
    const now = new Date();
    await cache.putLatest({
      tripId, latitude: 10.7, longitude: 106.7, accuracyM: null, speedKph: 30, headingDeg: null,
      recordedAt: now.toISOString(), receivedAt: now.toISOString(), lastContactAt: now.toISOString(),
      sharedById: actorId, sessionId: "session-1",
    });

    await expect(service.listFleet({ search: "51c" }, actorId)).resolves.toMatchObject({ total: 1, items: [{ tripId: "trip-2", state: "NO_POSITION" }] });
    await expect(service.listFleet({ state: "MOVING" }, actorId)).resolves.toMatchObject({ total: 1, items: [{ tripId }] });
    await expect(service.listFleet({ state: "NO_POSITION" }, actorId)).resolves.toMatchObject({ total: 1 });
  });
});

describe("TripPositionService driver trips", () => {
  it("refuses an account without a driver profile", async () => {
    const { service, positions } = await build();
    positions.findDriverIdByUserId.mockResolvedValue(null);
    await expect(service.listMyTrips(actorId)).rejects.toMatchObject({ code: "DRIVER_PROFILE_MISSING" });
  });

  it("lists the assigned trips with the sharing allowance", async () => {
    const { service } = await build({
      driverTrips: [monitoredTrip({ status: "DEPARTED" }), monitoredTrip({ id: "trip-2", tripNumber: "TRP-2", status: "PLANNED" })],
    });

    const result = await service.listMyTrips(actorId);

    expect(result.driverId).toBe("driver-1");
    expect(result.items.map((item) => item.canSharePosition)).toEqual([true, false]);
    expect(result.items[0]).toMatchObject({ tripNumber: "TRP-1", vehicle: { plateNumber: "29A-12345" } });
  });
});

describe("TripPositionService heartbeat", () => {
  it("refreshes liveness on an ignored duplicate without storing or broadcasting", async () => {
    const { service, positions, published, contacts, cache } = await build();
    const sessionId = await startSession(service);
    await service.recordPosition(tripId, fix({ sessionId }), context);
    const first = await cache.getLatest(tripId);
    positions.insertSample.mockClear();

    const heartbeat = await service.recordPosition(tripId, fix({ sessionId }), context);

    expect(heartbeat).toMatchObject({ accepted: false, reason: "DUPLICATE_POSITION" });
    expect(positions.insertSample).not.toHaveBeenCalled();
    expect(published).toHaveLength(1);
    // The dispatcher still learns the session is alive, without a new position to draw.
    expect(contacts).toHaveLength(1);
    expect(contacts[0]?.tripId).toBe(tripId);
    const after = await cache.getLatest(tripId);
    expect(new Date(after!.lastContactAt).getTime()).toBeGreaterThanOrEqual(new Date(first!.lastContactAt).getTime());
    await expect(service.getLatest(tripId, actorId)).resolves.toMatchObject({ state: "MOVING", signalLost: false });
  });

  it("keeps a truck of the hub in the list even when no trip is running", async () => {
    const { service } = await build({
      parkedVehicles: [{ id: "vehicle-1", plateNumber: "29A-12345", ownership: "COMPANY", currentHub: { id: hubA, code: "HUB-A", name: "Kho A" } }],
      storedByVehicle: [{ vehicleId: "vehicle-1", latitude: 10.7, longitude: 106.7, accuracyM: null, speedKph: null, headingDeg: null, recordedAt: new Date("2026-10-30T06:00:00Z"), receivedAt: new Date("2026-10-30T06:00:01Z"), sharedById: null }],
    });

    const fleet = await service.listFleet({}, actorId);

    expect(fleet.items).toHaveLength(1);
    expect(fleet.items[0]).toMatchObject({
      tripId: null,
      tripNumber: null,
      vehicle: { plateNumber: "29A-12345" },
      currentHub: { code: "HUB-A" },
      state: "SIGNAL_LOST",
    });
    // The stored fix is history, so the marker stays where the truck was last seen.
    expect(fleet.items[0]?.position?.latitude).toBe(10.7);
  });

  it("never lists a parked truck twice when it also has a monitored trip", async () => {
    const { service } = await build({
      monitoredTrips: [monitoredTrip()],
      parkedVehicles: [{ id: "vehicle-1", plateNumber: "29A-12345", ownership: "COMPANY", currentHub: null }],
    });

    const fleet = await service.listFleet({}, actorId);

    expect(fleet.items).toHaveLength(1);
    expect(fleet.items[0]?.tripNumber).toBe("TRP-1");
  });
});
