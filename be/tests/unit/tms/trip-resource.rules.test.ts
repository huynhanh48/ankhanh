import { describe, expect, it } from "vitest";
import {
  candidateWindow,
  conflictOf,
  currentHubFromTrips,
  isOverdue,
  evaluateAssignment,
  evaluateResource,
  tripWindow,
  windowsOverlap,
  type ResourceTrip,
} from "../../../src/modules/tms/services/trip-resource.rules.js";

const hubA = "hub-a";
const hubB = "hub-b";
const hubC = "hub-c";
const now = new Date("2026-10-30T08:00:00.000Z");
const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000);

/** C01: the trip that already owns the truck. */
const c01 = (overrides: Partial<ResourceTrip> = {}): ResourceTrip => ({
  tripId: "trip-c01",
  tripNumber: "C01",
  status: "DEPARTED",
  originHubId: hubA,
  destinationHubId: hubB,
  plannedDepartureAt: at(0),
  departedAt: at(0),
  arrivedAt: null,
  closedAt: null,
  estimatedMinutes: 120,
  resourceState: "READY",
  ...overrides,
});

const vehicleInput = (trips: ResourceTrip[], mode: "READY" | "WAITING", window = { from: at(4), to: at(6) }) => ({
  kind: "VEHICLE" as const,
  active: true,
  trips,
  window,
  mode,
  originHubId: hubA,
  currentHubId: hubA,
  now,
});

describe("trip window", () => {
  it("uses the real times when the trip already ran", () => {
    const window = tripWindow(c01({ status: "ARRIVED", arrivedAt: at(2) }), now);
    expect(window.from.toISOString()).toBe(at(0).toISOString());
    expect(window.to.toISOString()).toBe(at(2).toISOString());
  });

  it("falls back to the plan plus the route estimate", () => {
    const window = tripWindow(c01({ status: "PLANNED", departedAt: null, arrivedAt: null }), now);
    expect(window.to.toISOString()).toBe(at(2).toISOString());
  });

  it("reserves a whole day when nothing says how long the trip holds the truck", () => {
    const window = tripWindow(c01({ status: "PLANNED", departedAt: null, arrivedAt: null, estimatedMinutes: null, plannedDepartureAt: at(1) }), now);
    expect((window.to.getTime() - window.from.getTime()) / 60_000).toBe(12 * 60);
  });

  it("keeps the real end of a trip that should have finished, instead of sliding it forward", () => {
    // Departed 2 hours ago with a 60 minute estimate: the end stays in the past, it is not "now + 60".
    const late = c01({ status: "DEPARTED", departedAt: at(-2), plannedDepartureAt: at(-2), estimatedMinutes: 60 });
    const window = tripWindow(late, now);

    expect(window.to.toISOString()).toBe(at(-1).toISOString());
    expect(isOverdue(late, now)).toBe(true);
    expect(conflictOf(late, now).overdue).toBe(true);
  });

  it("never calls a trip overdue while it is still inside its planned window", () => {
    const running = c01({ status: "DEPARTED", departedAt: at(-1), estimatedMinutes: 300 });
    expect(isOverdue(running, now)).toBe(false);
    expect(conflictOf(running, now).overdue).toBe(false);
    // A closed trip is finished, never overdue.
    expect(isOverdue(c01({ status: "CLOSED", closedAt: at(2) }), now)).toBe(false);
  });

  it("detects overlapping windows only when they really share time", () => {
    expect(windowsOverlap({ from: at(0), to: at(2) }, { from: at(1), to: at(3) })).toBe(true);
    expect(windowsOverlap({ from: at(0), to: at(2) }, { from: at(2), to: at(3) })).toBe(false);
  });
});

