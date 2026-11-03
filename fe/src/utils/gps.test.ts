import { describe, expect, it } from 'vitest';
import {
  describeGeolocationError,
  fleetStateOf,
  GPS_SIGNAL_LOST_AFTER_MS,
  haversineMeters,
  heartbeatSample,
  isSignalLost,
  isValidFix,
  msUntilSignalLost,
  SEND_MIN_DISTANCE_M,
  SEND_MIN_INTERVAL_MS,
  shouldSendFix,
  toGeoFix,
  tripCanSharePosition,
  type GeoFix,
} from './gps';

const base: GeoFix = { latitude: 10.7769, longitude: 106.7009, accuracyM: 12, speedKph: null, headingDeg: null, recordedAt: 1_000_000 };
const at = (msAfter: number, metresNorth = 0): GeoFix => ({
  ...base,
  latitude: base.latitude + metresNorth / 111_320,
  recordedAt: base.recordedAt + msAfter,
});

describe('shouldSendFix', () => {
  it('sends the first fix of a session', () => {
    expect(shouldSendFix(base, null)).toMatchObject({ send: true });
  });

  it('sends when the truck moved far enough after the interval', () => {
    const decision = shouldSendFix(at(SEND_MIN_INTERVAL_MS + 1_000, SEND_MIN_DISTANCE_M + 30), base);
    expect(decision.send).toBe(true);
    expect(decision.send && Math.round(decision.distanceM)).toBeGreaterThan(SEND_MIN_DISTANCE_M);
  });

  it('holds a movement that is still inside the interval', () => {
    const decision = shouldSendFix(at(5_000, SEND_MIN_DISTANCE_M + 30), base);
    expect(decision).toMatchObject({ send: false, reason: 'TOO_SOON' });
  });

  it('drops a parked vehicle after the interval', () => {
    expect(shouldSendFix(at(SEND_MIN_INTERVAL_MS + 5_000, 3), base)).toMatchObject({ send: false, reason: 'NO_SIGNIFICANT_MOVE' });
  });

  it('drops a repeated fix inside the interval', () => {
    expect(shouldSendFix(at(2_000, 2), base)).toMatchObject({ send: false, reason: 'DUPLICATE' });
  });

  it('never sends a fix whose clock ran backwards', () => {
    expect(shouldSendFix(at(-5_000, SEND_MIN_DISTANCE_M + 100), base)).toMatchObject({ send: false, reason: 'DUPLICATE' });
  });

  it('measures real distance between two points', () => {
    expect(Math.round(haversineMeters(base, at(0, 100)))).toBeGreaterThanOrEqual(99);
    expect(Math.round(haversineMeters(base, at(0, 100)))).toBeLessThanOrEqual(101);
  });
});

describe('fix validation and conversion', () => {
  it('accepts a normal Vietnam coordinate and rejects impossible ones', () => {
    expect(isValidFix(base)).toBe(true);
    expect(isValidFix({ ...base, latitude: 91 })).toBe(false);
    expect(isValidFix({ ...base, longitude: -181 })).toBe(false);
    expect(isValidFix({ ...base, latitude: 0, longitude: 0 })).toBe(false);
    expect(isValidFix({ ...base, latitude: Number.NaN })).toBe(false);
  });

  it('converts browser speed from m/s to km/h and keeps the accuracy', () => {
    const fix = toGeoFix(
      { coords: { latitude: 10.5, longitude: 106.5, accuracy: 12.3456, speed: 10, heading: 90, altitude: null, altitudeAccuracy: null, toJSON: () => ({}) } } as unknown as GeolocationPosition,
      4_242,
    );
    expect(fix).toMatchObject({ speedKph: 36, headingDeg: 90, recordedAt: 4_242 });
    expect(fix.accuracyM).toBeCloseTo(12.35, 2);
  });

  it('keeps the browser fix timestamp and falls back for a bogus one', () => {
    const withTimestamp = (timestamp: number) =>
      toGeoFix(
        { coords: { latitude: 10.5, longitude: 106.5, accuracy: 10, speed: null, heading: null, altitude: null, altitudeAccuracy: null, toJSON: () => ({}) }, timestamp } as unknown as GeolocationPosition,
        7_000,
      );
    expect(withTimestamp(5_000).recordedAt).toBe(5_000);
    // A fix stamped in the future would be refused by the Backend, so the page clock is used.
    expect(withTimestamp(9_999_999).recordedAt).toBe(7_000);
    expect(withTimestamp(0).recordedAt).toBe(7_000);
  });

  it('reports missing speed and heading as null instead of NaN', () => {
    const fix = toGeoFix(
      { coords: { latitude: 10.5, longitude: 106.5, accuracy: 10, speed: null, heading: Number.NaN, altitude: null, altitudeAccuracy: null, toJSON: () => ({}) } } as unknown as GeolocationPosition,
    );
    expect(fix.speedKph).toBeNull();
    expect(fix.headingDeg).toBeNull();
  });
});

