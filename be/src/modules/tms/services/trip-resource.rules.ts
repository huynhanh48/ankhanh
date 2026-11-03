import type { TripStatus } from "@prisma/client";

/**
 * Vehicle/driver availability rules, shared by trip creation, assignment changes, Loading start and
 * departure.
 *
 * One truck and one driver may only run one trip at a time, so every write path evaluates the same
 * pure functions here: the create form, the "waiting" planning mode and the departure guard can
 * never drift apart, and the Frontend never has to guess BUSY/AVAILABLE on its own.
 */

/** A truck is physically working while Loading, on the road, or waiting to be unloaded. */
export const ACTIVE_TRIP_STATUSES: TripStatus[] = ["LOADING", "DEPARTED", "ARRIVED"];
/** Statuses that reserve the resource in the schedule, even before the truck moves. */
export const COMMITTED_TRIP_STATUSES: TripStatus[] = ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"];

export const RESOURCE_MODES = ["READY", "WAITING"] as const;
export type ResourceMode = (typeof RESOURCE_MODES)[number];

/** READY: the resource must be free right now. WAITING: plan ahead behind a busy resource. */
export const DEFAULT_RESOURCE_MODE: ResourceMode = "READY";

/**
 * Reservation length used when neither the route estimate nor the actual times say how long a trip
 * holds its truck. A whole working day is deliberately conservative: an unknown trip must never
 * look free for a second commitment.
 */
export const DEFAULT_TRIP_DURATION_MINUTES = 12 * 60;

export type Window = { from: Date; to: Date };

export type ResourceTrip = {
  tripId: string;
  tripNumber: string;
  status: TripStatus;
  originHubId: string;
  destinationHubId: string;
  plannedDepartureAt: Date | null;
  departedAt: Date | null;
  arrivedAt: Date | null;
  closedAt: Date | null;
  estimatedMinutes: number | null;
  resourceState?: string | null;
};

export type ConflictTrip = {
  tripId: string;
  tripNumber: string;
  status: TripStatus;
  originHubId: string;
  destinationHubId: string;
  resourceState?: string | null;
  window: { from: string; to: string };
  /** A trip that should have finished already: the operator must confirm or close it. */
  overdue: boolean;
};

export const isActiveTripStatus = (status: TripStatus): boolean => ACTIVE_TRIP_STATUSES.includes(status);
export const isCommittedTripStatus = (status: TripStatus): boolean => COMMITTED_TRIP_STATUSES.includes(status);

const addMinutes = (date: Date, minutes: number): Date => new Date(date.getTime() + minutes * 60_000);

/**
 * The period a trip reserves its truck and driver.
 * Real times win over the plan; a route estimate fills the gap; a closed trip reserves nothing
 * beyond the moment it closed.
 */
export const tripWindow = (trip: ResourceTrip, now: Date = new Date()): Window => {
  const start = trip.departedAt ?? trip.plannedDepartureAt ?? trip.closedAt ?? now;
  const estimate = trip.estimatedMinutes ?? DEFAULT_TRIP_DURATION_MINUTES;
  if (trip.arrivedAt) return { from: start, to: trip.arrivedAt };
  if (trip.closedAt) return { from: start, to: trip.closedAt };
  // A trip that has not started yet keeps its planned window; an unknown estimate reserves the day.
  // A trip that should already be over keeps its real end: inventing "now + estimate" would show a
  // finish time that keeps moving and would stretch the reservation over every later plan.
  return { from: start, to: addMinutes(start, estimate) };
};

/** True when the trip is still open past the moment it should have finished. */
export const isOverdue = (trip: ResourceTrip, now: Date = new Date()): boolean => {
  if (trip.status === "CLOSED" || trip.status === "CANCELLED") return false;
  return tripWindow(trip, now).to.getTime() < now.getTime();
};

export const windowsOverlap = (left: Window, right: Window): boolean =>
  left.from.getTime() < right.to.getTime() && right.from.getTime() < left.to.getTime();

