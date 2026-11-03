import { Prisma, type PrismaClient } from "@prisma/client";
import type { PositionSample } from "../services/trip-position.rules.js";
import { listScopedHubIds } from "../../../shared/authorization/hub-scope.js";

export type StoredPosition = {
  latitude: Prisma.Decimal;
  longitude: Prisma.Decimal;
  recordedAt: Date;
  accuracyM?: Prisma.Decimal | null;
  speedKph?: Prisma.Decimal | null;
  headingDeg?: Prisma.Decimal | null;
};

const positionColumns = {
  latitude: true,
  longitude: true,
  recordedAt: true,
  accuracyM: true,
  speedKph: true,
  headingDeg: true,
} as const;

/** Data access for the selective GPS history (`trip_positions`). Trip and hub checks live in TmsRepository. */
/** Columns the fleet screen needs per monitored trip; kept in one place for both queries. */
const monitoredTripSelect = {
  id: true,
  tripNumber: true,
  status: true,
  plannedDepartureAt: true,
  departedAt: true,
  vehicle: { select: { id: true, plateNumber: true, ownership: true } },
  driver: { select: { id: true, code: true, fullName: true, user: { select: { email: true } } } },
  route: { select: { id: true, code: true, name: true } },
  originHub: { select: { id: true, code: true, name: true } },
  destinationHub: { select: { id: true, code: true, name: true } },
} satisfies Prisma.TripSelect;

export type MonitoredTrip = Prisma.TripGetPayload<{ select: typeof monitoredTripSelect }>;

export type StoredTripPosition = {
  tripId: string;
  latitude: Prisma.Decimal;
  longitude: Prisma.Decimal;
  accuracyM: Prisma.Decimal | null;
  speedKph: Prisma.Decimal | null;
  headingDeg: Prisma.Decimal | null;
  recordedAt: Date;
  receivedAt: Date;
  sharedById: string | null;
};

