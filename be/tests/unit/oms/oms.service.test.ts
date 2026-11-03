import { describe, expect, it, vi } from "vitest";
import { OmsService } from "../../../src/modules/oms/services/oms.service.js";

describe("OmsService", () => {
  it("rejects measurement updates at a hub before mutating when the actor lacks hub access", async () => {
    const repository = {
      findPackage: vi.fn().mockResolvedValue({ id: "package-1", currentHubId: "hub-1" }),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      updateMeasurements: vi.fn(),
    };
    const audit = { record: vi.fn() };
    const service = new OmsService(repository as never, audit as never);
    await expect(service.updateMeasurements("package-1", { weightKg: "2.000" }, { actorId: "user-1" })).rejects.toMatchObject({ statusCode: 403, code: "HUB_ACCESS_DENIED" });
    expect(repository.updateMeasurements).not.toHaveBeenCalled();
  });

  it("records per-package delivery confirmation through idempotency and audit", async () => {
    const delivery = {
      deliveredAt: new Date("2026-11-03T02:00:00.000Z"),
      hubId: "hub-1",
      allPackagesDelivered: false,
    };
    const repository = {
      confirmPackageDelivery: vi.fn().mockResolvedValue(delivery),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const idempotency = {
      execute: vi.fn(async (
        _scope: string,
        _key: string,
        _requestHash: string,
        operation: () => Promise<typeof delivery>,
      ) => ({ result: await operation(), replayed: false })),
    };
    const service = new OmsService(
      repository as never,
      audit as never,
      undefined,
      undefined,
      undefined,
      idempotency as never,
    );

    await expect(service.confirmPackageDelivery(
      "package-1",
      { recipientName: "Nguyen Van A", note: "Received" },
      "delivery-request-1",
      { actorId: "user-1" },
    )).resolves.toEqual(delivery);

    expect(idempotency.execute).toHaveBeenCalledWith(
      "package.delivery-confirmation",
      "delivery-request-1",
      expect.any(String),
      expect.any(Function),
    );
    expect(repository.confirmPackageDelivery).toHaveBeenCalledWith(
      "package-1",
      { recipientName: "Nguyen Van A", note: "Received" },
      "user-1",
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "PACKAGE_DELIVERY_CONFIRMED",
      entityId: "package-1",
      metadata: expect.objectContaining({ allPackagesDelivered: false }),
    }));
  });
});

describe("OmsService shipment status updates", () => {
  const statusUpdate = {
    id: "update-1",
    shipmentId: "shipment-1",
    label: "Đã đến kho",
    description: "Đang phân loại",
    occurredAt: new Date("2026-11-02T01:00:00.000Z"),
    createdAt: new Date("2026-11-02T01:00:00.000Z"),
    updatedAt: new Date("2026-11-02T01:00:00.000Z"),
    deletedAt: null,
  };

  it("creates a customer-visible update and writes an audit event", async () => {
    const repository = {
      shipmentExists: vi.fn().mockResolvedValue({ id: "shipment-1" }),
      createShipmentStatusUpdate: vi.fn().mockResolvedValue(statusUpdate),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new OmsService(repository as never, audit as never);

    await expect(service.createShipmentStatusUpdate(
      "shipment-1",
      { label: statusUpdate.label, description: statusUpdate.description },
      { actorId: "user-1" },
    )).resolves.toEqual(statusUpdate);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "SHIPMENT_STATUS_UPDATE_CREATED",
      entityId: statusUpdate.id,
      after: expect.objectContaining({ label: statusUpdate.label }),
    }));
  });

  it("updates only active updates belonging to the shipment and audits the change", async () => {
    const repository = {
      findShipmentStatusUpdate: vi.fn().mockResolvedValue(statusUpdate),
      updateShipmentStatusUpdate: vi.fn().mockResolvedValue({ ...statusUpdate, label: "Đang giao" }),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new OmsService(repository as never, audit as never);

    await expect(service.updateShipmentStatusUpdate(
      "shipment-1",
      "update-1",
      { label: "Đang giao" },
      { actorId: "user-1" },
    )).resolves.toMatchObject({ label: "Đang giao" });
    expect(repository.updateShipmentStatusUpdate).toHaveBeenCalledWith(
      "shipment-1",
      "update-1",
      { label: "Đang giao" },
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "SHIPMENT_STATUS_UPDATE_UPDATED",
      before: expect.objectContaining({ label: "Đã đến kho" }),
      after: expect.objectContaining({ label: "Đang giao" }),
    }));
  });

  it("soft-deletes an update and preserves its before image in the audit log", async () => {
    const repository = {
      findShipmentStatusUpdate: vi.fn().mockResolvedValue(statusUpdate),
      deleteShipmentStatusUpdate: vi.fn().mockResolvedValue(true),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new OmsService(repository as never, audit as never);

    await expect(service.deleteShipmentStatusUpdate(
      "shipment-1",
      "update-1",
      { actorId: "user-1" },
    )).resolves.toBeUndefined();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: "SHIPMENT_STATUS_UPDATE_DELETED",
      entityId: "update-1",
      before: expect.objectContaining({ label: "Đã đến kho" }),
    }));
  });

  it("rejects updates that do not belong to the shipment", async () => {
    const repository = { findShipmentStatusUpdate: vi.fn().mockResolvedValue(null) };
    const service = new OmsService(repository as never, { record: vi.fn() } as never);

    await expect(service.updateShipmentStatusUpdate(
      "shipment-1",
      "other-update",
      { label: "Đang giao" },
      { actorId: "user-1" },
    )).rejects.toMatchObject({ statusCode: 404 });
  });
});

