import { Prisma, type PrismaClient } from "@prisma/client";
import { TmsDomainError, resourceRefusal } from "../tms.errors.js";
import {
  candidateWindow,
  currentHubFromTrips,
  evaluateAssignment,
  evaluateResource,
  isCommittedTripStatus,
  type CandidateWindow,
  type ResourceEvaluation,
  type ResourceMode,
  type ResourceTrip,
  type Window,
} from "../services/trip-resource.rules.js";

/** Any client: the transaction that will write, or the plain client for read-only checks. */
type Client = Prisma.TransactionClient | PrismaClient;

const commitmentSelect = {
  id: true,
  tripNumber: true,
  status: true,
  originHubId: true,
  destinationHubId: true,
  plannedDepartureAt: true,
  departedAt: true,
  arrivedAt: true,
  closedAt: true,
  resourceState: true,
  route: { select: { estimatedMinutes: true } },
} satisfies Prisma.TripSelect;

type CommitmentRow = Prisma.TripGetPayload<{ select: typeof commitmentSelect }>;

const toResourceTrip = (row: CommitmentRow): ResourceTrip => ({
  tripId: row.id,
  tripNumber: row.tripNumber,
  status: row.status,
  originHubId: row.originHubId,
  destinationHubId: row.destinationHubId,
  plannedDepartureAt: row.plannedDepartureAt,
  departedAt: row.departedAt,
  arrivedAt: row.arrivedAt,
  closedAt: row.closedAt,
  estimatedMinutes: row.route?.estimatedMinutes ?? null,
  resourceState: row.resourceState,
});

export type VehicleRow = {
  id: string;
  plateNumber: string;
  type: string;
  ownership: string;
  maxPayloadKg: Prisma.Decimal;
  isActive: boolean;
  /** Stored position of an empty truck; null means "unknown, fall back to its last finished trip". */
  currentHubId: string | null;
};

export type DriverRow = {
  id: string;
  code: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
};

/**
 * Data access for vehicle/driver availability.
 *
 * Every write path first locks the truck and driver rows (`FOR UPDATE`) and only then reads the
 * commitments, so two dispatchers pressing "Tạo chuyến" at the same moment are serialised instead
 * of both seeing a free truck.
 */
