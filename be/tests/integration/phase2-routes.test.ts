import express, { type Express } from "express";
import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";

let app: Express;
beforeAll(async () => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test?schema=public";
  process.env.JWT_ACCESS_SECRET = "a-very-long-test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "a-very-long-test-refresh-secret-at-least-32-characters";
  app = (await import("../../src/app.js")).createApp();
});

describe("Phase 2 route guards and validation", () => {
  it.each(["/api/v1/shipments", "/api/v1/packages"])("requires authentication for listing %s", async (path) => {
    const response = await request(app).get(path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it.each(["/api/v1/shipments", "/api/v1/packages/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5", "/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/packages"])("requires authentication for %s", async (path) => {
    const response = path === "/api/v1/shipments" ? await request(app).post(path).send({}) : await request(app).get(path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 before OMS/WMS controllers when an authenticated user lacks the route permission", async () => {
    const [{ OmsController }, { buildOmsRouter }, { WmsController }, { buildWmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/oms/controllers/oms.controller.js"),
      import("../../src/modules/oms/routes/oms.routes.js"),
      import("../../src/modules/wms/controllers/wms.controller.js"),
      import("../../src/modules/wms/routes/wms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const omsService = { createShipment: vi.fn(), listShipments: vi.fn(), listPackages: vi.fn() };
    const wmsService = {
      listHubPackages: vi.fn(),
      listReceivablePackages: vi.fn(),
      receivePackages: vi.fn(),
      undoPackageReceipt: vi.fn(),
    };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [] }) };
    const guardedApp = express();
    guardedApp.use(express.json());
    guardedApp.use("/api/v1", buildOmsRouter(new OmsController(omsService as never), tokens as never, iam as never));
    guardedApp.use("/api/v1", buildWmsRouter(new WmsController(wmsService as never), tokens as never, iam as never));
    guardedApp.use(errorHandler);

    const shipment = await request(guardedApp)
      .post("/api/v1/shipments")
      .set("Authorization", "Bearer valid-token")
      .send({});
    const packages = await request(guardedApp)
      .get("/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/packages")
      .set("Authorization", "Bearer valid-token");

    const authHeader = ["Bearer", "test-token"].join(" ");
    const receivable = await request(guardedApp)
      .get("/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/receivable-packages")
      .set("Authorization", authHeader);
    const receive = await request(guardedApp)
      .post("/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/packages/receive")
      .set("Authorization", authHeader)
      .send({ packageIds: ["225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5"] });
    const undoReceipt = await request(guardedApp)
      .post("/api/v1/hubs/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/packages/225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5/undo-receipt")
      .set("Authorization", authHeader)
      .send({ reason: "Nhập nhầm kiện" });

    expect(shipment.status).toBe(403);
    expect(shipment.body.error.code).toBe("FORBIDDEN");
    expect(packages.status).toBe(403);
    expect(packages.body.error.code).toBe("FORBIDDEN");
    expect(receivable.status).toBe(403);
    expect(receive.status).toBe(403);
    expect(undoReceipt.status).toBe(403);
    expect(omsService.createShipment).not.toHaveBeenCalled();
    expect(wmsService.listHubPackages).not.toHaveBeenCalled();
    expect(wmsService.listReceivablePackages).not.toHaveBeenCalled();
    expect(wmsService.receivePackages).not.toHaveBeenCalled();
    expect(wmsService.undoPackageReceipt).not.toHaveBeenCalled();
  });

  it("protects the new shipment and package list APIs with dynamic permissions", async () => {
    const [{ OmsController }, { buildOmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/oms/controllers/oms.controller.js"),
      import("../../src/modules/oms/routes/oms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const omsService = { listShipments: vi.fn(), listPackages: vi.fn() };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [] }) };
    const guardedApp = express();
    guardedApp.use(express.json());
    guardedApp.use("/api/v1", buildOmsRouter(new OmsController(omsService as never), tokens as never, iam as never));
    guardedApp.use(errorHandler);

    const authHeader = ["Bearer", "test-token"].join(" ");
    const shipments = await request(guardedApp).get("/api/v1/shipments").set("Authorization", authHeader);
    const packages = await request(guardedApp).get("/api/v1/packages").set("Authorization", authHeader);

    expect(shipments.status).toBe(403);
    expect(packages.status).toBe(403);
    expect(omsService.listShipments).not.toHaveBeenCalled();
    expect(omsService.listPackages).not.toHaveBeenCalled();
  });

  it.each([
    {
      path: "/api/v1/shipments/restore",
      permission: "shipment.archive",
      serviceMethod: "restoreShipments",
    },
    {
      path: "/api/v1/packages/restore",
      permission: "package.archive",
      serviceMethod: "restorePackages",
    },
  ])("exposes the authenticated restore API at $path", async ({ path, permission, serviceMethod }) => {
    const [{ OmsController }, { buildOmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/oms/controllers/oms.controller.js"),
      import("../../src/modules/oms/routes/oms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const ids = ["225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5"];
    const restore = vi.fn().mockResolvedValue([{ id: ids[0] }]);
    const omsService = { [serviceMethod]: restore };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = {
      me: vi.fn().mockResolvedValue({
        id: "user-1",
        permissions: [{ code: permission }],
      }),
    };
    const guardedApp = express();
    guardedApp.use(express.json());
    guardedApp.use("/api/v1", buildOmsRouter(new OmsController(omsService as never), tokens as never, iam as never));
    guardedApp.use(errorHandler);

    const response = await request(guardedApp)
      .post(path)
      .set("Authorization", ["Bearer", "test-token"].join(" "))
      .send({ ids });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([{ id: ids[0] }]);
    expect(restore).toHaveBeenCalledWith(ids, expect.objectContaining({ actorId: "user-1" }));
  });

  it("requires distinct hub update and delete permissions", async () => {
    const [{ WmsController }, { buildWmsRouter }, { errorHandler }] = await Promise.all([
      import("../../src/modules/wms/controllers/wms.controller.js"),
      import("../../src/modules/wms/routes/wms.routes.js"),
      import("../../src/shared/middlewares/error-handler.js"),
    ]);
    const wmsService = { updateHub: vi.fn(), deactivateHub: vi.fn() };
    const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
    const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: [] }) };
    const guardedApp = express();
    guardedApp.use(express.json());
    guardedApp.use("/api/v1", buildWmsRouter(new WmsController(wmsService as never), tokens as never, iam as never));
    guardedApp.use(errorHandler);

    const hubId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
    const authHeader = ["Bearer", "test-token"].join(" ");
    const update = await request(guardedApp).patch(`/api/v1/hubs/${hubId}`).set("Authorization", authHeader).send({ name: "Changed" });
    const deactivate = await request(guardedApp).delete(`/api/v1/hubs/${hubId}`).set("Authorization", authHeader);

    expect(update.status).toBe(403);
    expect(deactivate.status).toBe(403);
    expect(wmsService.updateHub).not.toHaveBeenCalled();
    expect(wmsService.deactivateHub).not.toHaveBeenCalled();
  });
});