describe('signal and consent helpers', () => {
  it('flags the signal as lost after the threshold', () => {
    expect(isSignalLost(null, 1_000)).toBe(true);
    expect(isSignalLost(1_000, 1_000 + GPS_SIGNAL_LOST_AFTER_MS)).toBe(false);
    expect(isSignalLost(1_000, 1_001 + GPS_SIGNAL_LOST_AFTER_MS)).toBe(true);
  });

  it('keeps the full threshold after a fresh coordinate', () => {
    expect(msUntilSignalLost(1_000, 1_000)).toBe(GPS_SIGNAL_LOST_AFTER_MS);
    expect(msUntilSignalLost(1_000, 1_000 + 30_000)).toBe(30_000);
  });

  it('fires immediately when the last coordinate is already stale', () => {
    expect(msUntilSignalLost(1_000, 1_000 + GPS_SIGNAL_LOST_AFTER_MS + 1)).toBe(0);
    expect(msUntilSignalLost(null, 1_000)).toBe(GPS_SIGNAL_LOST_AFTER_MS);
  });

  it('only shares while the trip is on the road', () => {
    expect(tripCanSharePosition('LOADING')).toBe(true);
    expect(tripCanSharePosition('DEPARTED')).toBe(true);
    expect(tripCanSharePosition('ARRIVED')).toBe(true);
    expect(tripCanSharePosition('PLANNED')).toBe(false);
    expect(tripCanSharePosition('CLOSED')).toBe(false);
  });

  it('stamps a heartbeat with the current time and keeps the last known point', () => {
    expect(heartbeatSample(base, 2_000_000)).toMatchObject({
      latitude: base.latitude,
      longitude: base.longitude,
      accuracyM: base.accuracyM,
      recordedAt: 2_000_000,
    });
  });

  it('keeps the button available while the trip status is unknown', () => {
    // Screens that only know the trip left the loading state must still let the driver
    // start sharing; the backend rejects the request when the trip cannot share.
    expect(tripCanSharePosition(undefined)).toBe(true);
  });

  it('explains blocked permissions in Vietnamese', () => {
    const denied = { code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: '' } as GeolocationPositionError;
    expect(describeGeolocationError(denied)).toContain('chặn quyền vị trí');
  });
});

describe('fleetStateOf', () => {
  const now = Date.parse('2026-10-29T10:00:00.000Z');
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();

  it('never reports a state without a position', () => {
    expect(fleetStateOf({ hasPosition: false }, now)).toBe('NO_POSITION');
  });

  it('reports a truck that moved recently as MOVING', () => {
    expect(fleetStateOf({ hasPosition: true, recordedAt: at(5_000), lastContactAt: at(5_000) }, now)).toBe('MOVING');
  });

  it('reports a parked truck with a live heartbeat as STOPPED', () => {
    expect(fleetStateOf({ hasPosition: true, recordedAt: at(600_000), lastContactAt: at(5_000) }, now)).toBe('STOPPED');
  });

  it('reports silence past the threshold as SIGNAL_LOST', () => {
    expect(fleetStateOf({ hasPosition: true, recordedAt: at(5_000), lastContactAt: at(61_000) }, now)).toBe('SIGNAL_LOST');
  });
});