describe("resource availability", () => {
  it("refuses a truck that is still driving trip C01 in READY mode", () => {
    const evaluation = evaluateResource(vehicleInput([c01()], "READY", { from: at(1), to: at(3) }));

    expect(evaluation.state).toBe("BUSY");
    expect(evaluation.code).toBe("VEHICLE_BUSY");
    expect(evaluation.blockingTrip?.tripNumber).toBe("C01");
    expect(evaluateAssignment({ vehicle: evaluation, driver: null }).ok).toBe(false);
  });

  it("refuses a driver that is still driving trip C01 in READY mode", () => {
    const evaluation = evaluateResource({ ...vehicleInput([c01()], "READY", { from: at(1), to: at(3) }), kind: "DRIVER" });

    expect(evaluation.state).toBe("BUSY");
    expect(evaluation.code).toBe("DRIVER_BUSY");
  });

  it("plans C02 while the truck is busy when the windows do not overlap", () => {
    const evaluation = evaluateResource(vehicleInput([c01()], "WAITING", { from: at(4), to: at(6) }));

    expect(evaluation.state).toBe("WAITING");
    expect(evaluation.code).toBeNull();
    expect(evaluation.blockingTrip?.tripNumber).toBe("C01");
    expect(evaluateAssignment({ vehicle: evaluation, driver: null })).toMatchObject({ ok: true, state: "WAITING" });
  });

  it("refuses two overlapping commitments even in the waiting mode", () => {
    const evaluation = evaluateResource(vehicleInput([c01({ status: "PLANNED", departedAt: null })], "WAITING", { from: at(1), to: at(3) }));

    expect(evaluation.state).toBe("SCHEDULE_CONFLICT");
    expect(evaluation.code).toBe("SCHEDULE_CONFLICT");
    expect(evaluateAssignment({ vehicle: evaluation, driver: null }).ok).toBe(false);
  });

  it("frees the truck as soon as the earlier trip is closed", () => {
    const closed = c01({ status: "CLOSED", closedAt: at(2), arrivedAt: at(2) });
    const evaluation = evaluateResource(vehicleInput([closed], "READY", { from: at(4), to: at(6) }));

    expect(evaluation.state).toBe("AVAILABLE");
    expect(evaluateAssignment({ vehicle: evaluation, driver: null })).toMatchObject({ ok: true, state: "READY" });
  });

  it("refuses a truck that is at another hub in READY mode but queues it with a warning in WAITING mode", () => {
    const parkedAtC = { ...vehicleInput([], "READY"), currentHubId: hubC };

    const ready = evaluateResource(parkedAtC);
    expect(ready.state).toBe("WRONG_HUB");
    expect(ready.code).toBe("VEHICLE_WRONG_HUB");

    const waiting = evaluateResource({ ...parkedAtC, mode: "WAITING" });
    expect(waiting.state).toBe("AVAILABLE");
    expect(waiting.wrongHub).toBe(true);
  });

  it("refuses an inactive truck and an inactive driver (maintenance)", () => {
    expect(evaluateResource({ ...vehicleInput([], "READY"), active: false })).toMatchObject({ state: "INACTIVE", code: "VEHICLE_INACTIVE" });
    expect(evaluateResource({ ...vehicleInput([], "READY"), kind: "DRIVER", active: false })).toMatchObject({ state: "INACTIVE", code: "DRIVER_INACTIVE" });
  });

  it("stops reserving the schedule once an unfinished trip is past its end", () => {
    const stale = c01({ status: "DEPARTED", departedAt: at(-2), plannedDepartureAt: at(-2), estimatedMinutes: 60 });
    // READY is still refused: the truck is physically on that trip until someone closes it.
    expect(evaluateResource(vehicleInput([stale], "READY", { from: at(1), to: at(3) }))).toMatchObject({ state: "BUSY", code: "VEHICLE_BUSY" });
    // WAITING for a later slot is allowed because the old window is over, not stretched forward.
    expect(evaluateResource(vehicleInput([stale], "WAITING", { from: at(1), to: at(3) }))).toMatchObject({ state: "WAITING", code: null });
  });

  it("never reports the trip itself as a conflict", () => {
    const evaluation = evaluateResource({ ...vehicleInput([c01()], "READY"), excludeTripId: "trip-c01" });
    expect(evaluation.state).toBe("AVAILABLE");
  });
});

describe("candidate window", () => {
  it("queues a waiting trip right after the commitment that owns the resource", () => {
    const window = candidateWindow({ mode: "WAITING", plannedDepartureAt: null, estimatedMinutes: 60 }, [c01()], now);
    expect(window.from.toISOString()).toBe(at(2).toISOString());
    expect(window.to.toISOString()).toBe(at(3).toISOString());
  });

  it("starts a ready trip now when no time was given", () => {
    const window = candidateWindow({ mode: "READY", plannedDepartureAt: null, estimatedMinutes: 30 }, [], now);
    expect(window.from.toISOString()).toBe(now.toISOString());
  });

  it("honours the planned time when the operator set one", () => {
    const window = candidateWindow({ mode: "WAITING", plannedDepartureAt: at(5), estimatedMinutes: 45 }, [c01()], now);
    expect(window.from.toISOString()).toBe(at(5).toISOString());
    expect(window.to.toISOString()).toBe(at(5.75).toISOString());
  });
});

describe("current hub of a vehicle", () => {
  it("is the destination of the latest trip that already arrived", () => {
    expect(currentHubFromTrips([
      { destinationHubId: hubB, status: "CLOSED", arrivedAt: at(-4), closedAt: at(-3) },
      { destinationHubId: hubC, status: "ARRIVED", arrivedAt: at(-1), closedAt: null },
    ])).toBe(hubC);
  });

  it("is unknown for a truck that never finished a trip", () => {
    expect(currentHubFromTrips([{ destinationHubId: hubB, status: "DEPARTED", arrivedAt: null, closedAt: null }])).toBeNull();
  });
});
