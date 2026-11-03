import { Prisma } from "@prisma/client";
import type { AuditService } from "../../audit/services/audit.service.js";
import type { CreateDriverInput, CreateVehicleInput, ListDriversQuery, ListLinkableUsersQuery, ListVehiclesQuery, UpdateDriverInput, UpdateVehicleInput } from "../dtos/fleet.dto.js";
import { fleetConflict, fleetNotFound } from "../fleet.errors.js";
import { FleetRepository } from "../repositories/fleet.repository.js";

type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };
const unique = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

export class FleetService {
  constructor(private readonly repository: FleetRepository, private readonly audit: AuditService) {}

  /** The stored truck position must be a real, active hub. */
  private async assertHub(hubId: string | null | undefined) {
    if (hubId && !await this.repository.hubExists(hubId)) {
      throw fleetConflict("Active hub not found for the vehicle position", "VEHICLE_HUB_INVALID");
    }
  }

  async createVehicle(input: CreateVehicleInput, context: Context) {
    await this.assertHub(input.currentHubId);
    try {
      const vehicle = await this.repository.createVehicle(input);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "VEHICLE_CREATED", entityType: "vehicle", entityId: vehicle.id });
      return vehicle;
    } catch (error) {
      if (unique(error)) throw fleetConflict("Vehicle plate number already exists", "VEHICLE_EXISTS");
      throw error;
    }
  }
  async updateVehicle(id: string, input: UpdateVehicleInput, context: Context) {
    const existing = await this.repository.getVehicle(id);
    if (!existing) throw fleetNotFound("Vehicle not found");
    await this.assertHub(input.currentHubId);
    if (
      input.maxPayloadKg !== undefined
      && !new Prisma.Decimal(input.maxPayloadKg).equals(existing.maxPayloadKg)
      && await this.repository.hasActiveTrips(id)
    ) {
      throw fleetConflict(
        "Vehicle payload cannot be changed while it has an active trip",
        "VEHICLE_CAPACITY_IN_USE",
      );
    }
    try {
      const vehicle = await this.repository.updateVehicle(id, input);
      await this.audit.record({
        actorId: context.actorId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        action: "VEHICLE_UPDATED",
        entityType: "vehicle",
        entityId: id,
        metadata: { changedFields: Object.keys(input), previousPlateNumber: existing.plateNumber, plateNumber: vehicle.plateNumber },
      });
      return vehicle;
    } catch (error) {
      if (unique(error)) throw fleetConflict("Vehicle plate number already exists", "VEHICLE_EXISTS");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
        throw fleetNotFound("Vehicle not found");
      }
      throw error;
    }
  }
  async getVehicle(id: string) { const vehicle = await this.repository.getVehicle(id); if (!vehicle) throw fleetNotFound("Vehicle not found"); return vehicle; }
  listVehicles(input: ListVehiclesQuery) { return this.repository.listVehicles(input); }

  /**
   * A driver may be linked to the login account used on the mobile pages. The account must be
   * active and free: one account drives exactly one driver profile.
   */
  async createDriver(input: CreateDriverInput, context: Context) {
    if (input.userId) {
      if (!await this.repository.findActiveUser(input.userId)) {
        throw fleetConflict("The linked account must be an active user", "DRIVER_ACCOUNT_UNAVAILABLE");
      }
      const linked = await this.repository.findDriverByUserId(input.userId);
      if (linked) throw fleetConflict(`That account is already linked to driver ${linked.code}`, "DRIVER_ACCOUNT_TAKEN");
    }
    try {
      const driver = await this.repository.createDriver(input);
      await this.audit.record({
        actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent,
        action: "DRIVER_CREATED", entityType: "driver", entityId: driver.id,
        metadata: { userId: input.userId ?? null },
      });
      return driver;
    } catch (error) {
      if (unique(error)) throw fleetConflict("Driver code or license number already exists", "DRIVER_EXISTS");
      throw error;
    }
  }
  async updateDriver(id: string, input: UpdateDriverInput, context: Context) {
    const existing = await this.repository.getDriver(id);
    if (!existing) throw fleetNotFound("Driver not found");
    if (input.userId) {
      if (!await this.repository.findActiveUser(input.userId)) {
        throw fleetConflict("The linked account must be an active user", "DRIVER_ACCOUNT_UNAVAILABLE");
      }
      const linked = await this.repository.findDriverByUserId(input.userId, id);
      if (linked) throw fleetConflict(`That account is already linked to driver ${linked.code}`, "DRIVER_ACCOUNT_TAKEN");
    }
    try {
      const driver = await this.repository.updateDriver(id, input);
      await this.audit.record({
        actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent,
        action: "DRIVER_UPDATED", entityType: "driver", entityId: id,
        metadata: { previousUserId: existing.userId, userId: driver.userId },
      });
      return driver;
    } catch (error) {
      if (unique(error)) {
        if (input.userId && await this.repository.findDriverByUserId(input.userId, id)) {
          throw fleetConflict("That account is already linked to another driver", "DRIVER_ACCOUNT_TAKEN");
        }
        throw fleetConflict("Driver code or license number already exists", "DRIVER_EXISTS");
      }
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2025") {
        throw fleetNotFound("Driver not found");
      }
      throw error;
    }
  }
  async getDriver(id: string) { const driver = await this.repository.getDriver(id); if (!driver) throw fleetNotFound("Driver not found"); return driver; }
  listDrivers(input: ListDriversQuery) { return this.repository.listDrivers(input); }
  /** Active accounts without a driver profile, for the "Thêm tài xế" account picker. */
  listLinkableUsers(input: ListLinkableUsersQuery) { return this.repository.listLinkableUsers(input); }
}
