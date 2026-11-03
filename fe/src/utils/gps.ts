/**
 * Driver GPS rules for the loading/trip page.
 *
 * Battery first: one `watchPosition` with `enableHighAccuracy: false`, a fix is sent only when the
 * truck moved at least 50 m *and* at least 15 s passed, and the watcher is stopped while the page
 * is hidden. The browser chooses its own GPS cadence — 15 s is our floor, never an assumption.
 */
export const SEND_MIN_DISTANCE_M = 50;
export const SEND_MIN_INTERVAL_MS = 15_000;
/** The dispatch map shows "Mất tín hiệu" after this silence (mirrors the Backend constant). */
export const GPS_SIGNAL_LOST_AFTER_MS = 60_000;
/**
 * While sharing, the page pings this often when no fix was sent, so a parked truck still proves
 * its session is alive and the fleet screen shows "Đang dừng" instead of "Mất tín hiệu".
 * It must stay comfortably below GPS_SIGNAL_LOST_AFTER_MS, otherwise a parked truck would blink
 * to "Mất tín hiệu" between two pings.
 */
export const HEARTBEAT_INTERVAL_MS = 45_000;

/** Low accuracy keeps the radio duty cycle low; the truck does not need metre-level precision. */
export const WATCH_OPTIONS: PositionOptions = { enableHighAccuracy: false, maximumAge: 0, timeout: 20_000 };
/** A one-shot fix when the page becomes visible again: accept a recent cached reading. */
export const ONE_SHOT_OPTIONS: PositionOptions = { enableHighAccuracy: false, maximumAge: 15_000, timeout: 15_000 };

export type GeoFix = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  speedKph: number | null;
  headingDeg: number | null;
  /** Device clock in epoch milliseconds; the server rejects stale, future or older stamps. */
  recordedAt: number;
};

export type SendDecision =
  | { send: true; distanceM: number; elapsedMs: number }
  | { send: false; reason: "DUPLICATE" | "NO_SIGNIFICANT_MOVE" | "TOO_SOON"; distanceM: number; elapsedMs: number };

const EARTH_RADIUS_M = 6_371_000;
const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

export const haversineMeters = (from: GeoFix, to: GeoFix): number => {
  const deltaLat = toRadians(to.latitude - from.latitude);
  const deltaLng = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
};

const round = (value: number, scale: number): number => Math.round(value * scale) / scale;

/** A fix the Backend will not refuse: finite, in range, and not the (0, 0) placeholder. */
export const isValidFix = (fix: GeoFix): boolean =>
  Number.isFinite(fix.latitude) &&
  Number.isFinite(fix.longitude) &&
  fix.latitude >= -90 &&
  fix.latitude <= 90 &&
  fix.longitude >= -180 &&
  fix.longitude <= 180 &&
  !(fix.latitude === 0 && fix.longitude === 0);

/**
 * The timestamp the Backend deduplicates on: the moment the browser acquired the fix, not the
 * moment the page handled it. A cached or bogus timestamp falls back to the current clock, so two
 * fixes delivered in the same tick never look like the same instant.
 */
const resolveRecordedAt = (timestamp: number, fallback?: number): number => {
  const now = fallback ?? Date.now();
  return Number.isFinite(timestamp) && timestamp > 0 && timestamp <= now + 5_000 ? timestamp : now;
};

export const toGeoFix = (position: GeolocationPosition, fallbackRecordedAt?: number): GeoFix => ({
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  accuracyM: Number.isFinite(position.coords.accuracy) ? round(position.coords.accuracy, 100) : null,
  speedKph: typeof position.coords.speed === "number" && Number.isFinite(position.coords.speed) ? round(position.coords.speed * 3.6, 100) : null,
  headingDeg: typeof position.coords.heading === "number" && Number.isFinite(position.coords.heading) ? round(position.coords.heading, 100) : null,
  recordedAt: resolveRecordedAt(position.timestamp, fallbackRecordedAt),
});

/**
 * The truck moved far enough *and* long enough since the last accepted fix.
 * A movement inside the interval is not dropped by the caller: it stays pending and is re-checked
 * against the next fix, so a fast truck never loses its position to the 15 s floor.
 */
export const shouldSendFix = (fix: GeoFix, lastSent: GeoFix | null): SendDecision => {
  if (!lastSent) return { send: true, distanceM: 0, elapsedMs: 0 };
  const elapsedMs = fix.recordedAt - lastSent.recordedAt;
  const distanceM = haversineMeters(lastSent, fix);
  if (elapsedMs <= 0) return { send: false, reason: "DUPLICATE", distanceM, elapsedMs };
  if (distanceM < SEND_MIN_DISTANCE_M) {
    return { send: false, reason: elapsedMs < SEND_MIN_INTERVAL_MS ? "DUPLICATE" : "NO_SIGNIFICANT_MOVE", distanceM, elapsedMs };
  }
  if (elapsedMs < SEND_MIN_INTERVAL_MS) return { send: false, reason: "TOO_SOON", distanceM, elapsedMs };
  return { send: true, distanceM, elapsedMs };
};

