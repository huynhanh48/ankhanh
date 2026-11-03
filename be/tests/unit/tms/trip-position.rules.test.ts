import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  evaluateFleetState,
  evaluatePosition,
  isActiveTripStatus,
  isSignalLost,
  MIN_SEND_DISTANCE_M,
  MIN_SEND_INTERVAL_MS,
  sanitizeSample,
  shouldStoreHistory,
  SIGNAL_LOST_AFTER_MS,
} from "../../../src/modules/tms/services/trip-position.rules.js";

const now = new Date("2026-10-29T10:00:00.000Z");
const at = (secondsAgo: number) => new Date(now.getTime() - secondsAgo * 1_000);
const sample = (overrides: Partial<Parameters<typeof evaluatePosition>[0]> = {}) => ({
  latitude: 10.7769,
  longitude: 106.7009,
  recordedAt: now,
  ...overrides,
});
/** ~111 m north of the base point. */
const movedNorth = (metres: number) => 10.7769 + metres / 111_320;

const last = { latitude: 10.7769, longitude: 106.7009, recordedAt: at(60) };

describe("evaluatePosition", () => {
  it("accepts the first fix of a trip", () => {
    expect(evaluatePosition(sample(), null, now)).toMatchObject({ outcome: "ACCEPT" });
  });

  it("accepts a fix that moved further than the minimum distance", () => {
    const decision = evaluatePosition(sample({ latitude: movedNorth(MIN_SEND_DISTANCE_M + 20) }), last, now);
    expect(decision.outcome).toBe("ACCEPT");
    expect(decision.outcome === "ACCEPT" ? Math.round(decision.distanceM) : 0).toBeGreaterThan(MIN_SEND_DISTANCE_M);
  });

  it("rejects coordinates outside the valid range", () => {
    expect(evaluatePosition(sample({ latitude: 91 }), null, now)).toMatchObject({ outcome: "REJECT", code: "INVALID_COORDINATES" });
    expect(evaluatePosition(sample({ longitude: 181 }), null, now)).toMatchObject({ outcome: "REJECT", code: "INVALID_COORDINATES" });
    expect(evaluatePosition(sample({ latitude: Number.NaN }), null, now)).toMatchObject({ outcome: "REJECT", code: "INVALID_COORDINATES" });
  });

  it("rejects the null island placeholder", () => {
    expect(evaluatePosition(sample({ latitude: 0, longitude: 0 }), null, now)).toMatchObject({ outcome: "REJECT", code: "INVALID_COORDINATES" });
  });

  it("rejects a fix older than the accepted age window", () => {
    expect(evaluatePosition(sample({ recordedAt: at(300) }), null, now)).toMatchObject({ outcome: "REJECT", code: "POSITION_STALE" });
  });

  it("rejects a fix from a device clock that runs ahead", () => {
    expect(evaluatePosition(sample({ recordedAt: new Date(now.getTime() + 120_000) }), null, now)).toMatchObject({
      outcome: "REJECT",
      code: "POSITION_CLOCK_SKEW",
    });
  });

  it("rejects a fix older than the last accepted timestamp instead of moving the trip back", () => {
    expect(evaluatePosition(sample({ recordedAt: at(120) }), last, now)).toMatchObject({ outcome: "REJECT", code: "POSITION_OUT_OF_ORDER" });
  });

  it("treats a retry of the accepted instant as a duplicate", () => {
    expect(evaluatePosition(sample({ recordedAt: last.recordedAt }), last, now)).toMatchObject({ outcome: "IGNORE", reason: "DUPLICATE_POSITION" });
  });

  it("ignores a repeated position as a duplicate", () => {
    // 5 seconds after the last accepted fix: still inside the minimum interval and barely moved.
    const decision = evaluatePosition(sample({ recordedAt: at(55), latitude: movedNorth(3) }), last, now);
    expect(decision).toMatchObject({ outcome: "IGNORE", reason: "DUPLICATE_POSITION" });
  });

  it("ignores a parked vehicle once the interval has passed", () => {
    expect(evaluatePosition(sample({ recordedAt: at(5), latitude: movedNorth(3) }), { ...last, recordedAt: at(MIN_SEND_INTERVAL_MS / 1_000 + 20) }, now)).toMatchObject({
      outcome: "IGNORE",
      reason: "NO_SIGNIFICANT_MOVE",
    });
  });

  it("ignores a moved fix that arrives sooner than the minimum interval", () => {
    expect(evaluatePosition(sample({ recordedAt: at(55), latitude: movedNorth(MIN_SEND_DISTANCE_M + 10) }), last, now)).toMatchObject({
      outcome: "IGNORE",
      reason: "TOO_SOON",
    });
  });
});

