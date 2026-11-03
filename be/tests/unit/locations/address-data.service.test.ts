import { describe, expect, it } from "vitest";
import { AddressDataService } from "../../../src/modules/locations/address-data.service.js";

describe("AddressDataService", () => {
  it("loads the committed two-tier province/ward JSON dataset", async () => {
    const service = new AddressDataService();
    const provinces = await service.listProvinces();
    expect(provinces.items.length).toBe(34);
    expect(provinces.items).toEqual(expect.arrayContaining([expect.objectContaining({ code: "1", name: "Thành phố Hà Nội" })]));
  });

  it("returns paginated wards and resolves a province/ward pair", async () => {
    const service = new AddressDataService();
    const wards = await service.listWards("1", { search: "Ba Đình", page: 1, pageSize: 10 });
    expect(wards.province.name).toBe("Thành phố Hà Nội");
    expect(wards.items).toEqual(expect.arrayContaining([expect.objectContaining({ code: "4", name: "Phường Ba Đình" })]));
    await expect(service.resolve("1", "4")).resolves.toMatchObject({
      province: { code: "1", name: "Thành phố Hà Nội" },
      ward: { code: "4", name: "Phường Ba Đình" },
      fullAddress: "Phường Ba Đình, Thành phố Hà Nội",
    });
  });

  it("rejects a ward that does not belong to the province", async () => {
    const service = new AddressDataService();
    await expect(service.resolve("1", "999999")).rejects.toMatchObject({ statusCode: 404, code: "ADDRESS_NOT_FOUND" });
  });
});
