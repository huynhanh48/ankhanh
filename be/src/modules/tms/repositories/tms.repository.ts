import { Prisma, type PackageStatus, type PrismaClient, type TripStatus } from "@prisma/client";
import { dateRangeFilter, orderByFrom, type SortOrder } from "../../../shared/utils/table-query.js";
import { hasHubAccess } from "../../../shared/authorization/hub-scope.js";
import type { CreateRouteInput, ListTripsQuery, PaginationInput, RouteStopInput, TransferOptionsQuery, UpdateRouteInput } from "../dtos/tms.dto.js";
import { evaluatePackagePlanning, loadingHubOfTrip, PLANNABLE_PACKAGE_STATUSES, type PackagePlanningIssue } from "../services/trip-planning.rules.js";
import { TmsDomainError } from "../tms.errors.js";
import type { ResourceMode } from "../services/trip-resource.rules.js";
import { TripResourceRepository } from "./trip-resource.repository.js";

const ACTIVE_PACKAGE_STATUSES = ["PLANNED", "LOADED"] as const;
const LOADABLE_PACKAGE_STATUSES: PackageStatus[] = ["RECEIVED"];
const PACKAGE_MOVEMENT_EVENTS = ["CREATED", "RECEIVED", "LOADED", "UNLOADED", "DELIVERED", "EXCEPTION"] as const;
const tripInclude = {
  route: { include: { stops: { orderBy: { sequence: "asc" as const }, include: { hub: true } } } },
  vehicle: true,
  driver: true,
  originHub: true,
  destinationHub: true,
  packages: {
    orderBy: { plannedAt: "asc" as const },
    include: { package: { include: { shipment: { select: { id: true, trackingNumber: true } }, currentHub: true } } },
  },
  manifests: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { id: true, manifestNumber: true, status: true },
  },
} satisfies Prisma.TripInclude;

/**
 * Compares the submitted stop plan with the stored one. Order, hub and planned minutes all
 * matter; a resubmission of the identical plan is not a change.
 */
const stopsDiffer = (
  next: RouteStopInput[],
  current: { hubId: string; sequence: number; plannedMinutes: number | null }[],
): boolean => {
  if (next.length !== current.length) return true;
  return next.some((stop, index) => {
    const existing = current[index];
    if (!existing) return true;
    return stop.hubId !== existing.hubId
      || stop.sequence !== existing.sequence
      || (stop.plannedMinutes ?? null) !== (existing.plannedMinutes ?? null);
  });
};

type TripPlanRow = {
  id: string;
  routeId: string;
  vehicleId: string | null;
  driverId: string | null;
  originHubId: string;
  destinationHubId: string;
  planVersion: number;
  status: TripStatus;
  plannedDepartureAt: Date | null;
  resourceState: "READY" | "WAITING";
  route: { estimatedMinutes: number | null } | null;
};

/** Only whitelisted columns reach Prisma; unknown values fall back to newest-first. */
const tripOrderBy = (query: ListTripsQuery): Prisma.TripOrderByWithRelationInput =>
  orderByFrom<Prisma.TripOrderByWithRelationInput>(
    query,
    {
      tripNumber: (order: SortOrder) => ({ tripNumber: order }),
      status: (order: SortOrder) => ({ status: order }),
      plannedDepartureAt: (order: SortOrder) => ({ plannedDepartureAt: { sort: order, nulls: "last" } }),
      createdAt: (order: SortOrder) => ({ createdAt: order }),
      departedAt: (order: SortOrder) => ({ departedAt: { sort: order, nulls: "last" } }),
      arrivedAt: (order: SortOrder) => ({ arrivedAt: { sort: order, nulls: "last" } }),
    },
    () => ({ createdAt: "desc" }),
  );

export class TmsRepository {
  /** Availability of the assigned truck/driver; shares the same client, so no extra connection. */
  private readonly resources: TripResourceRepository;

  constructor(private readonly prisma: PrismaClient) {
    this.resources = new TripResourceRepository(prisma);
  }

  findHub(id: string) { return this.prisma.hub.findFirst({ where: { id, isActive: true }, select: { id: true } }); }
  countActiveHubs(ids: string[]) { return this.prisma.hub.count({ where: { id: { in: ids }, isActive: true } }); }

  async createRoute(input: CreateRouteInput, stops: RouteStopInput[], originHubId: string, destinationHubId: string) {
    return this.prisma.$transaction(async (tx) => {
      const route = await tx.route.create({
        data: {
          code: input.code,
          name: input.name,
          originHubId,
          destinationHubId,
          distanceKm: input.distanceKm ? new Prisma.Decimal(input.distanceKm) : undefined,
          estimatedMinutes: input.estimatedMinutes,
          stops: { create: stops.map((stop) => ({ hubId: stop.hubId, sequence: stop.sequence, plannedMinutes: stop.plannedMinutes })) },
        },
        include: { stops: { orderBy: { sequence: "asc" }, include: { hub: true } }, originHub: true, destinationHub: true },
      });
      return route;
    });
  }

  async updateRoute(id: string, input: UpdateRouteInput, stops: RouteStopInput[] | undefined) {
    return this.prisma.$transaction(async (tx) => {
      const route = await tx.route.findFirst({
        where: { id, isActive: true },
        select: { id: true, originHubId: true, destinationHubId: true, _count: { select: { trips: true } } },
      });
      if (!route) throw new TmsDomainError("ROUTE_NOT_FOUND", "Active route not found");
      const currentStops = stops ? await tx.routeStop.findMany({ where: { routeId: id }, orderBy: { sequence: "asc" } }) : [];
      const stopsChanged = stops ? stopsDiffer(stops, currentStops) : false;
      // A used route keeps its stop list frozen so trip manifests and unload plans stay valid,
      // but resubmitting the same stops (the edit form always sends them) must stay allowed.
      if (stopsChanged && route._count.trips > 0) throw new TmsDomainError("ROUTE_IN_USE", "Stops cannot change once the route is used by a trip");
      if (stopsChanged && stops) {
        await tx.routeStop.deleteMany({ where: { routeId: id } });
        await tx.routeStop.createMany({ data: stops.map((stop) => ({ routeId: id, hubId: stop.hubId, sequence: stop.sequence, plannedMinutes: stop.plannedMinutes })) });
      }
      return tx.route.update({
        where: { id },
        data: {
          name: input.name,
          distanceKm: input.distanceKm ? new Prisma.Decimal(input.distanceKm) : undefined,
          estimatedMinutes: input.estimatedMinutes,
        },
        include: { stops: { orderBy: { sequence: "asc" }, include: { hub: true } }, originHub: true, destinationHub: true },
      });
    });
  }

