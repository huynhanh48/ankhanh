import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { FleetService } from "../../../src/modules/fleet/services/fleet.service.js";

const accountId = "11111111-2222-4333-8444-555555555555";
const context = { actorId: "user-1" };
const driverRow = { id: "driver-1", code: "DRV-1", fullName: "Nguyen Van A", userId: accountId, user: { id: accountId, email: "driver@ankhanh.vn", fullName: "Nguyen Van A", status: "ACTIVE" } };

const serviceWith = (repository: Record<string, unknown>) =>
  new FleetService(repository as never, { record: vi.fn() } as never);

describe("FleetService driver account link", () => {
  it("creates a driver linked to an active, unused account", async () => {
    const repository = {
      findActiveUser: vi.fn().mockResolvedValue({ id: accountId }),
      findDriverByUserId: vi.fn().mockResolvedValue(null),
      createDriver: vi.fn().mockResolvedValue(driverRow),
    };
    const audit = { record: vi.fn() };
    const service = new FleetService(repository as never, audit as never);

    const driver = await service.createDriver({ code: "DRV-1", fullName: "Nguyen Van A", userId: accountId }, context);

    expect(driver.userId).toBe(accountId);
    expect(repository.createDriver).toHaveBeenCalledWith(expect.objectContaining({ userId: accountId }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "DRIVER_CREATED", metadata: { userId: accountId } }));
  });

  it("creates a driver without an account", async () => {
    const repository = { findActiveUser: vi.fn(), findDriverByUserId: vi.fn(), createDriver: vi.fn().mockResolvedValue({ id: "driver-1", userId: null }) };
    const service = serviceWith(repository);

    await service.createDriver({ code: "DRV-2", fullName: "Tran Van B" }, context);

    expect(repository.findActiveUser).not.toHaveBeenCalled();
    expect(repository.createDriver).toHaveBeenCalledWith({ code: "DRV-2", fullName: "Tran Van B" });
  });

  it("refuses a missing or inactive account", async () => {
    const repository = { findActiveUser: vi.fn().mockResolvedValue(null), findDriverByUserId: vi.fn(), createDriver: vi.fn() };
    const service = serviceWith(repository);

    await expect(service.createDriver({ code: "DRV-1", fullName: "Nguyen Van A", userId: accountId }, context)).rejects.toMatchObject({
      statusCode: 409,
      code: "DRIVER_ACCOUNT_UNAVAILABLE",
    });
    expect(repository.createDriver).not.toHaveBeenCalled();
  });

  it("refuses an account another driver already uses", async () => {
    const repository = {
      findActiveUser: vi.fn().mockResolvedValue({ id: accountId }),
      findDriverByUserId: vi.fn().mockResolvedValue({ id: "driver-9", code: "DRV-9", fullName: "Le Van C" }),
      createDriver: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.createDriver({ code: "DRV-1", fullName: "Nguyen Van A", userId: accountId }, context)).rejects.toMatchObject({
      statusCode: 409,
      code: "DRIVER_ACCOUNT_TAKEN",
    });
    expect(repository.createDriver).not.toHaveBeenCalled();
  });

  it("still reports duplicate driver codes from the database", async () => {
    const repository = {
      findActiveUser: vi.fn(),
      findDriverByUserId: vi.fn(),
      createDriver: vi.fn().mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" })),
    };
    const service = serviceWith(repository);

    await expect(service.createDriver({ code: "DRV-1", fullName: "Nguyen Van A" }, context)).rejects.toMatchObject({ code: "DRIVER_EXISTS" });
  });

  it("lists the accounts that can still be linked", async () => {
    const repository = { listLinkableUsers: vi.fn().mockResolvedValue([{ id: accountId, email: "driver@ankhanh.vn" }]) };
    const service = serviceWith(repository);

    await expect(service.listLinkableUsers({ search: "driver" })).resolves.toHaveLength(1);
    expect(repository.listLinkableUsers).toHaveBeenCalledWith({ search: "driver" });
  });

  it("updates a driver account link and records the change", async () => {
    const nextAccountId = "22222222-2222-4333-8444-555555555555";
    const updated = { ...driverRow, userId: nextAccountId };
    const repository = {
      getDriver: vi.fn().mockResolvedValue(driverRow),
      findActiveUser: vi.fn().mockResolvedValue({ id: nextAccountId }),
      findDriverByUserId: vi.fn().mockResolvedValue(null),
      updateDriver: vi.fn().mockResolvedValue(updated),
    };
    const audit = { record: vi.fn() };
    const service = new FleetService(repository as never, audit as never);

    await expect(service.updateDriver("driver-1", { userId: nextAccountId }, context)).resolves.toEqual(updated);
    expect(repository.findDriverByUserId).toHaveBeenCalledWith(nextAccountId, "driver-1");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "DRIVER_UPDATED",
      metadata: { previousUserId: accountId, userId: nextAccountId },
    }));
  });

  it("allows clearing a driver account link", async () => {
    const repository = {
      getDriver: vi.fn().mockResolvedValue(driverRow),
      findActiveUser: vi.fn(),
      updateDriver: vi.fn().mockResolvedValue({ ...driverRow, userId: null }),
    };
    const service = serviceWith(repository);

    await service.updateDriver("driver-1", { userId: null }, context);

    expect(repository.findActiveUser).not.toHaveBeenCalled();
    expect(repository.updateDriver).toHaveBeenCalledWith("driver-1", { userId: null });
  });

  it("refuses linking an account used by another driver", async () => {
    const repository = {
      getDriver: vi.fn().mockResolvedValue(driverRow),
      findActiveUser: vi.fn().mockResolvedValue({ id: accountId }),
      findDriverByUserId: vi.fn().mockResolvedValue({ id: "driver-9", code: "DRV-9" }),
      updateDriver: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.updateDriver("driver-1", { userId: accountId }, context)).rejects.toMatchObject({
      code: "DRIVER_ACCOUNT_TAKEN",
    });
    expect(repository.updateDriver).not.toHaveBeenCalled();
  });
});

