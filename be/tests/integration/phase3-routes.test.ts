import express, { type Express } from "express";
import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { AppError } from "../../src/shared/errors/app-error.js";

let app: Express;
beforeAll(async () => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test?schema=public";
  process.env.JWT_ACCESS_SECRET = "a-very-long-test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "a-very-long-test-refresh-secret-at-least-32-characters";
  app = (await import("../../src/app.js")).createApp();
});

describe("Phase 3 route guards", () => {
  it("serves driver linkable accounts instead of validating the path as a driver id", async () => {
    const [{ FleetController }, { buildFleetRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/fleet/controllers/fleet.controller.js"),
      import("../../src/modules/fleet/routes/fleet.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const users = [{ id: "11111111-2222-4333-8444-555555555555", email: "driver@example.com", fullName: "Driver User", status: "ACTIVE" }];
    const fleetService = {
      listLinkableUsers: vi.fn().mockResolvedValue(users),
      getDriver: vi.fn(),
    };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [{ code: "fleet.driver.read" }] }) };
    const fleetApp = express();
    fleetApp.use("/api/v1", buildFleetRouter(new FleetController(fleetService as never), tokens as never, iam as never));
    fleetApp.use(errorHandler);

    const response = await request(fleetApp)
      .get("/api/v1/drivers/linkable-users?search=driver")
      .set("Authorization", "Bearer test-token");

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(users);
    expect(fleetService.listLinkableUsers).toHaveBeenCalledWith({ search: "driver" });
    expect(fleetService.getDriver).not.toHaveBeenCalled();
  });

  it("updates a driver only with fleet.driver.update permission", async () => {
    const [{ FleetController }, { buildFleetRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/fleet/controllers/fleet.controller.js"),
      import("../../src/modules/fleet/routes/fleet.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const driverId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
    const updated = { id: driverId, userId: null };
    const fleetService = { updateDriver: vi.fn().mockResolvedValue(updated) };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [{ code: "fleet.driver.update" }] }) };
    const fleetApp = express();
    fleetApp.use(express.json());
    fleetApp.use("/api/v1", buildFleetRouter(new FleetController(fleetService as never), tokens as never, iam as never));
    fleetApp.use(errorHandler);

    const response = await request(fleetApp)
      .patch(`/api/v1/drivers/${driverId}`)
      .set("Authorization", "Bearer test-token")
      .send({ userId: null });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(updated);
    expect(fleetService.updateDriver).toHaveBeenCalledWith(
      driverId,
      { userId: null },
      expect.objectContaining({ actorId: "user-1" }),
    );
  });

  it("updates a vehicle only with fleet.vehicle.update permission", async () => {
    const [{ FleetController }, { buildFleetRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/fleet/controllers/fleet.controller.js"),
      import("../../src/modules/fleet/routes/fleet.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const vehicleId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
    const updated = { id: vehicleId, plateNumber: "29A-456" };
    const fleetService = { updateVehicle: vi.fn().mockResolvedValue(updated) };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [{ code: "fleet.vehicle.update" }] }) };
    const fleetApp = express();
    fleetApp.use(express.json());
    fleetApp.use("/api/v1", buildFleetRouter(new FleetController(fleetService as never), tokens as never, iam as never));
    fleetApp.use(errorHandler);

    const response = await request(fleetApp)
      .patch(`/api/v1/vehicles/${vehicleId}`)
      .set("Authorization", "Bearer test-token")
      .send({ plateNumber: "29A-456" });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(updated);
    expect(fleetService.updateVehicle).toHaveBeenCalledWith(
      vehicleId,
      { plateNumber: "29A-456" },
      expect.objectContaining({ actorId: "user-1" }),
    );
  });

  it.each([
    ["get", "/api/v1/vehicles"],
    ["patch", "/api/v1/vehicles/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5"],
    ["get", "/api/v1/routes"],
    ["get", "/api/v1/trips"],
    ["get", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5"],
    ["get", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/loading-session"],
    ["get", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/eligible-packages"],
    ["get", "/api/v1/trips/planning-candidates?routeId=225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5&originHubId=225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5&destinationHubId=225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5"],
    ["get", "/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/receivable-packages"],
    ["get", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/unloading-session"],
    ["get", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/departure-readiness"],
    ["get", "/api/v1/packages/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/label.pdf"],
    ["get", "/api/v1/shipments/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/document.pdf"],
    ["get", "/api/v1/departure-approvals"],
    ["get", "/api/v1/locations/provinces"],
  ] as const)("requires authentication for %s %s", async (method, path) => {
    const response = await request(app)[method](path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it.each([
    ["post", "/api/v1/manifests"],
    ["post", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/departure-approvals"],
    ["post", "/api/v1/departure-approvals/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/approve"],
    ["post", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/depart"],
    ["post", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/arrive"],
    ["post", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/start-unloading"],
    ["post", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/unloading-session"],
    ["post", "/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/scan-unload"],
    ["post", "/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/packages/receive"],
    ["post", "/api/v1/packages/labels.pdf"],
    ["post", "/api/v1/shipments/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/freight-charges"],
    ["post", "/api/v1/freight-charges/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/payments"],
    ["get", "/api/v1/reports/summary"],
  ] as const)("requires authentication for %s %s", async (method, path) => {
    const response = await request(app)[method](path).send({});
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("requires authentication for trip loading scan", async () => {
    const response = await request(app).post("/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/scan-load").send({ trackingNumber: "PKG-1" });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("requires authentication for a route stop update", async () => {
    const response = await request(app).patch("/api/v1/routes/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5").send({ stops: [] });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("registers GET and POST unloading-session with trip.unload permission", async () => {
    const [{ TmsController }, { buildTmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/tms/controllers/tms.controller.js"),
      import("../../src/modules/tms/routes/tms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const tripId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
    const unloading = { trip: { id: tripId, status: "ARRIVED" }, summary: { unloadedCount: 0 } };
    const tmsService = {
      getUnloadingSession: vi.fn().mockResolvedValue(unloading),
      startUnloading: vi.fn().mockResolvedValue({ id: tripId, status: "ARRIVED", unloadingStartedAt: new Date() }),
    };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [{ code: "trip.unload" }] }) };
    const unloadingApp = express();
    unloadingApp.use(express.json());
    unloadingApp.use("/api/v1", buildTmsRouter(new TmsController(tmsService as never), tokens as never, iam as never));
    unloadingApp.use(errorHandler);

    const session = await request(unloadingApp).get(`/api/v1/trips/${tripId}/unloading-session`).set("Authorization", "Bearer valid-token");
    expect(session.status).toBe(200);
    expect(session.body.data).toEqual(unloading);
    expect(tmsService.getUnloadingSession).toHaveBeenCalledWith(tripId, "user-1");

    const started = await request(unloadingApp).post(`/api/v1/trips/${tripId}/unloading-session`).set("Authorization", "Bearer valid-token");
    expect(started.status).toBe(200);
    expect(tmsService.startUnloading).toHaveBeenCalledWith(tripId, expect.objectContaining({ actorId: "user-1" }));
  });

  it("serves eligible packages of a trip with trip.read and passes the rejection details through", async () => {
    const [{ TmsController }, { buildTmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/tms/controllers/tms.controller.js"),
      import("../../src/modules/tms/routes/tms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const tripId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
    const eligible = { items: [{ id: "package-1", trackingNumber: "PKG-1" }], total: 1, page: 1, pageSize: 25 };
    const details = { packages: [{ packageId: "package-2", trackingNumber: "PKG-2", code: "PACKAGE_NOT_AT_ORIGIN_HUB", message: "Package is at another hub" }] };
    const tmsService = {
      listEligiblePackages: vi.fn().mockResolvedValue(eligible),
      addPackages: vi.fn().mockRejectedValue(new AppError("Package is at another hub than the trip loading hub", 409, "PACKAGE_NOT_AT_ORIGIN_HUB", details)),
    };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [{ code: "trip.read" }, { code: "trip.plan" }] }) };
    const appWithTms = express();
    appWithTms.use(express.json());
    appWithTms.use("/api/v1", buildTmsRouter(new TmsController(tmsService as never), tokens as never, iam as never));
    appWithTms.use(errorHandler);

    const list = await request(appWithTms).get(`/api/v1/trips/${tripId}/eligible-packages`).set("Authorization", "Bearer valid-token");
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual(eligible);
    expect(tmsService.listEligiblePackages).toHaveBeenCalledWith(tripId, { page: 1, pageSize: 25 }, "user-1");

    const rejected = await request(appWithTms)
      .post(`/api/v1/trips/${tripId}/packages`)
      .set("Authorization", "Bearer valid-token")
      .send({
        packageIds: ["225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5"],
        reason: "Điều chuyển kiện",
      });
    expect(rejected.status).toBe(409);
    expect(rejected.body.error.code).toBe("PACKAGE_NOT_AT_ORIGIN_HUB");
    expect(rejected.body.error.details).toEqual(details);
  });

  it("serves PDF documents with a private cache policy and forwards the actor for hub scope", async () => {
    const [{ OmsController }, { buildOmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/oms/controllers/oms.controller.js"),
      import("../../src/modules/oms/routes/oms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const shipmentId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
    const omsService = {
      packageLabels: vi.fn().mockResolvedValue({ buffer: Buffer.from("%PDF-1.3"), filename: "tem-kien-1.pdf" }),
      packageLabel: vi.fn().mockResolvedValue({ buffer: Buffer.from("%PDF-1.3"), filename: "tem-kien-1.pdf" }),
      shipmentDocument: vi.fn().mockResolvedValue({ buffer: Buffer.from("%PDF-1.3"), filename: "phieu.pdf" }),
    };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [{ code: "package.read" }, { code: "shipment.read" }] }) };
    const pdfApp = express();
    pdfApp.use(express.json());
    pdfApp.use("/api/v1", buildOmsRouter(new OmsController(omsService as never), tokens as never, iam as never));
    pdfApp.use(errorHandler);

    const labels = await request(pdfApp)
      .post("/api/v1/packages/labels.pdf")
      .set("Authorization", "Bearer valid-token")
      .send({ packageIds: [shipmentId] });
    expect(labels.status).toBe(200);
    expect(labels.headers["content-type"]).toContain("application/pdf");
    expect(labels.headers["cache-control"]).toBe("private, no-store");
    expect(omsService.packageLabels).toHaveBeenCalledWith(
      expect.objectContaining({ packageIds: [shipmentId] }),
      expect.anything(),
      "user-1",
    );

    const slip = await request(pdfApp)
      .get(`/api/v1/shipments/${shipmentId}/document.pdf`)
      .set("Authorization", "Bearer valid-token");
    expect(slip.status).toBe(200);
    expect(slip.headers["cache-control"]).toBe("private, no-store");
    expect(omsService.shipmentDocument).toHaveBeenCalledWith(shipmentId, false, "user-1");
  });

  it("denies fleet and TMS mutations before controllers when permission is missing", async () => {
    const [{ FleetController }, { buildFleetRouter }, { TmsController }, { buildTmsRouter }, { ApprovalController }, { buildApprovalsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/fleet/controllers/fleet.controller.js"),
      import("../../src/modules/fleet/routes/fleet.routes.js"),
      import("../../src/modules/tms/controllers/tms.controller.js"),
      import("../../src/modules/tms/routes/tms.routes.js"),
      import("../../src/modules/approvals/controllers/approval.controller.js"),
      import("../../src/modules/approvals/routes/approvals.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const fleetService = { createVehicle: vi.fn(), listVehicles: vi.fn() };
    const tmsService = { createTrip: vi.fn(), getTrip: vi.fn(), listTrips: vi.fn() };
    const approvalService = { list: vi.fn() };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [] }) };
    const guardedApp = express();
    guardedApp.use(express.json());
    guardedApp.use("/api/v1", buildFleetRouter(new FleetController(fleetService as never), tokens as never, iam as never));
    guardedApp.use("/api/v1", buildTmsRouter(new TmsController(tmsService as never), tokens as never, iam as never));
    guardedApp.use("/api/v1", buildApprovalsRouter(new ApprovalController(approvalService as never, {} as never), tokens as never, iam as never));
    guardedApp.use(errorHandler);

    const vehicle = await request(guardedApp).post("/api/v1/vehicles").set("Authorization", "Bearer valid-token").send({});
    const trip = await request(guardedApp).get("/api/v1/trips/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5").set("Authorization", "Bearer valid-token");
    const tripList = await request(guardedApp).get("/api/v1/trips").set("Authorization", `Bearer test-token`);
    const approvals = await request(guardedApp).get("/api/v1/departure-approvals").set("Authorization", `Bearer test-token`);
    expect(vehicle.status).toBe(403);
    expect(trip.status).toBe(403);
    expect(fleetService.createVehicle).not.toHaveBeenCalled();
    expect(tmsService.getTrip).not.toHaveBeenCalled();
    expect(tripList.status).toBe(403);
    expect(approvals.status).toBe(403);
    expect(tmsService.listTrips).not.toHaveBeenCalled();
    expect(approvalService.list).not.toHaveBeenCalled();
  });
});
