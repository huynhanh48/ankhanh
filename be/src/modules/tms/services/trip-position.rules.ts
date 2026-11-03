import type { TripStatus } from "@prisma/client";
import { haversineMeters, isValidCoordinate, type Coordinates } from "../../../shared/utils/geo.js";

/**
 * Driver GPS rules, shared by the HTTP layer and the tests.
 *
 * The driver page decides when to send (see `fe/src/pages/tms/loading/utils/gps.ts`); these
 * constants are the server-side floor, so a modified or buggy client cannot flood the API,
 * store a duplicate, or move a trip backwards in time.
 */

/** Minimum distance between two accepted samples. */
export const MIN_SEND_DISTANCE_M = 50;
/** Minimum time between two accepted samples. The browser is free to deliver fixes faster. */
export const MIN_SEND_INTERVAL_MS = 15_000;
/** A sample older than this is refused: the driver app must send fresh fixes. */
export const MAX_POSITION_AGE_MS = 120_000;
/** Clock tolerance for a device that runs slightly ahead of the server. */
export const MAX_FUTURE_SKEW_MS = 30_000;
/** History sampling: at most one stored row per minute … */
export const HISTORY_MIN_INTERVAL_MS = 60_000;
/** … or as soon as the vehicle moved this far from the last stored row. */
export const HISTORY_MIN_DISTANCE_M = 1_000;
/** The dispatcher screen shows "Mất tín hiệu" after this silence. */
export const SIGNAL_LOST_AFTER_MS = 60_000;
/**
 * A truck that has not reported a new position for this long reads as "Đang dừng" while its
 * session stays alive. It mirrors SIGNAL_LOST_AFTER_MS, so a parked truck with a live heartbeat
 * reads "Đang dừng" and one that went quiet reads "Mất tín hiệu" — never a confusing gap.
 */
export const MOVING_WINDOW_MS = 60_000;
/** The driver page pings this often when nothing else was sent, so the session reads as alive. */
export const HEARTBEAT_INTERVAL_MS = 45_000;
/** Trips that may receive positions: the truck is loading, on the road or unloading. */
export const ACTIVE_TRIP_STATUSES: TripStatus[] = ["LOADING", "DEPARTED", "ARRIVED"];

export const isActiveTripStatus = (status: TripStatus): boolean => ACTIVE_TRIP_STATUSES.includes(status);

export type PositionSample = {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
  speedKph?: number | null;
  headingDeg?: number | null;
  recordedAt: Date;
};

export type LastAcceptedPosition = Coordinates & { recordedAt: Date };

export type PositionRejectCode =
  | "INVALID_COORDINATES"
  | "INVALID_RECORDED_AT"
  | "POSITION_CLOCK_SKEW"
  | "POSITION_STALE"
  | "POSITION_OUT_OF_ORDER";

export type PositionDecision =
  | { outcome: "ACCEPT"; distanceM: number; elapsedMs: number }
  | { outcome: "IGNORE"; reason: "DUPLICATE_POSITION" | "NO_SIGNIFICANT_MOVE" | "TOO_SOON"; distanceM: number; elapsedMs: number }
  | { outcome: "REJECT"; code: PositionRejectCode; message: string };

/** Optional telemetry is dropped instead of rejecting an otherwise usable fix. */
const optionalMetric = (value: number | null | undefined, max: number): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? value : null;

export const sanitizeSample = (sample: PositionSample) => ({
  accuracyM: optionalMetric(sample.accuracyM, 20_000),
  speedKph: optionalMetric(sample.speedKph, 400),
  headingDeg: optionalMetric(sample.headingDeg, 360),
});

/**
 * Decides what to do with one incoming fix.
 * Rejections are client errors (bad data); ignores are successful no-ops (duplicate, parked,
 * too soon), so the driver app can keep a steady cadence without filling the history.
 */