export const conflictOf = (trip: ResourceTrip, now: Date = new Date()): ConflictTrip => {
  const window = tripWindow(trip, now);
  return {
    tripId: trip.tripId,
    tripNumber: trip.tripNumber,
    status: trip.status,
    originHubId: trip.originHubId,
    destinationHubId: trip.destinationHubId,
    resourceState: trip.resourceState ?? null,
    window: { from: window.from.toISOString(), to: window.to.toISOString() },
    overdue: isOverdue(trip, now),
  };
};

export type ResourceCode =
  | "VEHICLE_BUSY"
  | "DRIVER_BUSY"
  | "SCHEDULE_CONFLICT"
  | "VEHICLE_WRONG_HUB"
  | "VEHICLE_INACTIVE"
  | "DRIVER_INACTIVE"
  | "RESOURCE_NOT_READY";

/** AVAILABLE and WAITING both allow the write; the other states reject it. */
export type ResourceState = "AVAILABLE" | "WAITING" | "BUSY" | "SCHEDULE_CONFLICT" | "WRONG_HUB" | "INACTIVE";

export type ResourceEvaluation = {
  state: ResourceState;
  /** Error code the API returns when this state rejects the write; null when the write is allowed. */
  code: ResourceCode | null;
  /** Trip that owns the resource now (BUSY/WAITING) or clashes in the schedule. */
  blockingTrip: ConflictTrip | null;
  /** Every clashing commitment, so the operator sees the full picture. */
  conflicts: ConflictTrip[];
  /** Vehicle position known from its latest finished trip; null when the truck has no history. */
  currentHubId: string | null;
  /** True when the truck is known to be at another hub than the loading hub. */
  wrongHub: boolean;
};

export type CandidateWindow = {
  /** Planned loading/departure time; WAITING mode may derive it from the busy trip's end. */
  plannedDepartureAt?: Date | null;
  estimatedMinutes?: number | null;
  mode: ResourceMode;
};

/** Latest end of the commitments that already hold the resource, used to queue a waiting trip. */
const latestCommitmentEnd = (trips: ResourceTrip[], now: Date): Date =>
  trips.reduce((latest, trip) => {
    const end = tripWindow(trip, now).to;
    return end > latest ? end : latest;
  }, now);

/** Reserved period of the trip being planned. WAITING without a time queues right after the busy trip. */
export const candidateWindow = (
  candidate: CandidateWindow,
  commitments: ResourceTrip[],
  now: Date = new Date(),
): Window => {
  const estimate = candidate.estimatedMinutes ?? DEFAULT_TRIP_DURATION_MINUTES;
  if (candidate.plannedDepartureAt) {
    return { from: candidate.plannedDepartureAt, to: addMinutes(candidate.plannedDepartureAt, estimate) };
  }
  const from = candidate.mode === "WAITING"
    ? latestCommitmentEnd(commitments, now)
    : now;
  return { from, to: addMinutes(from, estimate) };
};

export type EvaluationInput = {
  kind: "VEHICLE" | "DRIVER";
  /** Vehicle/driver is active; an inactive truck is in maintenance and cannot be assigned. */
  active: boolean;
  /** Commitments of this vehicle/driver, any status except CANCELLED. */
  trips: ResourceTrip[];
  window: Window;
  mode: ResourceMode;
  /** Trip being re-evaluated (assignment change), never a conflict with itself. */
  excludeTripId?: string;
  /** Loading hub of the trip being planned; only vehicles are checked against it. */
  originHubId?: string;
  /** Where the truck is now, derived from its latest finished trip. */
  currentHubId?: string | null;
  now?: Date;
};

const prefix = (kind: "VEHICLE" | "DRIVER", suffix: string) => `${kind}_${suffix}` as ResourceCode;

/**
 * Evaluates one resource against the commitments that already exist.
 *
 * READY  — busy or clashing means the write is refused, so a "ready" trip never waits on anything.
 * WAITING — a busy resource is exactly what the operator asked for: the trip is created behind the
 *           commitment that owns it, but two overlapping commitments are still refused, because
 *           there would be no queue order to honour.
 */
