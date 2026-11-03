import { Prisma, type PrismaClient } from "@prisma/client";
import { orderByFrom, type SortOrder } from "../../../shared/utils/table-query.js";
import type { CreateDriverInput, CreateVehicleInput, ListDriversQuery, ListLinkableUsersQuery, ListVehiclesQuery, UpdateDriverInput, UpdateVehicleInput } from "../dtos/fleet.dto.js";

/** Columns the driver list and the driver detail share, including the linked login account. */
const driverInclude = {
  user: { select: { id: true, email: true, fullName: true, status: true } },
} satisfies Prisma.DriverInclude;

/** Account columns offered when linking a driver, never a password or a role list. */
const linkableUserSelect = { id: true, email: true, fullName: true, status: true } as const;

export class FleetRepository {
  constructor(private readonly prisma: PrismaClient) {}

  createVehicle(input: CreateVehicleInput) {
    return this.prisma.vehicle.create({
      data: {
        plateNumber: input.plateNumber,
        type: input.type,
        ownership: input.ownership,
        maxPayloadKg: new Prisma.Decimal(input.maxPayloadKg),
        currentHubId: input.currentHubId ?? null,
      },
    });
  }
  hubExists(hubId: string) { return this.prisma.hub.findFirst({ where: { id: hubId, isActive: true }, select: { id: true } }); }
  updateVehicle(id: string, input: UpdateVehicleInput) {
    const { maxPayloadKg, ...fields } = input;
    return this.prisma.vehicle.update({
      where: { id },
      data: {
        ...fields,
        ...(maxPayloadKg !== undefined ? { maxPayloadKg: new Prisma.Decimal(maxPayloadKg) } : {}),
      },
    });
  }
  async hasActiveTrips(vehicleId: string) {
    const count = await this.prisma.trip.count({
      where: { vehicleId, status: { in: ["PLANNED", "LOADING", "DEPARTED", "ARRIVED"] } },
    });
    return count > 0;
  }
  findActiveUser(id: string) { return this.prisma.user.findFirst({ where: { id, status: "ACTIVE" }, select: linkableUserSelect }); }
  findDriverByUserId(userId: string, exceptDriverId?: string) {
    return this.prisma.driver.findFirst({
      where: { userId, ...(exceptDriverId ? { id: { not: exceptDriverId } } : {}) },
      select: { id: true, code: true, fullName: true },
    });
  }
  /** Active accounts that no driver profile uses yet, so the picker cannot offer a taken account. */
  async listLinkableUsers(input: ListLinkableUsersQuery) {
    return this.prisma.user.findMany({
      where: {
        status: "ACTIVE",
        driverProfile: { is: null },
        ...(input.search
          ? { OR: [
              { email: { contains: input.search, mode: "insensitive" } },
              { fullName: { contains: input.search, mode: "insensitive" } },
            ] }
          : {}),
      },
      orderBy: { email: "asc" },
      take: 50,
      select: linkableUserSelect,
    });
  }
  getVehicle(id: string) { return this.prisma.vehicle.findUnique({ where: { id } }); }
  async listVehicles(input: ListVehiclesQuery) {
    const where: Prisma.VehicleWhereInput = {
      isActive: input.isActive ?? true,
      ...(input.ownership ? { ownership: input.ownership } : {}),
      ...(input.search
        ? { OR: [
            { plateNumber: { contains: input.search, mode: "insensitive" } },
            { type: { contains: input.search, mode: "insensitive" } },
          ] }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.vehicle.findMany({
        where,
        orderBy: orderByFrom<Prisma.VehicleOrderByWithRelationInput>(
          input,
          {
            plateNumber: (order: SortOrder) => ({ plateNumber: order }),
            type: (order: SortOrder) => ({ type: order }),
            maxPayloadKg: (order: SortOrder) => ({ maxPayloadKg: order }),
          },
          () => ({ plateNumber: "asc" }),
        ),
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    return { items, total, page: input.page, pageSize: input.pageSize };
  }

  createDriver(input: CreateDriverInput) {
    return this.prisma.driver.create({
      data: {
        code: input.code,
        fullName: input.fullName,
        phone: input.phone,
        licenseNumber: input.licenseNumber,
        userId: input.userId,
      },
      include: driverInclude,
    });
  }
  updateDriver(id: string, input: UpdateDriverInput) {
    return this.prisma.driver.update({ where: { id }, data: input, include: driverInclude });
  }
  getDriver(id: string) { return this.prisma.driver.findUnique({ where: { id }, include: driverInclude }); }
  async listDrivers(input: ListDriversQuery) {
    const where: Prisma.DriverWhereInput = {
      isActive: true,
      ...(input.search
        ? { OR: [
            { code: { contains: input.search, mode: "insensitive" } },
            { fullName: { contains: input.search, mode: "insensitive" } },
            { phone: { contains: input.search } },
          ] }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.driver.findMany({
        where,
        include: driverInclude,
        orderBy: orderByFrom<Prisma.DriverOrderByWithRelationInput>(
          input,
          {
            code: (order: SortOrder) => ({ code: order }),
            fullName: (order: SortOrder) => ({ fullName: order }),
          },
          () => ({ code: "asc" }),
        ),
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.prisma.driver.count({ where }),
    ]);
    return { items, total, page: input.page, pageSize: input.pageSize };
  }
}