export const evaluatePosition = (
  sample: PositionSample,
  last: LastAcceptedPosition | null,
  now: Date = new Date(),
): PositionDecision => {
  if (!isValidCoordinate(sample.latitude, "latitude") || !isValidCoordinate(sample.longitude, "longitude")) {
    return { outcome: "REJECT", code: "INVALID_COORDINATES", message: "Position coordinates are outside the valid range" };
  }
  if (sample.latitude === 0 && sample.longitude === 0) {
    return { outcome: "REJECT", code: "INVALID_COORDINATES", message: "Position coordinates are outside the valid range" };
  }
  const recordedAtMs = sample.recordedAt.getTime();
  if (!Number.isFinite(recordedAtMs)) {
    return { outcome: "REJECT", code: "INVALID_RECORDED_AT", message: "Position timestamp is invalid" };
  }
  if (recordedAtMs > now.getTime() + MAX_FUTURE_SKEW_MS) {
    return { outcome: "REJECT", code: "POSITION_CLOCK_SKEW", message: "Position timestamp is ahead of the server clock" };
  }
  if (recordedAtMs < now.getTime() - MAX_POSITION_AGE_MS) {
    return { outcome: "REJECT", code: "POSITION_STALE", message: "Position timestamp is too old to be useful" };
  }
  if (!last) return { outcome: "ACCEPT", distanceM: 0, elapsedMs: 0 };

  const elapsedMs = recordedAtMs - last.recordedAt.getTime();
  // Strictly older would move the truck backwards; the very same instant is a retry of a fix we
  // already accepted, so it is ignored instead of rejected.
  if (elapsedMs < 0) {
    return { outcome: "REJECT", code: "POSITION_OUT_OF_ORDER", message: "Position is older than the last accepted one" };
  }
  if (elapsedMs === 0) {
    return { outcome: "IGNORE", reason: "DUPLICATE_POSITION", distanceM: haversineMeters(last, sample), elapsedMs };
  }
  const distanceM = haversineMeters(last, sample);
  if (distanceM < MIN_SEND_DISTANCE_M) {
    return {
      outcome: "IGNORE",
      reason: elapsedMs < MIN_SEND_INTERVAL_MS ? "DUPLICATE_POSITION" : "NO_SIGNIFICANT_MOVE",
      distanceM,
      elapsedMs,
    };
  }
  if (elapsedMs < MIN_SEND_INTERVAL_MS) return { outcome: "IGNORE", reason: "TOO_SOON", distanceM, elapsedMs };
  return { outcome: "ACCEPT", distanceM, elapsedMs };
};

/** Selective PostgreSQL history: the first fix, then one row per minute or per kilometre. */
export const shouldStoreHistory = (
  decision: { distanceM: number; elapsedMs: number },
  sample: PositionSample,
  lastStored: (Coordinates & { recordedAt: Date }) | null,
): boolean => {
  if (!lastStored) return true;
  if (sample.recordedAt.getTime() - lastStored.recordedAt.getTime() >= HISTORY_MIN_INTERVAL_MS) return true;
  return haversineMeters(lastStored, sample) >= HISTORY_MIN_DISTANCE_M;
};

/** The dispatcher screen is showing live data only while a fix arrived recently. */
export const isSignalLost = (lastSeenAt: Date | null | undefined, now: Date = new Date()): boolean =>
  !lastSeenAt || now.getTime() - lastSeenAt.getTime() > SIGNAL_LOST_AFTER_MS;

/** One state per vehicle on the fleet monitoring screen; the Backend is the only source of it. */
export type FleetVehicleState = "NO_POSITION" | "MOVING" | "STOPPED" | "SIGNAL_LOST";

/**
 * Classifies a monitored trip from server times only:
 * - any request from an active sharing session refreshes `lastContactAt` (a parked truck keeps pinging),
 * - only accepted fixes move the truck, so `movedAt` is the last real movement,
 * - silence past SIGNAL_LOST_AFTER_MS wins over everything else.
 */
export const evaluateFleetState = (
  contact: { lastContactAt: Date | null; movedAt: Date | null; hasPosition: boolean },
  now: Date = new Date(),
): FleetVehicleState => {
  if (!contact.hasPosition) return "NO_POSITION";
  if (isSignalLost(contact.lastContactAt, now)) return "SIGNAL_LOST";
  if (contact.movedAt && now.getTime() - contact.movedAt.getTime() <= MOVING_WINDOW_MS) return "MOVING";
  return "STOPPED";
};