export const evaluateResource = (input: EvaluationInput): ResourceEvaluation => {
  const now = input.now ?? new Date();
  const empty: ResourceEvaluation = {
    state: "AVAILABLE",
    code: null,
    blockingTrip: null,
    conflicts: [],
    currentHubId: input.currentHubId ?? null,
    wrongHub: false,
  };
  if (!input.active) {
    return { ...empty, state: "INACTIVE", code: prefix(input.kind, "INACTIVE") };
  }

  const others = input.trips.filter(
    (trip) => trip.tripId !== input.excludeTripId && isCommittedTripStatus(trip.status),
  );
  const busy = others.filter((trip) => isActiveTripStatus(trip.status));
  const overlapping = others.filter((trip) => windowsOverlap(tripWindow(trip, now), input.window));
  const wrongHub = input.kind === "VEHICLE"
    && Boolean(input.originHubId)
    && Boolean(input.currentHubId)
    && input.currentHubId !== input.originHubId;

  if (busy.length) {
    // An active trip always wins the resource, and its overlapping commitment is the queue it forms.
    if (input.mode === "READY") {
      return {
        ...empty,
        state: "BUSY",
        code: prefix(input.kind, "BUSY"),
        blockingTrip: conflictOf(busy[0]!, now),
        conflicts: busy.map((trip) => conflictOf(trip, now)),
        wrongHub,
      };
    }
    const clashing = overlapping.filter((trip) => !isActiveTripStatus(trip.status));
    if (clashing.length) {
      return {
        ...empty,
        state: "SCHEDULE_CONFLICT",
        code: "SCHEDULE_CONFLICT",
        blockingTrip: conflictOf(clashing[0]!, now),
        conflicts: overlapping.map((trip) => conflictOf(trip, now)),
        wrongHub,
      };
    }
    return {
      ...empty,
      state: "WAITING",
      code: null,
      blockingTrip: conflictOf(busy[0]!, now),
      conflicts: busy.map((trip) => conflictOf(trip, now)),
      wrongHub,
    };
  }

  if (overlapping.length) {
    const overlappingActive = overlapping.filter((trip) => isActiveTripStatus(trip.status));
    return {
      ...empty,
      state: overlappingActive.length ? "BUSY" : "SCHEDULE_CONFLICT",
      code: overlappingActive.length ? prefix(input.kind, "BUSY") : "SCHEDULE_CONFLICT",
      blockingTrip: conflictOf(overlapping[0]!, now),
      conflicts: overlapping.map((trip) => conflictOf(trip, now)),
      wrongHub,
    };
  }

  if (wrongHub && input.mode === "READY") {
    return { ...empty, state: "WRONG_HUB", code: "VEHICLE_WRONG_HUB", wrongHub: true };
  }

  return { ...empty, state: "AVAILABLE", wrongHub };
};

/** Both resources of a trip, evaluated together; `ok` is what the write path checks. */
export type AssignmentEvaluation = {
  ok: boolean;
  state: "READY" | "WAITING";
  code: ResourceCode | null;
  vehicle: ResourceEvaluation | null;
  driver: ResourceEvaluation | null;
};

export const evaluateAssignment = (input: {
  vehicle: ResourceEvaluation | null;
  driver: ResourceEvaluation | null;
}): AssignmentEvaluation => {
  const failing = [input.vehicle, input.driver].find(
    (evaluation) => evaluation && (evaluation.state === "BUSY" || evaluation.state === "SCHEDULE_CONFLICT" || evaluation.state === "WRONG_HUB" || evaluation.state === "INACTIVE"),
  );
  const waiting = input.vehicle?.state === "WAITING" || input.driver?.state === "WAITING";
  return {
    ok: !failing,
    state: waiting ? "WAITING" : "READY",
    code: failing?.code ?? null,
    vehicle: input.vehicle,
    driver: input.driver,
  };
};

/** Hub the truck is at now: the destination of its latest trip that has already arrived. */
export const currentHubFromTrips = (trips: { destinationHubId: string; status: TripStatus; arrivedAt: Date | null; closedAt: Date | null }[]): string | null => {
  const finished = trips
    .filter((trip) => trip.status === "ARRIVED" || trip.status === "CLOSED")
    .sort((left, right) => (right.closedAt ?? right.arrivedAt ?? new Date(0)).getTime() - (left.closedAt ?? left.arrivedAt ?? new Date(0)).getTime());
  return finished[0]?.destinationHubId ?? null;
};
