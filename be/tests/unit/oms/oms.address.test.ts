import { describe, expect, it, vi } from "vitest";
import { OmsService } from "../../../src/modules/oms/services/oms.service.js";

describe("OmsService Vietnam address integration", () => {
  it("persists international addresses without resolving Vietnamese administrative codes", async () => {
    const createShipment = vi.fn().mockResolvedValue({ id: "shipment-foreign", packages: [] });
    const resolve = vi.fn();
    const service = new OmsService({ createShipment } as never, { record: vi.fn() } as never, { resolve });
    await service.createShipment({
      sender: { name: "Sender", phone: "+12025550100", address: "10 Main St, Seattle WA, United States" },
      recipient: { name: "Receiver", phone: "+819012345678", address: "1 Chiyoda, Tokyo, Japan" },
      originAddress: "Seattle WA, United States", destinationAddress: "Tokyo, Japan", declaredValue: "0",
    }, { actorId: "user-1" });
    expect(resolve).not.toHaveBeenCalled();
    expect(createShipment.mock.calls[0]?.[0].recipient.address).toBe("1 Chiyoda, Tokyo, Japan");
  });
  it("resolves province/ward codes and persists a composed snapshot address", async () => {
    const createShipment = vi.fn().mockResolvedValue({ id: "shipment-1" });
    const repository = { createShipment };
    const addresses = { resolve: vi.fn().mockResolvedValue({ province: { name: "Thành phố Hà Nội" }, ward: { name: "Phường Ba Đình" } }) };
    const service = new OmsService(repository as never, { record: vi.fn() } as never, addresses as never);
    await service.createShipment({
      sender: { name: "Sender", phone: "0900000001", addressLine: "12 Đường A", provinceCode: "1", wardCode: "4" },
      recipient: "c4ce7961-a375-4c36-a69a-14cce05e7e5c",
      originAddress: "Ha Noi",
      destinationAddress: "Da Nang",
      declaredValue: "100000",
    }, { actorId: "user-1" });
    const persisted = createShipment.mock.calls[0]?.[0];
    expect(persisted.sender).toMatchObject({
      address: "12 Đường A, Phường Ba Đình, Thành phố Hà Nội",
      provinceCode: "1",
      provinceName: "Thành phố Hà Nội",
      wardCode: "4",
      wardName: "Phường Ba Đình",
    });
    expect(addresses.resolve).toHaveBeenCalledWith("1", "4");
  });
});
