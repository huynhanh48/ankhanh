import { describe, expect, it, vi } from "vitest";
import { WmsService } from "../../../src/modules/wms/services/wms.service.js";

const hubId = "c4ce7961-a375-4c36-a69a-14cce05e7e5c";

describe("WmsService hub access", () => {
  it("updates an active hub and records an audit event", async () => {
    const updatedHub = { id: hubId, code: "HUB-1", name: "Updated" };
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      updateHub: vi.fn().mockResolvedValue(updatedHub),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new WmsService(repository as never, audit as never);

    await expect(service.updateHub(hubId, { name: "Updated" }, { actorId: "user-1" }))
      .resolves.toEqual(updatedHub);
    expect(repository.updateHub).toHaveBeenCalledWith(hubId, { name: "Updated" });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      actorId: "user-1",
      action: "HUB_UPDATED",
      entityType: "hub",
      entityId: hubId,
    }));
  });

  it("soft-deactivates an unused hub and records an audit event", async () => {
    const hub = { id: hubId, isActive: false };
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      getHubUsage: vi.fn().mockResolvedValue({ currentPackages: 0, activeRoutes: 0, activeTrips: 0 }),
      deactivateHub: vi.fn().mockResolvedValue(hub),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new WmsService(repository as never, audit as never);

    await expect(service.deactivateHub(hubId, { actorId: "user-1" })).resolves.toEqual(hub);
    expect(repository.deactivateHub).toHaveBeenCalledWith(hubId);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "HUB_DEACTIVATED" }));
  });

  it("does not deactivate a hub while operational data still references it", async () => {
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      getHubUsage: vi.fn().mockResolvedValue({ currentPackages: 1, activeRoutes: 0, activeTrips: 0 }),
      deactivateHub: vi.fn(),
    };
    const service = new WmsService(repository as never);

    await expect(service.deactivateHub(hubId, { actorId: "user-1" }))
      .rejects.toMatchObject({ statusCode: 409, code: "HUB_IN_USE" });
    expect(repository.deactivateHub).not.toHaveBeenCalled();
  });

  it("returns not found before checking access for an inactive or missing hub", async () => {
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue(null),
      hasHubAccess: vi.fn(),
      listCurrentPackages: vi.fn(),
    };
    const service = new WmsService(repository as never);

    await expect(service.listHubPackages(hubId, "user-1", { page: 1, pageSize: 25 }))
      .rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
    expect(repository.hasHubAccess).not.toHaveBeenCalled();
    expect(repository.listCurrentPackages).not.toHaveBeenCalled();
  });

  it("does not expose packages when the user lacks access to an active hub", async () => {
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      listCurrentPackages: vi.fn(),
    };
    const service = new WmsService(repository as never);

    await expect(service.listHubPackages(hubId, "user-1", { page: 2, pageSize: 10 }))
      .rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.listCurrentPackages).not.toHaveBeenCalled();
  });

  it("lists packages only after active hub access is confirmed", async () => {
    const result = { items: [{ id: "package-1", trackingNumber: "PKG-1" }], page: 1, pageSize: 25, total: 1 };
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId, code: "HN" }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      listCurrentPackages: vi.fn().mockResolvedValue(result),
    };
    const service = new WmsService(repository as never);

    await expect(service.listHubPackages(hubId, "user-1", { page: 1, pageSize: 25 }))
      .resolves.toEqual({ hub: { id: hubId, code: "HN" }, ...result, items: [{ ...result.items[0], qrCodeUrl: "/api/v1/public/qr/PKG-1", trackingUrl: "http://localhost:5173/track/PKG-1" }] });
    expect(repository.listCurrentPackages).toHaveBeenCalledWith(hubId, { page: 1, pageSize: 25 });
  });

  it("does not list receivable packages outside the user's hub scope", async () => {
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      listReceivablePackages: vi.fn(),
    };
    const service = new WmsService(repository as never);

    await expect(service.listReceivablePackages(hubId, "user-1", { page: 1, pageSize: 25 }))
      .rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.listReceivablePackages).not.toHaveBeenCalled();
  });

  it("receives packages only after checking hub scope and records an audit event", async () => {
    const received = [{ id: "package-1", trackingNumber: "PKG-1" }];
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      receivePackages: vi.fn().mockResolvedValue(received),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new WmsService(repository as never, audit as never);

    await expect(service.receivePackages(
      hubId,
      { packageIds: ["package-1"], warehouseLocationId: "location-1" },
      { actorId: "user-1" },
    )).resolves.toEqual(received);
    expect(repository.hasHubAccess).toHaveBeenCalledWith("user-1", hubId);
    expect(repository.receivePackages).toHaveBeenCalledWith(
      hubId,
      { packageIds: ["package-1"], warehouseLocationId: "location-1" },
      "user-1",
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      actorId: "user-1",
      action: "PACKAGE_RECEIVED",
      entityType: "package",
      entityId: "package-1",
      metadata: { hubId, warehouseLocationId: "location-1" },
    }));
  });

  it("maps invalid receipt handovers to an explicit conflict", async () => {
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      receivePackages: vi.fn().mockRejectedValue(new Error("PACKAGE_HANDOVER_REQUIRED")),
    };
    const service = new WmsService(repository as never);

    await expect(service.receivePackages(
      hubId,
      { packageIds: ["package-1"] },
      { actorId: "user-1" },
    )).rejects.toMatchObject({ statusCode: 409, code: "PACKAGE_HANDOVER_REQUIRED" });
  });

  it("reverses an eligible receipt only within the active user's Hub and audits the reason", async () => {
    const restored = { id: "package-1", status: "CREATED", currentHubId: null };
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      hasHubAccess: vi.fn().mockResolvedValue(true),
      undoPackageReceipt: vi.fn().mockResolvedValue(restored),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new WmsService(repository as never, audit as never);

    await expect(service.undoPackageReceipt(
      hubId,
      "package-1",
      { reason: "Nhập nhầm kiện" },
      { actorId: "user-1" },
    )).resolves.toEqual(restored);
    expect(repository.undoPackageReceipt).toHaveBeenCalledWith(
      hubId,
      "package-1",
      { reason: "Nhập nhầm kiện" },
      "user-1",
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "PACKAGE_RECEIPT_REVERSED",
      entityId: "package-1",
      metadata: { reason: "Nhập nhầm kiện" },
    }));
  });

  it("does not reverse a receipt outside the user's Hub scope", async () => {
    const repository = {
      findActiveHub: vi.fn().mockResolvedValue({ id: hubId }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      undoPackageReceipt: vi.fn(),
    };
    const service = new WmsService(repository as never);

    await expect(service.undoPackageReceipt(
      hubId,
      "package-1",
      { reason: "Nhập nhầm kiện" },
      { actorId: "user-1" },
    )).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.undoPackageReceipt).not.toHaveBeenCalled();
  });
});
