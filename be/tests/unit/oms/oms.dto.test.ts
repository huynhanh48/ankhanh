import { describe, expect, it } from "vitest";
import { createPackageDto, listPackagesQueryDto, listShipmentsQueryDto, updateMeasurementsDto } from "../../../src/modules/oms/dtos/oms.dto.js";

const hubId = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";

describe("OMS measurement validation", () => {
  it("preserves decimal measurement strings without converting through Number", () => {
    const result = updateMeasurementsDto.parse({ weightKg: "12.345", lengthCm: "10.50" });
    expect(result.weightKg).toBe("12.345");
    expect(result.lengthCm).toBe("10.50");
  });

  it.each(["0", "-1", "12.3456", "1e3", "1.", ".1"])('rejects invalid or non-positive weights: %s', (weightKg) => {
    expect(() => updateMeasurementsDto.parse({ weightKg })).toThrow();
  });

  it.each(["0", "-5", "4.1234", "2e2"])('rejects invalid dimensions: %s', (lengthCm) => {
    expect(() => updateMeasurementsDto.parse({ lengthCm })).toThrow();
  });

  it("requires hub when a warehouse location is supplied", () => {
    expect(() => createPackageDto.parse({ warehouseLocationId: hubId })).toThrow();
  });

  it("uses safe paginated defaults for shipment and package lists", () => {
    expect(listShipmentsQueryDto.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(listPackagesQueryDto.parse({})).toEqual({ page: 1, pageSize: 25 });
  });

  it("validates optional shipment and package list filters", () => {
    expect(listShipmentsQueryDto.parse({ search: "SHP", status: "IN_TRANSIT" })).toMatchObject({
      search: "SHP",
      status: "IN_TRANSIT",
    });
    expect(listPackagesQueryDto.parse({ search: "PKG", status: "AT_HUB" })).toMatchObject({
      search: "PKG",
      status: "AT_HUB",
    });
    expect(() => listShipmentsQueryDto.parse({ pageSize: 101 })).toThrow();
    expect(() => listPackagesQueryDto.parse({ status: "UNKNOWN" })).toThrow();
  });
});