describe("sanitizeSample", () => {
  it("keeps valid optional metrics", () => {
    expect(sanitizeSample(sample({ accuracyM: 12.5, speedKph: 60, headingDeg: 180 }))).toEqual({ accuracyM: 12.5, speedKph: 60, headingDeg: 180 });
  });

  it("drops impossible metrics instead of rejecting the fix", () => {
    expect(sanitizeSample(sample({ accuracyM: -1, speedKph: 0, headingDeg: 400 }))).toEqual({ accuracyM: null, speedKph: 0, headingDeg: null });
  });
});

describe("shouldStoreHistory", () => {
  const decision = { distanceM: 60, elapsedMs: 20_000 };
  const stored = { latitude: 10.7769, longitude: 106.7009, recordedAt: at(60) };

  it("always stores the first sample", () => {
    expect(shouldStoreHistory(decision, sample(), null)).toBe(true);
  });

  it("skips samples inside the sampling window", () => {
    expect(shouldStoreHistory(decision, sample({ recordedAt: at(10), latitude: movedNorth(60) }), { ...stored, recordedAt: at(30) })).toBe(false);
  });

  it("stores after the sampling interval", () => {
    expect(shouldStoreHistory(decision, sample({ recordedAt: at(10) }), { ...stored, recordedAt: at(120) })).toBe(true);
  });

  it("stores after the sampling distance", () => {
    expect(shouldStoreHistory(decision, sample({ recordedAt: at(10), latitude: movedNorth(1_200) }), { ...stored, recordedAt: at(30) })).toBe(true);
  });
});

describe("trip activity and signal", () => {
  it("only lets loading, departed or arrived trips report positions", () => {
    expect(isActiveTripStatus("LOADING")).toBe(true);
    expect(isActiveTripStatus("DEPARTED")).toBe(true);
    expect(isActiveTripStatus("ARRIVED")).toBe(true);
    expect(isActiveTripStatus("PLANNED")).toBe(false);
    expect(isActiveTripStatus("CLOSED")).toBe(false);
    expect(isActiveTripStatus("CANCELLED")).toBe(false);
  });

  it("flags a silent signal after the threshold", () => {
    expect(isSignalLost(null, now)).toBe(true);
    expect(isSignalLost(new Date(now.getTime() - SIGNAL_LOST_AFTER_MS - 1), now)).toBe(true);
    expect(isSignalLost(new Date(now.getTime() - SIGNAL_LOST_AFTER_MS), now)).toBe(false);
    expect(new Prisma.Decimal(1).greaterThan(0)).toBe(true);
  });
});

describe("evaluateFleetState", () => {
  const now = new Date("2026-10-29T10:00:00.000Z");
  const contact = (overrides: Partial<Parameters<typeof evaluateFleetState>[0]> = {}) => ({
    hasPosition: true,
    lastContactAt: new Date(now.getTime() - 5_000),
    movedAt: new Date(now.getTime() - 5_000),
    ...overrides,
  });

  it("reports a truck without any fix as NO_POSITION", () => {
    expect(evaluateFleetState({ hasPosition: false, lastContactAt: null, movedAt: null }, now)).toBe("NO_POSITION");
  });

  it("reports a truck that moved recently as MOVING", () => {
    expect(evaluateFleetState(contact(), now)).toBe("MOVING");
  });

  it("reports a parked truck whose session keeps pinging as STOPPED", () => {
    expect(evaluateFleetState(contact({ movedAt: new Date(now.getTime() - 300_000) }), now)).toBe("STOPPED");
  });

  it("reports silence past the threshold as SIGNAL_LOST even after a movement", () => {
    expect(evaluateFleetState(contact({ lastContactAt: new Date(now.getTime() - SIGNAL_LOST_AFTER_MS - 1) }), now)).toBe("SIGNAL_LOST");
  });
});