describe("FleetService vehicle ownership", () => {
  it("passes the truck kind through and audits it", async () => {
    const repository = { createVehicle: vi.fn().mockResolvedValue({ id: "vehicle-1", ownership: "EXTERNAL" }) };
    const audit = { record: vi.fn() };
    const service = new FleetService(repository as never, audit as never);

    const vehicle = await service.createVehicle({ plateNumber: "29A-123", type: "Truck", ownership: "EXTERNAL", maxPayloadKg: "5.5" }, context);

    expect(vehicle.ownership).toBe("EXTERNAL");
    expect(repository.createVehicle).toHaveBeenCalledWith(expect.objectContaining({ ownership: "EXTERNAL" }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "VEHICLE_CREATED" }));
  });

  it("updates vehicle details and records the changed fields", async () => {
    const vehicle = {
      id: "vehicle-1",
      plateNumber: "29A-123",
      type: "Truck",
      ownership: "COMPANY",
      maxPayloadKg: new Prisma.Decimal("20"),
    };
    const updated = { ...vehicle, plateNumber: "29A-456" };
    const repository = {
      getVehicle: vi.fn().mockResolvedValue(vehicle),
      updateVehicle: vi.fn().mockResolvedValue(updated),
      hasActiveTrips: vi.fn(),
    };
    const audit = { record: vi.fn() };
    const service = new FleetService(repository as never, audit as never);

    await expect(service.updateVehicle("vehicle-1", { plateNumber: "29A-456" }, context)).resolves.toEqual(updated);
    expect(repository.updateVehicle).toHaveBeenCalledWith("vehicle-1", { plateNumber: "29A-456" });
    expect(repository.hasActiveTrips).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "VEHICLE_UPDATED",
      metadata: expect.objectContaining({ changedFields: ["plateNumber"] }),
    }));
  });

  it("does not change payload capacity while the vehicle has an active trip", async () => {
    const repository = {
      getVehicle: vi.fn().mockResolvedValue({ maxPayloadKg: new Prisma.Decimal("20") }),
      hasActiveTrips: vi.fn().mockResolvedValue(true),
      updateVehicle: vi.fn(),
    };
    const service = serviceWith(repository);

    await expect(service.updateVehicle("vehicle-1", { maxPayloadKg: "19.5" }, context)).rejects.toMatchObject({
      code: "VEHICLE_CAPACITY_IN_USE",
      statusCode: 409,
    });
    expect(repository.updateVehicle).not.toHaveBeenCalled();
  });
});
