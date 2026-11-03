import { describe, expect, it } from "vitest";
import { addTripPackagesDto, createRouteDto, createTripDto, transferOptionsQueryDto, updateTripDto } from "../../../src/modules/tms/dtos/tms.dto.js";

const hubA = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";
const hubB = "7a3e2efb-7d7f-44d4-b84f-b5b3bdbfe3a7";

describe("TMS decimal validation", () => {
  it("accepts decimal route distance with two fraction digits", () => {
    const route = createRouteDto.parse({ code: "R1", name: "Route 1", originHubId: hubA, destinationHubId: hubB, distanceKm: "900.50" });
    expect(route.distanceKm).toBe("900.50");
  });
  it("rejects route distance with three fraction digits", () => {
    expect(() => createRouteDto.parse({ code: "R1", name: "Route 1", originHubId: hubA, destinationHubId: hubB, distanceKm: "900.501" })).toThrow();
  });
  it("de-duplicates planned package ids", () => {
    const trip = createTripDto.parse({ routeId: hubA, vehicleId: hubB, driverId: hubA, packageIds: [hubA, hubA] });
    expect(trip.packageIds).toEqual([hubA]);
  });
  it("validates the route leg and permits clearing the planned departure time", () => {
    expect(updateTripDto.parse({
      routeId: hubA,
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [hubA, hubA],
      plannedDepartureAt: null,
    })).toMatchObject({
      routeId: hubA,
      originHubId: hubA,
      destinationHubId: hubB,
      packageIds: [hubA],
      plannedDepartureAt: null,
    });
    expect(() => updateTripDto.parse({
      routeId: hubA,
      originHubId: hubA,
    })).toThrow();
  });
  it("requires a reason when packages are added to an existing trip plan", () => {
    expect(() => addTripPackagesDto.parse({ packageIds: [hubA] })).toThrow();
    expect(addTripPackagesDto.parse({
      packageIds: [hubA],
      reason: "Điều chuyển kiện",
    })).toMatchObject({ packageIds: [hubA], reason: "Điều chuyển kiện" });
  });
  it("requires a different destination hub for transfer options", () => {
    expect(() => transferOptionsQueryDto.parse({
      originHubId: hubA,
      destinationHubId: hubA,
    })).toThrow();
    expect(transferOptionsQueryDto.parse({
      originHubId: hubA,
      destinationHubId: hubB,
    })).toMatchObject({ originHubId: hubA, destinationHubId: hubB });
  });
});
