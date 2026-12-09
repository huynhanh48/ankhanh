import { describe, expect, it } from "vitest";
import { packageVolumeCbm } from "../../../src/shared/utils/package-volume.js";
import { createPackageDto, createShipmentDto, updateMeasurementsDto } from "../../../src/modules/oms/dtos/oms.dto.js";

describe("Declared and measured package volume", () => {
  it("converts centimetres to cubic metres with exact decimal arithmetic", () => {
    expect(packageVolumeCbm({ lengthCm: "12.34", widthCm: "56.78", heightCm: "90.12" })?.toString()).toBe("0.063143947824");
  });
  it("prefers declared m3, and falls back to dimensions when cleared", () => {
    const dimensions = { lengthCm: "100", widthCm: "100", heightCm: "100" };
    expect(packageVolumeCbm({ ...dimensions, volumeCbm: "1.25" })?.toString()).toBe("1.25");
    expect(packageVolumeCbm({ ...dimensions, volumeCbm: null })?.toString()).toBe("1");
    expect(packageVolumeCbm({ lengthCm: "100" })).toBeNull();
  });
  it.each(["0", "-1", "0.0000001", "1000000000000", "1e3"])("rejects invalid m3 %s", (volumeCbm) => {
    expect(createPackageDto.safeParse({ volumeCbm }).success).toBe(false);
  });
  it("accepts direct m3 without dimensions and allows clearing on edit", () => {
    expect(createPackageDto.parse({ volumeCbm: "0.000001" }).volumeCbm).toBe("0.000001");
    expect(updateMeasurementsDto.parse({ volumeCbm: null }).volumeCbm).toBeNull();
  });
  it("accepts international customer and pickup/delivery address snapshots without Vietnam codes", () => {
    const result = createShipmentDto.parse({
      sender: { name: "Sender", phone: "+1 202 555 0100", address: "10 Main St, Seattle WA 98101, United States" },
      recipient: { name: "Recipient", phone: "+81 90 1234 5678", address: "1 Chiyoda, Tokyo 100-0001, Japan" },
      originAddress: "10 Main St, Seattle WA 98101, United States",
      destinationAddress: "1 Chiyoda, Tokyo 100-0001, Japan",
    });
    expect(result.destinationAddress).toContain("Japan");
  });
});
