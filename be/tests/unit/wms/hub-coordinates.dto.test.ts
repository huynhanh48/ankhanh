import { describe, expect, it } from "vitest";
import { createHubDto, updateHubDto } from "../../../src/modules/wms/dtos/wms.dto.js";

const base = { code: "HUB-01", name: "Kho Sài Gòn", address: "1 Nguyễn Huệ, TP.HCM" };

describe("hub coordinates", () => {
  it("accepts a hub with both coordinates", () => {
    const parsed = createHubDto.parse({ ...base, latitude: "10.7769000", longitude: "106.7009000" });
    expect(parsed.latitude).toBe("10.7769000");
    expect(parsed.longitude).toBe("106.7009000");
  });

  it("accepts a hub without coordinates, so old hubs keep working", () => {
    const parsed = createHubDto.parse(base);
    expect(parsed.latitude).toBeUndefined();
    expect(parsed.longitude).toBeUndefined();
  });

  it("rejects a single coordinate", () => {
    expect(createHubDto.safeParse({ ...base, latitude: "10.7769000" }).success).toBe(false);
    expect(createHubDto.safeParse({ ...base, longitude: "106.7009000" }).success).toBe(false);
  });

  it("rejects coordinates outside the valid range", () => {
    expect(createHubDto.safeParse({ ...base, latitude: "90.0000001", longitude: "106" }).success).toBe(false);
    expect(createHubDto.safeParse({ ...base, latitude: "-90.0000001", longitude: "106" }).success).toBe(false);
    expect(createHubDto.safeParse({ ...base, latitude: "10", longitude: "180.0000001" }).success).toBe(false);
    expect(createHubDto.safeParse({ ...base, latitude: "10", longitude: "-180.0000001" }).success).toBe(false);
    expect(createHubDto.safeParse({ ...base, latitude: "90", longitude: "180" }).success).toBe(true);
  });

  it("lets an update move and clear the stored position", () => {
    expect(updateHubDto.parse({ latitude: "11.9404000", longitude: "108.4583000" })).toMatchObject({ latitude: "11.9404000" });
    expect(updateHubDto.parse({ latitude: null, longitude: null })).toMatchObject({ latitude: null, longitude: null });
    expect(updateHubDto.safeParse({ latitude: null }).success).toBe(false);
    expect(updateHubDto.safeParse({}).success).toBe(false);
  });
});