  findRoute(id: string) {
    return this.prisma.route.findUnique({ where: { id }, include: { stops: { orderBy: { sequence: "asc" }, include: { hub: true } }, originHub: true, destinationHub: true } });
  }
  async listRoutes(input: PaginationInput) {
    const where = { isActive: true };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.route.findMany({ where, orderBy: { code: "asc" }, skip: (input.page - 1) * input.pageSize, take: input.pageSize, include: { stops: { orderBy: { sequence: "asc" }, include: { hub: true } }, originHub: true, destinationHub: true, _count: { select: { trips: true } } } }),
      this.prisma.route.count({ where }),
    ]);
    return { items, total, page: input.page, pageSize: input.pageSize };
  }

  findActiveVehicle(id: string) { return this.prisma.vehicle.findFirst({ where: { id, isActive: true } }); }
  findActiveDriver(id: string) { return this.prisma.driver.findFirst({ where: { id, isActive: true } }); }
  findLoadContext(id: string) { return this.prisma.trip.findUnique({ where: { id }, select: { id: true, status: true, originHubId: true, vehicleId: true, routeId: true } }); }
  findTransferContext(id: string) { return this.prisma.trip.findUnique({ where: { id }, select: { id: true, status: true, originHubId: true, destinationHubId: true, arrivedAt: true, unloadingStartedAt: true } }); }
  /** Hub scope: an explicit grant, or organization-wide scope for the hub administrator. */
  hasHubAccess(userId: string, hubId: string) { return hasHubAccess(this.prisma, userId, hubId); }

  getTrip(id: string) { return this.prisma.trip.findUnique({ where: { id }, include: tripInclude }); }
  async listTransferOptions(query: TransferOptionsQuery) {
    const where: Prisma.TripWhereInput = {
      status: "PLANNED",
      originHubId: query.originHubId,
      destinationHubId: query.destinationHubId,
      vehicle: { is: { isActive: true } },
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.trip.findMany({
        where,
        select: {
          id: true,
          tripNumber: true,
          status: true,
          plannedDepartureAt: true,
          vehicle: { select: { plateNumber: true } },
          _count: { select: { packages: true } },
        },
        orderBy: [
          { plannedDepartureAt: { sort: "asc", nulls: "last" } },
          { createdAt: "asc" },
        ],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.trip.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  async listTrips(query: ListTripsQuery) {
    const createdAt = dateRangeFilter(query.createdFrom, query.createdTo);
    const plannedDepartureAt = dateRangeFilter(query.departureFrom, query.departureTo);
    const where: Prisma.TripWhereInput = {
      // Archived work is hidden from the working list and shown only when asked for.
      ...(query.archived ? { archivedAt: { not: null } } : { archivedAt: null }),
      ...(query.status ? { status: query.status } : {}),
      ...(query.tripNumber ? { tripNumber: { contains: query.tripNumber, mode: "insensitive" } } : {}),
      ...(query.routeId ? { routeId: query.routeId } : {}),
      ...(query.originHubId ? { originHubId: query.originHubId } : {}),
      ...(query.destinationHubId ? { destinationHubId: query.destinationHubId } : {}),
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(plannedDepartureAt ? { plannedDepartureAt } : {}),
      ...(query.search
        ? {
            OR: [
              { tripNumber: { contains: query.search, mode: "insensitive" } },
              { vehicle: { plateNumber: { contains: query.search, mode: "insensitive" } } },
              { driver: { fullName: { contains: query.search, mode: "insensitive" } } },
              { originHub: { name: { contains: query.search, mode: "insensitive" } } },
              { destinationHub: { name: { contains: query.search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.trip.findMany({
        where,
        include: tripInclude,
        orderBy: tripOrderBy(query),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.trip.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async createTrip(data: {
    routeId: string;
    vehicleId: string;
    driverId: string;
    originHubId: string;
    destinationHubId: string;
    tripNumber: string;
    plannedDepartureAt?: Date;
    packageIds: string[];
    /** READY refuses a busy resource; WAITING queues the trip behind it. */
    resourceMode: ResourceMode;
    estimatedMinutes: number | null;
  }) {
    return this.prisma.$transaction(async (tx) => {
      // Serialise the two dispatchers who may assign the same truck/driver at the same moment.
      await this.resources.lockResources(tx, { vehicleId: data.vehicleId, driverId: data.driverId });
      const assignment = await this.resources.assertAssignment(tx, {
        vehicleId: data.vehicleId,
        driverId: data.driverId,
        originHubId: data.originHubId,
        mode: data.resourceMode,
        plannedDepartureAt: data.plannedDepartureAt ?? null,
        estimatedMinutes: data.estimatedMinutes,
      });
      const trip = await tx.trip.create({
        data: {
          routeId: data.routeId,
          vehicleId: data.vehicleId,
          driverId: data.driverId,
          originHubId: data.originHubId,
          destinationHubId: data.destinationHubId,
          tripNumber: data.tripNumber,
          status: "PLANNED",
          planVersion: 1,
          plannedDepartureAt: data.plannedDepartureAt,
          resourceState: assignment.state,
        },
      });
      if (data.packageIds.length) await this.appendPackages(tx, { id: trip.id, routeId: trip.routeId, vehicleId: trip.vehicleId, originHubId: trip.originHubId }, data.packageIds);
      return tx.trip.findUniqueOrThrow({ where: { id: trip.id }, include: tripInclude });
    });
  }

  async updateTrip(input: {
    tripId: string;
    routeId: string;
    originHubId: string;
    destinationHubId: string;
    packageIds: string[];
    plannedDepartureAt?: Date | null;
    resourceMode?: ResourceMode;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, input.tripId);
      if (trip.status !== "PLANNED") throw new TmsDomainError("TRIP_NOT_EDITABLE", "Trip can only be edited while it is PLANNED");

      const route = await tx.route.findFirst({
        where: { id: input.routeId },
        select: {
          isActive: true,
          estimatedMinutes: true,
          stops: { select: { hubId: true, sequence: true } },
        },
      });
      if (!route || (!route.isActive && input.routeId !== trip.routeId)) {
        throw new TmsDomainError("ROUTE_NOT_FOUND", "Active route not found");
      }
      const origin = route.stops.find((stop) => stop.hubId === input.originHubId);
      const destination = route.stops.find((stop) => stop.hubId === input.destinationHubId);
      if (!origin || !destination || origin.sequence >= destination.sequence) {
        throw new TmsDomainError("ROUTE_STOP_INVALID", "Trip hubs must follow the selected route order");
      }

      const vehicleId = trip.vehicleId;
      const driverId = trip.driverId;
      if (!vehicleId) throw new TmsDomainError("VEHICLE_REQUIRED", "Trip requires a vehicle");
      if (!driverId) throw new TmsDomainError("DRIVER_NOT_FOUND", "Trip requires a driver");
      await this.resources.lockResourceChanges(tx, {
        vehicleIds: [trip.vehicleId, vehicleId],
        driverIds: [trip.driverId, driverId],
      });

      const routeOrHubChanged = trip.routeId !== input.routeId
        || trip.originHubId !== input.originHubId
        || trip.destinationHubId !== input.destinationHubId;
      const currentPackages = await tx.tripPackage.findMany({
        where: { tripId: trip.id, status: { in: [...ACTIVE_PACKAGE_STATUSES] } },
        select: { packageId: true, status: true },
      });
      const currentIds = new Set(currentPackages.map((row) => row.packageId));
      const desiredIds = new Set(input.packageIds);
      const planChanged = currentIds.size !== desiredIds.size
        || [...currentIds].some((id) => !desiredIds.has(id));
      if ((routeOrHubChanged || planChanged) && currentPackages.some((row) => row.status !== "PLANNED")) {
        throw new TmsDomainError("PACKAGE_ALREADY_LOADED", "Loaded packages prevent changing the trip plan");
      }

      const packagesToLock = [...new Set([...currentIds, ...desiredIds])].sort();
      if (packagesToLock.length) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "packages"
          WHERE "id" IN (${Prisma.join(packagesToLock.map((id) => Prisma.sql`${id}::uuid`))})
          ORDER BY "id"
          FOR UPDATE
        `;
      }

      if (routeOrHubChanged || planChanged) {
        await tx.tripPackage.deleteMany({ where: { tripId: trip.id, status: "PLANNED" } });
        if (input.packageIds.length) {
          await this.appendPackages(tx, {
            id: trip.id,
            routeId: input.routeId,
            vehicleId: trip.vehicleId,
            originHubId: input.originHubId,
          }, input.packageIds);
        }
      }

      const assignment = await this.resources.assertAssignment(tx, {
        vehicleId,
        driverId,
        originHubId: input.originHubId,
        mode: input.resourceMode ?? trip.resourceState,
        plannedDepartureAt: input.plannedDepartureAt === undefined ? trip.plannedDepartureAt : input.plannedDepartureAt,
        estimatedMinutes: route.estimatedMinutes,
        excludeTripId: trip.id,
      });

      const updated = await tx.trip.update({
        where: { id: trip.id },
        data: {
          routeId: input.routeId,
          originHubId: input.originHubId,
          destinationHubId: input.destinationHubId,
          plannedDepartureAt: input.plannedDepartureAt === undefined ? trip.plannedDepartureAt : input.plannedDepartureAt,
          resourceState: assignment.state,
          planVersion: { increment: 1 },
        },
        include: tripInclude,
      });
      await tx.tripDepartureApproval.updateMany({
        where: { tripId: trip.id, status: { in: ["PENDING", "APPROVED"] } },
        data: { status: "CANCELLED" },
      });
      return updated;
    });
  }

  /**
   * Permanent delete of archived trips, for the operator who wants the archive empty.
   *
   * Two guards protect the audit trail: the trip must already be archived (a second, deliberate
   * step) and it must carry no document or movement history — a manifest, a departure approval,
   * a loaded/unloaded package or a stored GPS fix means the transport really happened and the row
   * stays. Refusals are reported per trip so a "select the whole page" action still deletes what it can.
   */
  async purgeTrips(tripIds: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.trip.findMany({
        where: { id: { in: tripIds } },
        select: {
          id: true,
          tripNumber: true,
          status: true,
          archivedAt: true,
          _count: { select: { manifests: true, approvals: true, positions: true } },
          packages: { select: { status: true } },
        },
      });
      const missing = tripIds.filter((id) => !rows.some((row) => row.id === id));
      const deletable: Array<{ id: string; tripNumber: string }> = [];
      const skipped: Array<{ tripNumber: string; code: string; status: string }> = [];

      for (const row of rows) {
        const base = { tripNumber: row.tripNumber, status: row.status };
        if (row.archivedAt === null) { skipped.push({ ...base, code: "TRIP_NOT_ARCHIVED" }); continue; }
        if (row.status !== "CLOSED" && row.status !== "CANCELLED") { skipped.push({ ...base, code: "TRIP_NOT_ARCHIVABLE" }); continue; }
        const movedPackages = row.packages.filter((item: { status: string }) => item.status === "LOADED" || item.status === "UNLOADED").length;
        if (row._count.manifests || row._count.approvals) { skipped.push({ ...base, code: "TRIP_HAS_DOCUMENTS" }); continue; }
        if (movedPackages) { skipped.push({ ...base, code: "TRIP_HAS_LOADED_PACKAGES" }); continue; }
        if (row._count.positions) { skipped.push({ ...base, code: "TRIP_HAS_POSITIONS" }); continue; }
        deletable.push({ id: row.id, tripNumber: row.tripNumber });
      }

      if (deletable.length) {
        await tx.tripPackage.deleteMany({ where: { tripId: { in: deletable.map((row) => row.id) } } });
        await tx.trip.deleteMany({ where: { id: { in: deletable.map((row) => row.id) } } });
      }
      for (const id of missing) skipped.push({ tripNumber: id, code: "NOT_FOUND", status: "" });
      return { deleted: deletable.map((row) => row.tripNumber), skipped };
    });
  }

  /**
   * Moves finished trips out of the working list.
   *
   * Only CLOSED/CANCELLED trips qualify: archiving a trip that still owns a truck would hide an
   * active commitment from the planner. Rows that do not qualify are reported instead of failing the
   * whole batch, so "select the whole page" always does something useful.
   */
  async archiveTrips(tripIds: string[], archived: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.trip.findMany({
        where: { id: { in: tripIds } },
        select: { id: true, tripNumber: true, status: true, archivedAt: true },
      });
      const missing = tripIds.filter((id) => !rows.some((row) => row.id === id));
      const notFinished = rows.filter((row) => row.status !== "CLOSED" && row.status !== "CANCELLED");
      const eligible = rows.filter((row) => row.status === "CLOSED" || row.status === "CANCELLED");
      const changed = eligible.filter((row) => (archived ? row.archivedAt === null : row.archivedAt !== null));
      if (changed.length) {
        await tx.trip.updateMany({
          where: { id: { in: changed.map((row) => row.id) } },
          data: { archivedAt: archived ? new Date() : null },
        });
      }
      return {
        archived: archived ? changed.map((row) => row.tripNumber) : [],
        restored: archived ? [] : changed.map((row) => row.tripNumber),
        skipped: [
          ...notFinished.map((row) => ({ tripNumber: row.tripNumber, code: "TRIP_NOT_ARCHIVABLE" as const, status: row.status })),
          ...missing.map((id) => ({ tripNumber: id, code: "NOT_FOUND" as const, status: "" })),
        ],
      };
    });
  }

  async addPackages(tripId: string, packageIds: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "PLANNED") throw new TmsDomainError("TRIP_NOT_EDITABLE", "Trip plan can only change while it is PLANNED");
      await this.appendPackages(tx, trip, packageIds);
      const updated = await tx.trip.update({ where: { id: tripId }, data: { planVersion: { increment: 1 } }, select: { planVersion: true } });
      await tx.tripDepartureApproval.updateMany({
        where: { tripId, planVersion: { lt: updated.planVersion }, status: { in: ["PENDING", "APPROVED"] } },
        data: { status: "CANCELLED" },
      });
      return tx.trip.findUniqueOrThrow({ where: { id: tripId }, include: tripInclude });
    });
  }

  async removePackage(tripId: string, packageId: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "PLANNED") throw new TmsDomainError("TRIP_NOT_EDITABLE", "Trip plan can only change while it is PLANNED");
      const planned = await tx.tripPackage.findUnique({ where: { tripId_packageId: { tripId, packageId } } });
      if (!planned) throw new TmsDomainError("PACKAGE_NOT_ON_TRIP", "Package is not part of this trip plan");
      if (planned.status !== "PLANNED") throw new TmsDomainError("PACKAGE_ALREADY_LOADED", "Loaded packages cannot be removed from the plan");
      await tx.tripPackage.delete({ where: { tripId_packageId: { tripId, packageId } } });
      const updated = await tx.trip.update({ where: { id: tripId }, data: { planVersion: { increment: 1 } }, select: { planVersion: true } });
      await tx.tripDepartureApproval.updateMany({
        where: { tripId, planVersion: { lt: updated.planVersion }, status: { in: ["PENDING", "APPROVED"] } },
        data: { status: "CANCELLED" },
      });
      return tx.trip.findUniqueOrThrow({ where: { id: tripId }, include: tripInclude });
    });
  }

  /**
   * Loading may only start when the truck and driver are really free; a waiting trip is re-checked
   * here and promoted to READY in the same transaction, never by a scheduled job that guesses.
   */
  /** Resource view of one trip: what the availability screen and the assignment command need. */
  findTripResources(tripId: string) {
    return this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true, tripNumber: true, status: true, resourceState: true, vehicleId: true, driverId: true,
        originHubId: true, destinationHubId: true, plannedDepartureAt: true, departedAt: true, arrivedAt: true, closedAt: true,
        route: { select: { estimatedMinutes: true } },
      },
    });
  }

  /**
   * Replaces the vehicle and/or driver of a PLANNED trip under the same locks as creation, so two
   * dispatchers cannot swap the same truck into two trips at once.
   */
  async assignTripResources(input: { tripId: string; vehicleId?: string; driverId?: string; mode: ResourceMode }) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, input.tripId);
      if (trip.status !== "PLANNED") throw new TmsDomainError("TRIP_NOT_EDITABLE", "Vehicle and driver can only change while the trip is PLANNED");
      const vehicleId = input.vehicleId ?? trip.vehicleId;
      const driverId = input.driverId ?? trip.driverId;
      if (!vehicleId) throw new TmsDomainError("VEHICLE_REQUIRED", "Trip requires a vehicle");
      if (!driverId) throw new TmsDomainError("DRIVER_NOT_FOUND", "Trip requires a driver");
      await this.resources.lockResources(tx, { vehicleId, driverId });
      const assignment = await this.resources.assertAssignment(tx, {
        vehicleId,
        driverId,
        originHubId: trip.originHubId,
        mode: input.mode,
        plannedDepartureAt: trip.plannedDepartureAt,
        estimatedMinutes: trip.route?.estimatedMinutes ?? null,
        excludeTripId: trip.id,
      });
      const updated = await tx.trip.update({
        where: { id: trip.id },
        data: { vehicleId, driverId, resourceState: assignment.state },
        include: tripInclude,
      });
      return { trip: updated, state: assignment.state };
    });
  }

  /** Hub the truck is at now, from its latest finished trip; used before Loading starts. */
  currentHubOfVehicle(vehicleId: string) {
    return this.resources.currentHubOfVehicle(undefined, vehicleId);
  }

  /**
   * Cancels a trip that has not left yet and releases whatever it held.
   *
   * Only DRAFT/PLANNED/LOADING trips qualify: once packages are loaded or a manifest is confirmed the
   * trip must go through the normal unload flow, because cancelling would orphan those documents.
   * Deleting the plan rows also keeps those packages plannable on another trip.
   */
  async cancelTrip(tripId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "DRAFT" && trip.status !== "PLANNED" && trip.status !== "LOADING") {
        throw new TmsDomainError("TRIP_NOT_CANCELLABLE", "Trip can only be cancelled before departure");
      }
      const [loadedCount, confirmedManifestCount] = await Promise.all([
        tx.tripPackage.count({ where: { tripId, status: "LOADED" } }),
        tx.manifest.count({ where: { tripId, status: { in: ["SEALED", "DISPATCHED"] } } }),
      ]);
      if (loadedCount) throw new TmsDomainError("TRIP_HAS_LOADED_PACKAGES", "Loaded packages must be unloaded through the normal flow", { loadedCount });
      if (confirmedManifestCount) throw new TmsDomainError("TRIP_HAS_CONFIRMED_MANIFEST", "A sealed or dispatched manifest blocks cancellation", { confirmedManifestCount });

      const planned = await tx.tripPackage.findMany({ where: { tripId }, select: { packageId: true } });
      await tx.tripPackage.deleteMany({ where: { tripId } });
      if (planned.length) {
        await tx.package.updateMany({
          where: { id: { in: planned.map((row) => row.packageId) }, currentTripId: tripId },
          data: { currentTripId: null },
        });
      }
      await tx.tripDepartureApproval.updateMany({
        where: { tripId, status: { in: ["PENDING", "APPROVED"] } },
        data: { status: "CANCELLED" },
      });
      await tx.tripEvent.create({ data: { tripId, eventType: "EXCEPTION", note: `Trip cancelled: ${reason}` } });
      return tx.trip.update({
        where: { id: tripId },
        data: { status: "CANCELLED", resourceState: "READY" },
        include: tripInclude,
      });
    });
  }

  async startLoading(tripId: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "PLANNED") throw new TmsDomainError("TRIP_NOT_PLANNED", "Trip must be PLANNED before loading starts");
      if (!trip.vehicleId) throw new TmsDomainError("VEHICLE_REQUIRED", "Trip requires a vehicle before loading");
      if (!trip.driverId) throw new TmsDomainError("DRIVER_NOT_FOUND", "Trip requires a driver before loading");
      await this.resources.lockResources(tx, { vehicleId: trip.vehicleId, driverId: trip.driverId });
      // A trip that is still planned before this one owns the truck first: the driver must finish it
      // (or the planner must move it) before Loading here starts.
      const earlier = await this.resources.earlierPlannedTrip(tx, {
        tripId,
        vehicleId: trip.vehicleId,
        driverId: trip.driverId,
        plannedDepartureAt: trip.plannedDepartureAt,
      });
      if (earlier) {
        throw new TmsDomainError("RESOURCE_NOT_READY", `Trip ${earlier.tripNumber} (${earlier.status}) is scheduled before this one`, {
          resource: "VEHICLE",
          conflictTrip: { tripId: earlier.tripId, tripNumber: earlier.tripNumber, status: earlier.status },
        });
      }
      const assignment = await this.resources.assertAssignment(tx, {
        vehicleId: trip.vehicleId,
        driverId: trip.driverId,
        originHubId: trip.originHubId,
        mode: "READY",
        plannedDepartureAt: trip.plannedDepartureAt,
        estimatedMinutes: trip.route?.estimatedMinutes ?? null,
        excludeTripId: tripId,
      });
      return tx.trip.update({
        where: { id: tripId },
        data: { status: "LOADING", resourceState: assignment.state },
        include: tripInclude,
      });
    });
  }

  /**
   * Packages the operator may add to this trip right now: stored at the trip's loading hub, in a
   * plannable status, weighed, free of another trip and on the same route. Uses the planning rules
   * so the picker can never offer a package that the add/scan step would reject.
   */
  async listPlanningCandidates(
    trip: { routeId: string; originHubId: string },
    query: { search?: string; page: number; pageSize: number },
  ) {
    const search = query.search?.trim();
    const where: Prisma.PackageWhereInput = {
      deletedAt: null,
      shipment: { deletedAt: null, status: { notIn: ["DELIVERED", "CANCELLED"] } },
      currentHubId: loadingHubOfTrip(trip),
      status: { in: PLANNABLE_PACKAGE_STATUSES },
      weightKg: { gt: 0 },
      currentTripId: null,
      tripPackages: { none: { status: { in: [...ACTIVE_PACKAGE_STATUSES] } } },
      events: {
        some: {
          eventType: "RECEIVED",
          hubId: loadingHubOfTrip(trip),
          status: "RECEIVED",
        },
      },
      AND: [
        { OR: [{ assignedRouteId: null }, { assignedRouteId: trip.routeId }] },
        ...(search
          ? [{ OR: [
              { trackingNumber: { contains: search, mode: "insensitive" as const } },
              { shipment: { trackingNumber: { contains: search, mode: "insensitive" as const } } },
            ] }]
          : []),
      ],
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.package.findMany({
        where,
        orderBy: { trackingNumber: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          shipment: { select: { id: true, trackingNumber: true, status: true } },
          currentHub: true,
          tripPackages: { where: { status: { in: [...ACTIVE_PACKAGE_STATUSES] } }, select: { tripId: true } },
          events: {
            where: { eventType: { in: [...PACKAGE_MOVEMENT_EVENTS] } },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { eventType: true, hubId: true },
          },
        },
      }),
      this.prisma.package.count({ where }),
    ]);
    return {
      items: items.filter((parcel) => evaluatePackagePlanning({
        id: parcel.id,
        trackingNumber: parcel.trackingNumber,
        currentHubId: parcel.currentHubId,
        currentTripId: parcel.currentTripId,
        assignedRouteId: parcel.assignedRouteId,
        status: parcel.status,
        weightKg: parcel.weightKg,
        receivedAtLoadingHub: parcel.events[0]?.eventType === "RECEIVED" &&
          parcel.events[0].hubId === loadingHubOfTrip(trip),
        shipmentStatus: parcel.shipment.status,
        otherTripIds: parcel.tripPackages.map((row) => row.tripId),
      }, trip) === null),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async scanLoad(tripId: string, trackingNumber: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "LOADING") throw new TmsDomainError("TRIP_NOT_LOADING", "Trip must be LOADING to scan packages");

      const lockedPackages = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "packages"
        WHERE "tracking_number" = ${trackingNumber}
        FOR UPDATE
      `;
      if (!lockedPackages.length) throw new TmsDomainError("PACKAGE_NOT_FOUND", "Package not found");
      const parcel = await tx.package.findUnique({
        where: { trackingNumber },
        include: {
          tripPackages: { where: { status: { in: [...ACTIVE_PACKAGE_STATUSES] } }, select: { tripId: true, status: true } },
          shipment: { select: { status: true } },
          events: {
            where: { eventType: { in: [...PACKAGE_MOVEMENT_EVENTS] } },
            orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { eventType: true, hubId: true },
          },
        },
      });
      if (!parcel) throw new TmsDomainError("PACKAGE_NOT_FOUND", "Package not found");

      const planned = await tx.tripPackage.findUnique({ where: { tripId_packageId: { tripId, packageId: parcel.id } } });
      if (!planned) throw new TmsDomainError("PACKAGE_NOT_PLANNED", "Package is not in this trip plan");
      if (planned.status === "LOADED") throw new TmsDomainError("PACKAGE_ALREADY_LOADED", "Package has already been loaded on this trip");
      if (planned.status !== "PLANNED") throw new TmsDomainError("PACKAGE_NOT_PLANNED", "Package is not in the active trip plan");

      if (parcel.currentTripId && parcel.currentTripId !== tripId) throw new TmsDomainError("PACKAGE_ALREADY_LOADED", "Package is already loaded on another active trip");
      if (parcel.assignedRouteId !== trip.routeId) throw new TmsDomainError("PACKAGE_ROUTE_MISMATCH", "Package is assigned to a different route");
      if (!parcel.weightKg || !parcel.weightKg.greaterThan(0)) throw new TmsDomainError("PACKAGE_WEIGHT_REQUIRED", "Package weight must be measured before loading");
      if (parcel.currentHubId !== trip.originHubId) throw new TmsDomainError("PACKAGE_NOT_AT_ORIGIN_HUB", "Package is not at the trip loading hub");
      if (
        parcel.status !== "RECEIVED" ||
        parcel.events[0]?.eventType !== "RECEIVED" ||
        parcel.events[0].hubId !== trip.originHubId
      ) {
        throw new TmsDomainError("PACKAGE_NOT_RECEIVED", "Package must be received at the trip loading hub before loading");
      }
      if (parcel.shipment.status === "DELIVERED" || parcel.shipment.status === "CANCELLED") {
        throw new TmsDomainError("PACKAGE_NOT_AVAILABLE", "Package status does not allow loading");
      }
      if (!LOADABLE_PACKAGE_STATUSES.includes(parcel.status)) throw new TmsDomainError("PACKAGE_NOT_AVAILABLE", "Package status does not allow loading");
      const otherAssignment = parcel.tripPackages.find((row) => row.tripId !== tripId);
      if (otherAssignment) {
        const code = otherAssignment.status === "LOADED"
          ? "PACKAGE_ALREADY_LOADED"
          : "PACKAGE_ALREADY_ASSIGNED";
        throw new TmsDomainError(code, "Package is already assigned to another active trip");
      }

      if (!trip.vehicleId) throw new TmsDomainError("VEHICLE_REQUIRED", "Trip requires a vehicle before loading");
      const vehicle = await tx.vehicle.findFirst({ where: { id: trip.vehicleId, isActive: true } });
      if (!vehicle) throw new TmsDomainError("VEHICLE_NOT_FOUND", "Active vehicle not found");

      const totalRows = await tx.$queryRaw<Array<{ total: Prisma.Decimal | null }>>`
        SELECT COALESCE(SUM(p."weight_kg"), 0) AS total
        FROM "trip_packages" tp
        JOIN "packages" p ON p."id" = tp."package_id"
        WHERE tp."trip_id" = ${trip.id}::uuid AND tp."status" = 'LOADED'`;
      const loadedWeight = (totalRows[0]?.total ?? new Prisma.Decimal(0)).add(parcel.weightKg);
      if (loadedWeight.greaterThan(vehicle.maxPayloadKg)) throw new TmsDomainError("VEHICLE_OVERLOAD", "Loaded package weight exceeds the vehicle payload");

      const now = new Date();
      await tx.tripPackage.update({
        where: { tripId_packageId: { tripId, packageId: parcel.id } },
        data: { status: "LOADED", loadedAt: now, loadedById: actorId },
      });
      await tx.package.update({
        where: { id: parcel.id },
        data: { status: "IN_TRANSIT", currentHubId: null, currentTripId: trip.id },
      });
      await tx.packageLocation.updateMany({
        where: { packageId: parcel.id, isCurrent: true },
        data: { isCurrent: false, removedAt: now },
      });
      await tx.packageEvent.create({
        data: {
          packageId: parcel.id,
          hubId: trip.originHubId,
          tripId: trip.id,
          eventType: "LOADED",
          status: "IN_TRANSIT",
          metadata: { actorId, trackingNumber },
        },
      });
      await tx.tripEvent.create({
        data: { tripId: trip.id, eventType: "SCANNED", note: `Loaded package ${trackingNumber}` },
      });
      // Any successful load changes the loaded/missing snapshot, invalidating prior approvals.
      await tx.tripDepartureApproval.updateMany({
        where: { tripId, planVersion: trip.planVersion, status: { in: ["PENDING", "APPROVED"] } },
        data: { status: "CANCELLED" },
      });

      const plannedCount = await tx.tripPackage.count({ where: { tripId, status: { in: [...ACTIVE_PACKAGE_STATUSES] } } });
      const loadedCount = await tx.tripPackage.count({ where: { tripId, status: "LOADED" } });
      return {
        tripId,
        packageId: parcel.id,
        trackingNumber,
        status: "LOADED" as const,
        loadedAt: now,
        loadedWeightKg: loadedWeight,
        remainingPayloadKg: vehicle.maxPayloadKg.sub(loadedWeight),
        vehicleMaxPayloadKg: vehicle.maxPayloadKg,
        plannedCount,
        loadedCount,
      };
    });
  }

  async arrive(tripId: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status === "ARRIVED") {
        const current = await tx.trip.findUniqueOrThrow({ where: { id: tripId }, select: { id: true, status: true, arrivedAt: true } });
        return current;
      }
      if (trip.status !== "DEPARTED") throw new TmsDomainError("TRIP_NOT_DEPARTED", "Trip must be DEPARTED to arrive");
      const now = new Date();
      const updated = await tx.trip.update({ where: { id: tripId }, data: { status: "ARRIVED", arrivedAt: now }, select: { id: true, status: true, arrivedAt: true } });
      await tx.tripEvent.create({ data: { tripId, eventType: "ARRIVED", note: "Trip arrived at destination hub" } });
      return updated;
    });
  }

  async startUnloading(tripId: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "ARRIVED") throw new TmsDomainError("TRIP_NOT_ARRIVED", "Trip must be ARRIVED to unload");
      const current = await tx.trip.findUniqueOrThrow({ where: { id: tripId }, select: { id: true, status: true, unloadingStartedAt: true } });
      if (current.unloadingStartedAt) return current;
      const now = new Date();
      return tx.trip.update({ where: { id: tripId }, data: { unloadingStartedAt: now }, select: { id: true, status: true, unloadingStartedAt: true } });
    });
  }

  async scanUnload(tripId: string, trackingNumber: string, input: { warehouseLocationId?: string; condition: "OK" | "DAMAGED"; note?: string }, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const trip = await this.lockTrip(tx, tripId);
      if (trip.status !== "ARRIVED") throw new TmsDomainError("TRIP_NOT_ARRIVED", "Trip must be ARRIVED to unload");
      const tripState = await tx.trip.findUniqueOrThrow({ where: { id: tripId }, select: { unloadingStartedAt: true, destinationHubId: true } });
      if (!tripState.unloadingStartedAt) throw new TmsDomainError("UNLOADING_NOT_STARTED", "Unloading session has not started");

      const parcel = await tx.package.findUnique({ where: { trackingNumber }, select: { id: true, currentTripId: true, currentHubId: true, status: true } });
      if (!parcel) throw new TmsDomainError("PACKAGE_NOT_FOUND", "Package not found");
      const planned = await tx.tripPackage.findUnique({ where: { tripId_packageId: { tripId, packageId: parcel.id } } });
      if (!planned) throw new TmsDomainError("PACKAGE_NOT_ON_TRIP", "Package is not on this trip");
      if (planned.status === "UNLOADED") throw new TmsDomainError("PACKAGE_ALREADY_UNLOADED", "Package has already been unloaded");
      if (planned.status !== "LOADED") throw new TmsDomainError("PACKAGE_NOT_ON_TRIP", "Package is not loaded on this trip");
      if (parcel.currentTripId !== tripId || parcel.currentHubId !== null) throw new TmsDomainError("PACKAGE_LOCATION_CONFLICT", "Package location conflicts with the unloading trip");

      const manifest = await tx.manifest.findFirst({
        where: { tripId, status: "DISPATCHED" },
        orderBy: { createdAt: "desc" },
        include: { items: { select: { packageId: true } } },
      });
      if (!manifest) throw new TmsDomainError("MANIFEST_REQUIRED", "A dispatched manifest is required");
      if (!manifest.items.some((item) => item.packageId === parcel.id)) throw new TmsDomainError("PACKAGE_NOT_IN_MANIFEST", "Package is not in the trip manifest");

      if (input.warehouseLocationId) {
        const location = await tx.warehouseLocation.findFirst({ where: { id: input.warehouseLocationId, hubId: tripState.destinationHubId, isActive: true }, select: { id: true } });
        if (!location) throw new TmsDomainError("WAREHOUSE_LOCATION_INVALID", "Warehouse location does not belong to the destination hub");
      }

      const now = new Date();
      const packageStatus: PackageStatus = input.condition === "DAMAGED" ? "DAMAGED" : "AT_HUB";
      await tx.tripPackage.update({ where: { tripId_packageId: { tripId, packageId: parcel.id } }, data: { status: "UNLOADED", unloadedAt: now } });
      await tx.package.update({ where: { id: parcel.id }, data: { currentTripId: null, currentHubId: tripState.destinationHubId, status: packageStatus } });
      await tx.packageLocation.updateMany({ where: { packageId: parcel.id, isCurrent: true }, data: { isCurrent: false, removedAt: now } });
      if (input.warehouseLocationId) {
        await tx.packageLocation.create({ data: { packageId: parcel.id, warehouseLocationId: input.warehouseLocationId } });
      }
      await tx.packageEvent.create({
        data: { packageId: parcel.id, hubId: tripState.destinationHubId, tripId, eventType: "UNLOADED", status: packageStatus, metadata: { actorId, condition: input.condition, note: input.note ?? null } },
      });
      if (input.condition === "DAMAGED") {
        await tx.packageEvent.create({
          data: { packageId: parcel.id, hubId: tripState.destinationHubId, tripId, eventType: "EXCEPTION", status: "DAMAGED", metadata: { actorId, note: input.note ?? null } },
        });
      }
      await tx.tripEvent.create({ data: { tripId, eventType: "UNLOADED", note: `Unloaded package ${trackingNumber}${input.condition === "DAMAGED" ? " (damaged)" : ""}` } });

      const manifestIds = manifest.items.map((item) => item.packageId);
      const unloadedCount = await tx.tripPackage.count({ where: { tripId, status: "UNLOADED", packageId: { in: manifestIds } } });
      const completed = unloadedCount === manifestIds.length;
      let manifestStatus: "DISPATCHED" | "RECEIVED" = "DISPATCHED";
      let tripStatus: "ARRIVED" | "CLOSED" = "ARRIVED";
      if (completed) {
        await tx.manifest.update({ where: { id: manifest.id }, data: { status: "RECEIVED", receivedAt: now } });
        await tx.trip.update({ where: { id: tripId }, data: { status: "CLOSED", unloadingCompletedAt: now, closedAt: now } });
        manifestStatus = "RECEIVED";
        tripStatus = "CLOSED";
      }
      return {
        tripId,
        packageId: parcel.id,
        trackingNumber,
        status: "UNLOADED" as const,
        packageStatus,
        condition: input.condition,
        unloadedAt: now,
        unloadedCount,
        manifestCount: manifestIds.length,
        remainingCount: manifestIds.length - unloadedCount,
        manifestStatus,
        tripStatus,
      };
    });
  }

  /**
   * Expected vs unloaded counts for the current dispatched manifest.
   * Missing, damaged and off-manifest packages are reported as exceptions instead of silently closing the trip.
   */
  async unloadReconciliation(tripId: string) {
    const [manifest, rows] = await Promise.all([
      this.prisma.manifest.findFirst({
        where: { tripId, status: { in: ["SEALED", "DISPATCHED", "RECEIVED"] } },
        orderBy: { createdAt: "desc" },
        include: { items: { select: { packageId: true } } },
      }),
      this.prisma.tripPackage.findMany({
        where: { tripId },
        select: { packageId: true, status: true, package: { select: { trackingNumber: true, status: true } } },
      }),
    ]);
    const expectedIds = new Set(manifest?.items.map((item) => item.packageId) ?? []);
    const expected = expectedIds.size ? rows.filter((row) => expectedIds.has(row.packageId)) : rows;
    const unloaded = expected.filter((row) => row.status === "UNLOADED");
    const missing = expected.filter((row) => row.status === "LOADED");
    const damaged = unloaded.filter((row) => row.package.status === "DAMAGED");
    const unexpected = rows.filter((row) => row.status === "UNLOADED" && expectedIds.size > 0 && !expectedIds.has(row.packageId));
    return {
      manifestId: manifest?.id ?? null,
      manifestNumber: manifest?.manifestNumber ?? null,
      manifestStatus: manifest?.status ?? null,
      expectedCount: expected.length,
      unloadedCount: unloaded.length,
      remainingCount: missing.length,
      damagedCount: damaged.length,
      unexpectedCount: unexpected.length,
      missingTrackingNumbers: missing.map((row) => row.package.trackingNumber),
      damagedTrackingNumbers: damaged.map((row) => row.package.trackingNumber),
      unexpectedTrackingNumbers: unexpected.map((row) => row.package.trackingNumber),
      hasException: damaged.length > 0 || unexpected.length > 0,
      complete: expected.length > 0 && missing.length === 0 && damaged.length === 0 && unexpected.length === 0,
    };
  }

  /**
   * Loading/unloading counters for one trip.
   * planned = every package planned on the trip (still to load + already loaded), matching the
   * departure readiness endpoint, so a progress bar can never use two different denominators.
   */
  async loadSummary(tripId: string) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: { vehicle: true, packages: { include: { package: { select: { weightKg: true } } } } },
    });
    if (!trip) throw new TmsDomainError("TRIP_NOT_FOUND", "Trip not found");
    const zero = () => new Prisma.Decimal(0);
    const counts = { plannedCount: 0, remainingCount: 0, loadedCount: 0, unloadedCount: 0, totalCount: 0 };
    const weights = { plannedWeightKg: zero(), loadedWeightKg: zero(), totalWeightKg: zero() };
    for (const row of trip.packages) {
      const weight = row.package.weightKg;
      if (row.status === "PLANNED" || row.status === "LOADED") {
        counts.plannedCount += 1;
        if (weight) weights.plannedWeightKg = weights.plannedWeightKg.add(weight);
      }
      if (row.status === "PLANNED") counts.remainingCount += 1;
      if (row.status === "LOADED") counts.loadedCount += 1;
      if (row.status === "UNLOADED") counts.unloadedCount += 1;
      if (row.status === "PLANNED" || row.status === "LOADED" || row.status === "UNLOADED") {
        counts.totalCount += 1;
        if (weight) weights.totalWeightKg = weights.totalWeightKg.add(weight);
      }
      if (row.status === "LOADED" && weight) weights.loadedWeightKg = weights.loadedWeightKg.add(weight);
    }
    const maxPayloadKg = trip.vehicle?.maxPayloadKg ?? zero();
    return {
      tripId: trip.id,
      status: trip.status,
      planVersion: trip.planVersion,
      vehicleId: trip.vehicleId,
      maxPayloadKg,
      ...counts,
      ...weights,
      remainingPayloadKg: Prisma.Decimal.max(maxPayloadKg.sub(weights.loadedWeightKg), zero()),
    };
  }

  private async lockTrip(tx: Prisma.TransactionClient, tripId: string): Promise<TripPlanRow> {
    await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${tripId}::uuid FOR UPDATE`;
    const trip = await tx.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true, routeId: true, vehicleId: true, driverId: true, originHubId: true, destinationHubId: true, planVersion: true, status: true,
        plannedDepartureAt: true, resourceState: true,
        route: { select: { estimatedMinutes: true } },
      },
    });
    if (!trip) throw new TmsDomainError("TRIP_NOT_FOUND", "Trip not found");
    return trip;
  }

  private async appendPackages(tx: Prisma.TransactionClient, trip: { id: string; vehicleId: string | null; routeId: string; originHubId: string }, packageIds: string[]): Promise<void> {
    if (!trip.vehicleId) throw new TmsDomainError("VEHICLE_REQUIRED", "Trip requires a vehicle before planning packages");
    const vehicle = await tx.vehicle.findFirst({ where: { id: trip.vehicleId, isActive: true } });
    if (!vehicle) throw new TmsDomainError("VEHICLE_NOT_FOUND", "Active vehicle not found");

    if (packageIds.length) {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "packages"
        WHERE "id" IN (${Prisma.join(packageIds.map((id) => Prisma.sql`${id}::uuid`))})
        ORDER BY "id"
        FOR UPDATE
      `;
    }
    const packages = await tx.package.findMany({
      where: { id: { in: packageIds }, deletedAt: null, shipment: { deletedAt: null, status: { notIn: ["DELIVERED", "CANCELLED"] } } },
      include: {
        tripPackages: { where: { status: { in: [...ACTIVE_PACKAGE_STATUSES] } }, select: { tripId: true } },
        shipment: { select: { status: true } },
        events: {
          where: { eventType: { in: [...PACKAGE_MOVEMENT_EVENTS] } },
          orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { eventType: true, hubId: true },
        },
      },
    });
    const found = new Set(packages.map((parcel) => parcel.id));
    const missing = packageIds.filter((packageId) => !found.has(packageId));
    if (missing.length) {
      throw new TmsDomainError("PACKAGE_NOT_FOUND", "One or more packages were not found", {
        packages: missing.map((packageId) => ({ packageId, trackingNumber: null, code: "PACKAGE_NOT_FOUND", message: "Package not found" })),
      });
    }

    // Every package is checked before anything is written, so one bad package rejects the whole
    // batch. The same rules run when a trip is created with packages and when packages are appended.
    const issues = packages
      .map((parcel) => evaluatePackagePlanning({
        id: parcel.id,
        trackingNumber: parcel.trackingNumber,
        currentHubId: parcel.currentHubId,
        currentTripId: parcel.currentTripId,
        assignedRouteId: parcel.assignedRouteId,
        status: parcel.status,
        weightKg: parcel.weightKg,
        receivedAtLoadingHub: parcel.events[0]?.eventType === "RECEIVED" &&
          parcel.events[0].hubId === loadingHubOfTrip(trip),
        shipmentStatus: parcel.shipment.status,
        otherTripIds: parcel.tripPackages.map((row) => row.tripId).filter((tripId) => tripId !== trip.id),
      }, trip))
      .filter((issue): issue is PackagePlanningIssue => issue !== null);
    if (issues.length) {
      const first = issues[0]!;
      throw new TmsDomainError(
        first.code,
        issues.length === 1 ? first.message : `${issues.length} packages cannot be planned on this trip`,
        { packages: issues },
      );
    }

    await tx.package.updateMany({ where: { id: { in: packageIds }, assignedRouteId: null }, data: { assignedRouteId: trip.routeId } });
    try {
      await tx.tripPackage.createMany({ data: packageIds.map((packageId) => ({ tripId: trip.id, packageId, status: "PLANNED" })) });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new TmsDomainError("PACKAGE_ALREADY_ASSIGNED", "Package is already planned on an active trip");
      }
      throw error;
    }
  }
}
