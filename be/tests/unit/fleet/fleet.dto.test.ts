import { describe, expect, it } from "vitest";
import { createDriverDto, createVehicleDto, listVehiclesQueryDto, updateDriverDto, updateVehicleDto } from "../../../src/modules/fleet/dtos/fleet.dto.js";

describe("Fleet vehicle payload validation", () => {
  it("accepts Decimal(12,3) payload text", () => {
    expect(createVehicleDto.parse({ plateNumber: "29A-1", type: "Truck", ownership: "COMPANY", maxPayloadKg: "20.000" }).maxPayloadKg).toBe("20.000");
  });
  it("rejects zero and more than three fraction digits", () => {
    expect(() => createVehicleDto.parse({ plateNumber: "29A-1", type: "Truck", ownership: "COMPANY", maxPayloadKg: "0" })).toThrow();
    expect(() => createVehicleDto.parse({ plateNumber: "29A-1", type: "Truck", ownership: "COMPANY", maxPayloadKg: "20.0001" })).toThrow();
  });
  it("requires the truck to be a company or an external vehicle", () => {
    expect(createVehicleDto.parse({ plateNumber: "29A-2", type: "Truck", ownership: "EXTERNAL", maxPayloadKg: "5" }).ownership).toBe("EXTERNAL");
    expect(() => createVehicleDto.parse({ plateNumber: "29A-2", type: "Truck", maxPayloadKg: "5" })).toThrow();
    expect(() => createVehicleDto.parse({ plateNumber: "29A-2", type: "Truck", ownership: "RENTED", maxPayloadKg: "5" })).toThrow();
  });
  it("filters the vehicle list by ownership", () => {
    expect(listVehiclesQueryDto.parse({ ownership: "EXTERNAL" }).ownership).toBe("EXTERNAL");
    expect(listVehiclesQueryDto.parse({}).ownership).toBeUndefined();
  });
  it("allows partial vehicle updates but rejects an empty update", () => {
    expect(updateVehicleDto.parse({ plateNumber: "29A-2" })).toEqual({ plateNumber: "29A-2" });
    expect(() => updateVehicleDto.parse({})).toThrow();
  });
});

describe("Fleet driver payload validation", () => {
  it("accepts a driver without a login account", () => {
    expect(createDriverDto.parse({ code: "DRV-1", fullName: "Nguyen Van A" }).userId).toBeUndefined();
  });
  it("accepts the account the driver signs in with", () => {
    const parsed = createDriverDto.parse({ code: "DRV-1", fullName: "Nguyen Van A", userId: "11111111-2222-4333-8444-555555555555" });
    expect(parsed.userId).toBe("11111111-2222-4333-8444-555555555555");
  });
  it("rejects a malformed account id", () => {
    expect(() => createDriverDto.parse({ code: "DRV-1", fullName: "Nguyen Van A", userId: "not-a-uuid" })).toThrow();
  });
  it("allows updating or clearing the linked account", () => {
    expect(updateDriverDto.parse({ userId: "11111111-2222-4333-8444-555555555555" }).userId)
      .toBe("11111111-2222-4333-8444-555555555555");
    expect(updateDriverDto.parse({ userId: null }).userId).toBeNull();
    expect(() => updateDriverDto.parse({})).toThrow();
  });
});