export class TripPositionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findLastStored(tripId: string) {
    return this.prisma.tripPosition.findFirst({
      where: { tripId },
      orderBy: { recordedAt: "desc" },
      select: { latitude: true, longitude: true, recordedAt: true },
    });
  }

  findLatest(tripId: string) {
    return this.prisma.tripPosition.findFirst({
      where: { tripId },
      orderBy: { recordedAt: "desc" },
      select: { ...positionColumns, receivedAt: true, sharedById: true },
    });
  }

  /** Returns null when the same device timestamp was already stored (unique per trip). */
  async insertSample(tripId: string, sharedById: string, sample: PositionSample) {
    const metrics = {
      accuracyM: sample.accuracyM ?? null,
      speedKph: sample.speedKph ?? null,
      headingDeg: sample.headingDeg ?? null,
    };
    try {
      return await this.prisma.tripPosition.create({
        data: {
          tripId,
          sharedById,
          recordedAt: sample.recordedAt,
          latitude: new Prisma.Decimal(sample.latitude),
          longitude: new Prisma.Decimal(sample.longitude),
          accuracyM: metrics.accuracyM === null ? null : new Prisma.Decimal(metrics.accuracyM),
          speedKph: metrics.speedKph === null ? null : new Prisma.Decimal(metrics.speedKph),
          headingDeg: metrics.headingDeg === null ? null : new Prisma.Decimal(metrics.headingDeg),
        },
        select: { ...positionColumns, receivedAt: true },
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return null;
      throw error;
    }
  }


  listHistory(tripId: string, range: { from?: Date; to?: Date; limit: number }) {
    return this.prisma.tripPosition.findMany({
      where: {
        tripId,
        ...(range.from || range.to
          ? { recordedAt: { ...(range.from ? { gte: range.from } : {}), ...(range.to ? { lte: range.to } : {}) } }
          : {}),
      },
      orderBy: { recordedAt: "desc" },
      take: range.limit,
      select: { ...positionColumns, receivedAt: true, sharedById: true },
    });
  }

  /** Position context of a trip, including the account of its driver when one is linked. */
  findPositionContext(tripId: string) {
    return this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        status: true,
        originHubId: true,
        destinationHubId: true,
        driver: { select: { id: true, fullName: true, userId: true } },
      },
    });
  }

  findDriverIdByUserId(userId: string) {
    return this.prisma.driver.findUnique({ where: { userId }, select: { id: true } });
  }

  async findFirstDriver() {
    const withTrips = await this.prisma.driver.findFirst({
      where: { trips: { some: {} } },
      select: { id: true },
    });
    if (withTrips) return withTrips;
    return this.prisma.driver.findFirst({ select: { id: true } });
  }

  /** Elevated accounts are decided by permission only; role names are never hard-coded. */
  async isUserAdminOrOperator(userId: string): Promise<boolean> {
    const roles = await this.prisma.userRole.findMany({
      where: { userId },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });
    const permissionCodes = new Set(
      roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)),
    );
    return permissionCodes.has("tms:manage") || permissionCodes.has("trip.read");
  }

  /**
   * Vehicles the operator may watch even when no trip is active: trucks parked at one of its hubs.
   * A monitoring screen that lists only running trips goes blank the moment the last trip closes,
   * and the dispatcher still needs to see where every truck of the hub is.
   */
  listVehiclesInScope(hubIds: string[]) {
    if (!hubIds.length) return Promise.resolve([]);
    return this.prisma.vehicle.findMany({
      where: { isActive: true, currentHubId: { in: hubIds } },
      orderBy: { plateNumber: "asc" },
      take: 200,
      select: {
        id: true,
        plateNumber: true,
        ownership: true,
        currentHub: { select: { id: true, code: true, name: true } },
      },
    });
  }

  /** Newest stored fix of each vehicle across all of its trips; used for a truck with no active trip. */
  async latestStoredByVehicle(vehicleIds: string[]): Promise<Array<{ vehicleId: string; latitude: Prisma.Decimal; longitude: Prisma.Decimal; accuracyM: Prisma.Decimal | null; speedKph: Prisma.Decimal | null; headingDeg: Prisma.Decimal | null; recordedAt: Date; receivedAt: Date; sharedById: string | null }>> {
    if (!vehicleIds.length) return [];
    return this.prisma.$queryRaw`
      SELECT DISTINCT ON (t.vehicle_id)
        t.vehicle_id AS "vehicleId", p.latitude, p.longitude, p.accuracy_m AS "accuracyM",
        p.speed_kph AS "speedKph", p.heading_deg AS "headingDeg", p.recorded_at AS "recordedAt",
        p.received_at AS "receivedAt", p.shared_by_id AS "sharedById"
      FROM trip_positions p
      JOIN trips t ON t.id = p.trip_id
      WHERE t.vehicle_id = ANY(${vehicleIds}::uuid[])
      ORDER BY t.vehicle_id, p.recorded_at DESC`;
  }

  /**
   * Hubs the operator may monitor; an empty list means the fleet map shows nothing.
   * The hub administrator sees every active hub, exactly like the other hub-scoped screens.
   */
  listUserHubIds(userId: string): Promise<string[]> {
    return listScopedHubIds(this.prisma, userId);
  }

  /** Trips of the fleet monitor: active trips the operator can reach through one of its hubs. */
  listMonitoredTrips(hubIds: string[]) {
    return this.prisma.trip.findMany({
      where: {
        status: { in: ["LOADING", "DEPARTED", "ARRIVED"] },
        OR: [{ originHubId: { in: hubIds } }, { destinationHubId: { in: hubIds } }],
      },
      orderBy: [{ plannedDepartureAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 200,
      select: monitoredTripSelect,
    });
  }

  /** Trips assigned to one driver, newest first, for the "Chuyến xe của tôi" screen. */
  listDriverTrips(driverId: string) {
    return this.prisma.trip.findMany({
      where: { driverId, status: { not: "CANCELLED" } },
      orderBy: [{ createdAt: "desc" }],
      take: 20,
      select: monitoredTripSelect,
    });
  }

  /**
   * Newest stored sample per trip in one round trip; used when the Redis cache is cold so the map
   * still shows the last known point of every truck after a restart.
   */
  async latestStoredByTrip(tripIds: string[]): Promise<StoredTripPosition[]> {
    if (!tripIds.length) return [];
    return this.prisma.$queryRaw<StoredTripPosition[]>`
      SELECT DISTINCT ON (trip_id)
        trip_id AS "tripId", latitude, longitude, accuracy_m AS "accuracyM", speed_kph AS "speedKph",
        heading_deg AS "headingDeg", recorded_at AS "recordedAt", received_at AS "receivedAt",
        shared_by_id AS "sharedById"
      FROM trip_positions
      WHERE trip_id = ANY(${tripIds}::uuid[])
      ORDER BY trip_id, recorded_at DESC`;
  }
}