const labelPackage = (overrides: Record<string, unknown> = {}) => ({
  id: "package-1",
  trackingNumber: "PKG-1",
  description: "Thùng hàng",
  status: "AT_HUB",
  weightKg: "5.000",
  currentHubId: "hub-1",
  currentHub: { id: "hub-1", code: "HUB-A", name: "Hub A" },
  shipment: { id: "shipment-1", trackingNumber: "SHP-1" },
  assignedRoute: null,
  tripPackages: [],
  ...overrides,
});

describe("OmsService document hub scope", () => {
  const documents = () => ({
    packageLabels: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.3")),
    shipmentDocument: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.3")),
    packageLabel: vi.fn(),
  });
  const qr = () => ({ render: vi.fn().mockResolvedValue(Buffer.from("png")) });

  const serviceWith = (repository: Record<string, unknown>, docs = documents()) =>
    ({ service: new OmsService(repository as never, { record: vi.fn() } as never, undefined, docs as never, qr() as never), docs });

  it("renders labels for packages inside the actor hubs", async () => {
    const { service, docs } = serviceWith({
      findPackagesForLabels: vi.fn().mockResolvedValue([labelPackage()]),
      hasHubAccess: vi.fn().mockResolvedValue(true),
    });
    await expect(service.packageLabels({ packageIds: ["package-1"], widthMm: 70, heightMm: 50 }, { widthMm: 70, heightMm: 50 }, "user-1"))
      .resolves.toMatchObject({ filename: "tem-kien-1.pdf" });
    expect(docs.packageLabels).toHaveBeenCalled();
  });

  it("refuses labels when any package sits in a hub the actor cannot reach", async () => {
    const { service, docs } = serviceWith({
      findPackagesForLabels: vi.fn().mockResolvedValue([
        labelPackage(),
        labelPackage({ id: "package-2", trackingNumber: "PKG-2", currentHubId: "hub-2" }),
      ]),
      hasHubAccess: vi.fn().mockImplementation((_actorId: string, hubId: string) => Promise.resolve(hubId === "hub-1")),
    });
    await expect(service.packageLabels({ packageIds: ["package-1", "package-2"], widthMm: 70, heightMm: 50 }, { widthMm: 70, heightMm: 50 }, "user-1"))
      .rejects.toMatchObject({ statusCode: 403 });
    expect(docs.packageLabels).not.toHaveBeenCalled();
  });

  it("allows labels for packages that are in transit without a hub", async () => {
    const { service } = serviceWith({
      findPackagesForLabels: vi.fn().mockResolvedValue([labelPackage({ currentHubId: null, currentHub: null })]),
      hasHubAccess: vi.fn().mockResolvedValue(false),
    });
    await expect(service.packageLabels({ packageIds: ["package-1"], widthMm: 70, heightMm: 50 }, { widthMm: 70, heightMm: 50 }, "user-1"))
      .resolves.toMatchObject({ filename: "tem-kien-1.pdf" });
  });

  it("checks the hub of a single label before rendering it", async () => {
    const { service, docs } = serviceWith({
      findPackage: vi.fn().mockResolvedValue(labelPackage({ currentHubId: "hub-2" })),
      hasHubAccess: vi.fn().mockResolvedValue(false),
      findPackagesForLabels: vi.fn(),
    });
    await expect(service.packageLabel("package-1", { widthMm: 70, heightMm: 50 }, "user-1"))
      .rejects.toMatchObject({ statusCode: 403 });
    expect(docs.packageLabels).not.toHaveBeenCalled();
  });

  it("refuses a shipment slip when one of its packages is outside the actor hubs", async () => {
    const { service, docs } = serviceWith({
      findShipmentForDocument: vi.fn().mockResolvedValue({
        id: "shipment-1",
        trackingNumber: "SHP-1",
        status: "CONFIRMED",
        createdAt: new Date("2026-10-01T00:00:00.000Z"),
        declaredValue: { toFixed: () => "0.00" },
        notes: null,
        originAddress: "HN",
        destinationAddress: "DN",
        sender: { name: "A", phone: "0900", address: "HN" },
        recipient: { name: "B", phone: "0901", address: "DN" },
        packages: [
          { trackingNumber: "PKG-1", status: "AT_HUB", weightKg: "5.000", description: null, currentHubId: "hub-1", currentHub: null, assignedRoute: null },
          { trackingNumber: "PKG-2", status: "AT_HUB", weightKg: "5.000", description: null, currentHubId: "hub-2", currentHub: null, assignedRoute: null },
        ],
      }),
      hasHubAccess: vi.fn().mockImplementation((_actorId: string, hubId: string) => Promise.resolve(hubId === "hub-1")),
    });
    await expect(service.shipmentDocument("shipment-1", false, "user-1")).rejects.toMatchObject({ statusCode: 403 });
    expect(docs.shipmentDocument).not.toHaveBeenCalled();
  });
});