export class TripResourceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Reads use the default client; writers pass the transaction that holds the row locks. */
  private db(client: Client | undefined): Client {
    return client ?? this.prisma;
  }

  listVehicles(): Promise<VehicleRow[]> {
    return this.prisma.vehicle.findMany({
      orderBy: { plateNumber: "asc" },
      select: { id: true, plateNumber: true, type: true, ownership: true, maxPayloadKg: true, isActive: true, currentHubId: true },
    });
  }

  listDrivers(): Promise<DriverRow[]> {
    return this.prisma.driver.findMany({
      orderBy: { fullName: "asc" },
      select: { id: true, code: true, fullName: true, phone: true, isActive: true },
    });
  }

  findVehicle(client: Client | undefined, id: string): Promise<VehicleRow | null> {
    return this.db(client).vehicle.findUnique({
      where: { id },
      select: { id: true, plateNumber: true, type: true, ownership: true, maxPayloadKg: true, isActive: true, currentHubId: true },
    });
  }

  findDriver(client: Client | undefined, id: string): Promise<DriverRow | null> {
    return this.db(client).driver.findUnique({
      where: { id },
      select: { id: true, code: true, fullName: true, phone: true, isActive: true },
    });
  }

  async commitments(client: Client | undefined, filter: { vehicleId?: string; driverId?: string; excludeTripId?: string }): Promise<ResourceTrip[]> {
    if (!filter.vehicleId && !filter.driverId) return [];
    const rows = await this.db(client).trip.findMany({
      where: {
        status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] },
        ...(filter.excludeTripId ? { id: { not: filter.excludeTripId } } : {}),
        OR: [
          ...(filter.vehicleId ? [{ vehicleId: filter.vehicleId }] : []),
          ...(filter.driverId ? [{ driverId: filter.driverId }] : []),
        ],
      },
      select: commitmentSelect,
      orderBy: [{ plannedDepartureAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    });
    return rows.map(toResourceTrip).filter((trip) => isCommittedTripStatus(trip.status));
  }

  /** Hub the truck is at now, from its latest trip that already arrived. */
  async currentHubOfVehicle(client: Client | undefined, vehicleId: string): Promise<string | null> {
    const trips = await this.db(client).trip.findMany({
      where: { vehicleId, status: { in: ["ARRIVED", "CLOSED"] } },
      select: { destinationHubId: true, status: true, arrivedAt: true, closedAt: true },
      orderBy: [{ closedAt: { sort: "desc", nulls: "first" } }, { arrivedAt: { sort: "desc", nulls: "first" } }],
      take: 5,
    });
    return currentHubFromTrips(trips);
  }

  /** Serialises concurrent assignments of the same truck. */
  async lockVehicle(tx: Prisma.TransactionClient, vehicleId: string): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "vehicles" WHERE "id" = ${vehicleId}::uuid FOR UPDATE`;
  }

  /** Serialises concurrent assignments of the same driver. */
  async lockDriver(tx: Prisma.TransactionClient, driverId: string): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "drivers" WHERE "id" = ${driverId}::uuid FOR UPDATE`;
  }

  /** Locks both resources of a trip in one statement pair, in a stable order (vehicle, then driver). */
  async lockResources(tx: Prisma.TransactionClient, resources: { vehicleId?: string | null; driverId?: string | null }): Promise<void> {
    if (resources.vehicleId) await this.lockVehicle(tx, resources.vehicleId);
    if (resources.driverId) await this.lockDriver(tx, resources.driverId);
  }

  async lockResourceChanges(tx: Prisma.TransactionClient, resources: {
    vehicleIds: Array<string | null | undefined>;
    driverIds: Array<string | null | undefined>;
  }): Promise<void> {
    for (const id of [...new Set(resources.vehicleIds.filter((value): value is string => Boolean(value)))].sort()) {
      await this.lockVehicle(tx, id);
    }
    for (const id of [...new Set(resources.driverIds.filter((value): value is string => Boolean(value)))].sort()) {
      await this.lockDriver(tx, id);
    }
  }

  /**
   * Evaluates one truck or driver for a candidate trip. Returns null when the resource does not
   * exist, so the caller can answer NOT_FOUND instead of "available".
   */
  async evaluateVehicle(client: Client | undefined, input: {
    vehicleId: string;
    candidate: CandidateWindow;
    originHubId?: string;
    excludeTripId?: string;
  }): Promise<{ vehicle: VehicleRow; evaluation: ResourceEvaluation; window: Window } | null> {
    const vehicle = await this.findVehicle(client, input.vehicleId);
    if (!vehicle) return null;
    const [trips, derivedHubId] = await Promise.all([
      this.commitments(client, { vehicleId: vehicle.id, excludeTripId: input.excludeTripId }),
      this.currentHubOfVehicle(client, vehicle.id),
    ]);
    // The recorded position of an empty truck wins; the last finished trip is only the fallback.
    const currentHubId = vehicle.currentHubId ?? derivedHubId;
    const window = candidateWindow(input.candidate, trips);
    const evaluation = evaluateResource({
      kind: "VEHICLE",
      active: vehicle.isActive,
      trips,
      window,
      mode: input.candidate.mode,
      excludeTripId: input.excludeTripId,
      originHubId: input.originHubId,
      currentHubId,
    });
    return { vehicle, evaluation, window };
  }

  async evaluateDriver(client: Client | undefined, input: {
    driverId: string;
    candidate: CandidateWindow;
    excludeTripId?: string;
  }): Promise<{ driver: DriverRow; evaluation: ResourceEvaluation } | null> {
    const driver = await this.findDriver(client, input.driverId);
    if (!driver) return null;
    const trips = await this.commitments(client, { driverId: driver.id, excludeTripId: input.excludeTripId });
    const window = candidateWindow(input.candidate, trips);
    const evaluation = evaluateResource({
      kind: "DRIVER",
      active: driver.isActive,
      trips,
      window,
      mode: input.candidate.mode,
      excludeTripId: input.excludeTripId,
    });
    return { driver, evaluation };
  }

  /**
   * A committed trip that must finish before this one may start: an active trip of the same
   * vehicle/driver, or a PLANNED trip scheduled at or before this trip's scheduled start.
   */
  async blockingCommitment(client: Client | undefined, input: {
    tripId: string;
    vehicleId: string | null;
    driverId: string | null;
    plannedDepartureAt: Date | null;
  }): Promise<ResourceTrip | null> {
    if (!input.vehicleId && !input.driverId) return null;
    const rows = await this.commitsOfResources(client, input);
    const now = new Date();
    const byStart = [...rows].sort((left, right) =>
      (left.plannedDepartureAt ?? left.departedAt ?? now).getTime() - (right.plannedDepartureAt ?? right.departedAt ?? now).getTime());
    const active = byStart.find((trip) => trip.status === "LOADING" || trip.status === "DEPARTED" || trip.status === "ARRIVED");
    return active ?? null;
  }

  private async commitsOfResources(client: Client | undefined, input: { tripId: string; vehicleId: string | null; driverId: string | null }): Promise<ResourceTrip[]> {
    const rows = await this.db(client).trip.findMany({
      where: {
        id: { not: input.tripId },
        status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] },
        OR: [
          ...(input.vehicleId ? [{ vehicleId: input.vehicleId }] : []),
          ...(input.driverId ? [{ driverId: input.driverId }] : []),
        ],
      },
      select: commitmentSelect,
      orderBy: [{ plannedDepartureAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    });
    return rows.map(toResourceTrip);
  }

  /** Scheduled trip of the same resources that is planned to start before this one and is not done. */
  async earlierPlannedTrip(client: Client | undefined, input: {
    tripId: string;
    vehicleId: string | null;
    driverId: string | null;
    plannedDepartureAt: Date | null;
  }): Promise<ResourceTrip | null> {
    const rows = await this.commitsOfResources(client, input);
    const start = (input.plannedDepartureAt ?? new Date()).getTime();
    const earlier = rows
      .filter((trip) => trip.status === "PLANNED")
      .filter((trip) => (trip.plannedDepartureAt ?? new Date(0)).getTime() <= start)
      .sort((left, right) => (left.plannedDepartureAt?.getTime() ?? 0) - (right.plannedDepartureAt?.getTime() ?? 0));
    return earlier[0] ?? null;
  }

  /**
   * Authoritative assignment guard, always called inside the writing transaction.
   * A refusal carries the trip code that owns the resource, so the operator sees what blocks it.
   */
  async assertAssignment(client: Prisma.TransactionClient, input: {
    vehicleId: string;
    driverId: string;
    originHubId: string;
    mode: ResourceMode;
    plannedDepartureAt: Date | null;
    estimatedMinutes: number | null;
    excludeTripId?: string;
  }): Promise<{ state: "READY" | "WAITING"; vehicle: ResourceEvaluation; driver: ResourceEvaluation }> {
    const [vehicleResult, driverResult] = await Promise.all([
      this.evaluateVehicle(client, {
        vehicleId: input.vehicleId,
        candidate: { plannedDepartureAt: input.plannedDepartureAt, estimatedMinutes: input.estimatedMinutes, mode: input.mode },
        originHubId: input.originHubId,
        excludeTripId: input.excludeTripId,
      }),
      this.evaluateDriver(client, {
        driverId: input.driverId,
        candidate: { plannedDepartureAt: input.plannedDepartureAt, estimatedMinutes: input.estimatedMinutes, mode: input.mode },
        excludeTripId: input.excludeTripId,
      }),
    ]);
    if (!vehicleResult) throw new TmsDomainError("VEHICLE_NOT_FOUND", "Active vehicle not found");
    if (!driverResult) throw new TmsDomainError("DRIVER_NOT_FOUND", "Active driver not found");

    const assignment = evaluateAssignment({ vehicle: vehicleResult.evaluation, driver: driverResult.evaluation });
    if (!assignment.ok) throw resourceRefusal(assignment.code, vehicleResult.evaluation, driverResult.evaluation, vehicleResult.vehicle.plateNumber, driverResult.driver.fullName);
    return { state: assignment.state, vehicle: vehicleResult.evaluation, driver: driverResult.evaluation };
  }
}