export const isSignalLost = (lastSeenAt: number | null | undefined, now: number = Date.now()): boolean =>
  !lastSeenAt || now - lastSeenAt > GPS_SIGNAL_LOST_AFTER_MS;

/**
 * Delay of the single watchdog timer the driver page arms after every coordinate: once it expires
 * without a newer fix, the card must stop claiming a live share and read "Mất tín hiệu", the same
 * threshold the dispatcher screen uses. One timer per event, never a polling interval.
 */
export const msUntilSignalLost = (lastActivityAt: number | null | undefined, now: number = Date.now()): number =>
  Math.max(0, (lastActivityAt ?? now) + GPS_SIGNAL_LOST_AFTER_MS - now);

/** Consent flag per trip: a trip the driver stopped never resumes on its own. */
const consentKey = (tripId: string): string => `ankhanh.gps.consent.${tripId}`;

export const rememberConsent = (tripId: string, state: "active" | "stopped"): void => {
  try {
    window.localStorage.setItem(consentKey(tripId), state);
  } catch {
    // Storage can be blocked (private mode); sharing still works for the current page.
  }
};

export const readConsent = (tripId: string): "active" | "stopped" | null => {
  try {
    const value = window.localStorage.getItem(consentKey(tripId));
    return value === "active" || value === "stopped" ? value : null;
  } catch {
    return null;
  }
};

/**
 * Whether the GPS card may offer sharing for a trip in this status.
 * An unknown status (for example when a screen only learned that the trip left the loading
 * state, but not where it went) keeps the button available: the backend stays the authority
 * and answers with a clear error when the trip cannot share.
 */
/**
 * The keep-alive sample: the last known point with the current clock, so the Backend records a
 * fresh contact for the session without waking the GPS radio or adding a history row.
 */
export const heartbeatSample = (lastKnown: GeoFix, now: number = Date.now()): GeoFix => ({
  ...lastKnown,
  recordedAt: now,
});

export const tripCanSharePosition = (tripStatus?: string): boolean =>
  tripStatus === undefined ||
  tripStatus === "LOADING" ||
  tripStatus === "DEPARTED" ||
  tripStatus === "ARRIVED";

/** Maps a geolocation error to the message shown on the driver page. */
export const describeGeolocationError = (error: GeolocationPositionError): string => {
  if (error.code === error.PERMISSION_DENIED) {
    return 'Trình duyệt đã chặn quyền vị trí. Hãy mở lại quyền truy cập vị trí cho trang này trong cài đặt trình duyệt.';
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return 'Chưa lấy được vị trí GPS. Hãy ra nơi thoáng hoặc kiểm tra GPS của điện thoại.';
  }
  return 'Hết thời gian chờ vị trí GPS. Hệ thống sẽ thử lại.';
};

/**
 * Fleet state as the monitoring screen needs it between two Backend refreshes.
 * The Backend computes the same value for the HTTP payload (trip-position.rules.ts) — these
 * mirrors exist so a Socket.IO push or a ticking clock can update the badge without a request.
 */
export const FLEET_MOVING_WINDOW_MS = 60_000;

export type FleetStateInput = {
  hasPosition: boolean;
  /** Device time of the last accepted fix (the last real movement). */
  recordedAt?: string | null;
  /** Server time of the last request from the sharing session (heartbeat included). */
  lastContactAt?: string | null;
  signalLostAfterMs?: number;
};

export const fleetStateOf = (
  input: FleetStateInput,
  now: number = Date.now(),
): "NO_POSITION" | "MOVING" | "STOPPED" | "SIGNAL_LOST" => {
  if (!input.hasPosition) return "NO_POSITION";
  const lastContactAt = input.lastContactAt ? new Date(input.lastContactAt).getTime() : null;
  const signalLostAfterMs = input.signalLostAfterMs ?? GPS_SIGNAL_LOST_AFTER_MS;
  if (isSignalLost(lastContactAt, now - GPS_SIGNAL_LOST_AFTER_MS + signalLostAfterMs)) return "SIGNAL_LOST";
  const movedAt = input.recordedAt ? new Date(input.recordedAt).getTime() : null;
  if (movedAt !== null && now - movedAt <= FLEET_MOVING_WINDOW_MS) return "MOVING";
  return "STOPPED";
};
