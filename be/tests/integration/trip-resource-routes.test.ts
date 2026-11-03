import express, { type Express } from "express";
import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";

let app: Express;
const tripId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
const vehicleId = "11111111-2222-4333-8444-555555555555";
const hubId = "8b50d842-6ebf-499a-8df8-a6e0e8cede0b";

beforeAll(async () => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test?schema=public";
  process.env.JWT_ACCESS_SECRET = "a-very-long-test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "a-very-long-test-refresh-secret-at-least-32-characters";
  app = (await import("../../src/app.js")).createApp();
});

const buildRouter = async (services: { resources: Record<string, unknown>; routes?: Record<string, unknown> }, permissions: string[]) => {
  const [{ TripResourceController }, { buildTripResourceRouter }, { errorHandler }] = await Promise.all([
    import("../../src/modules/tms/controllers/trip-resource.controller.js"),
    import("../../src/modules/tms/routes/trip-resource.routes.js"),
    import("../../src/shared/middlewares/error-handler.js"),
  ]);
  const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
  const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: permissions.map((code) => ({ code })) }) };
  const scoped = express();
  scoped.use(express.json());
  scoped.use("/api/v1", buildTripResourceRouter(
    new TripResourceController(services.resources as never, (services.routes ?? { preview: vi.fn() }) as never),
    tokens as never,
    iam as never,
  ));
  scoped.use(errorHandler);
  return scoped;
};

describe("trip resource routes", () => {
  it.each([
    ["get", "/api/v1/resources/vehicles"],
    ["get", "/api/v1/resources/drivers"],
    ["post", "/api/v1/resources/check"],
    ["get", `/api/v1/trips/route-preview?routeId=${tripId}&originHubId=${hubId}&destinationHubId=${hubId}`],
    ["get", `/api/v1/trips/${tripId}/resource-availability`],
    ["patch", `/api/v1/trips/${tripId}/assignment`],
  ] as const)("requires authentication for %s %s", async (method, path) => {
    const response = await request(app)[method](path);
    expect(response.status).toBe(401);
  });

  it("keeps the static route-preview path from being read as a trip id", async () => {
    const routes = { preview: vi.fn().mockResolvedValue({ tripId: null, geometry: { type: "LineString", coordinates: [[106.7, 10.7]] } }) };
    const scoped = await buildRouter({ resources: {}, routes }, ["trip.read"]);

    const response = await request(scoped)
      .get(`/api/v1/trips/route-preview?routeId=${tripId}&originHubId=${hubId}&destinationHubId=${hubId}`)
      .set("Authorization", "Bearer token");

    expect(response.status).toBe(200);
    expect(routes.preview).toHaveBeenCalledWith({ routeId: tripId, originHubId: hubId, destinationHubId: hubId }, "user-1");
  });

  it("lists vehicles with the availability state computed by the backend", async () => {
    const resources = {
      listVehicles: vi.fn().mockResolvedValue({
        mode: "READY",
        window: { from: "2026-10-30T08:00:00.000Z", to: "2026-10-30T20:00:00.000Z" },
        items: [{ id: vehicleId, plateNumber: "51C-12345", type: "Truck", ownership: "COMPANY", maxPayloadKg: "5000", isActive: true, state: "BUSY", reasonCode: "VEHICLE_BUSY", blockingTrip: { tripNumber: "C01" }, conflicts: [], currentHubId: hubId, wrongHub: false }],
      }),
    };
    const scoped = await buildRouter({ resources }, ["trip.plan"]);

    const response = await request(scoped).get(`/api/v1/resources/vehicles?hubId=${hubId}&mode=READY`).set("Authorization", "Bearer token");

    expect(response.status).toBe(200);
    expect(response.body.data.items[0]).toMatchObject({ plateNumber: "51C-12345", state: "BUSY", reasonCode: "VEHICLE_BUSY" });
    expect(resources.listVehicles).toHaveBeenCalledWith(expect.objectContaining({ hubId, mode: "READY" }), "user-1");
  });

  it("validates the availability-check payload before the service sees it", async () => {
    const resources = { check: vi.fn() };
    const scoped = await buildRouter({ resources }, ["trip.plan"]);

    const response = await request(scoped)
      .post("/api/v1/resources/check")
      .set("Authorization", "Bearer token")
      .send({ originHubId: "not-a-uuid" });

    expect(response.status).toBe(400);
    expect(resources.check).not.toHaveBeenCalled();
  });

  it("denies the assignment command to an account without trip.plan", async () => {
    const resources = { assign: vi.fn() };
    const scoped = await buildRouter({ resources }, ["trip.read"]);

    const response = await request(scoped)
      .patch(`/api/v1/trips/${tripId}/assignment`)
      .set("Authorization", "Bearer token")
      .send({ vehicleId });

    expect(response.status).toBe(403);
    expect(resources.assign).not.toHaveBeenCalled();
  });

  it("passes the conflict trip through when the resource is busy", async () => {
    const { AppError } = await import("../../src/shared/errors/app-error.js");
    const resources = {
      assign: vi.fn().mockRejectedValue(new AppError("Xe đang thực hiện chuyến khác: Xe 51C-12345 (chuyến C01)", 409, "VEHICLE_BUSY", { resource: "VEHICLE", conflictTrip: { tripNumber: "C01" } })),
    };
    const scoped = await buildRouter({ resources }, ["trip.plan"]);

    const response = await request(scoped)
      .patch(`/api/v1/trips/${tripId}/assignment`)
      .set("Authorization", "Bearer token")
      .send({ vehicleId });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("VEHICLE_BUSY");
    expect(response.body.error.details.conflictTrip.tripNumber).toBe("C01");
  });
});
