import express, { type Express } from "express";
import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { AppError } from "../../src/shared/errors/app-error.js";

let app: Express;
const tripId = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";

beforeAll(async () => {
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test?schema=public";
  process.env.JWT_ACCESS_SECRET = "a-very-long-test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "a-very-long-test-refresh-secret-at-least-32-characters";
  app = (await import("../../src/app.js")).createApp();
});

const buildRouter = async (service: Record<string, unknown>, permissions: string[]) => {
  const [{ TripRouteController }, { buildTripRouteRouter }, { errorHandler }] = await Promise.all([
    import("../../src/modules/tms/controllers/trip-route.controller.js"),
    import("../../src/modules/tms/routes/trip-route.routes.js"),
    import("../../src/shared/middlewares/error-handler.js"),
  ]);
  const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
  const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: permissions.map((code) => ({ code })) }) };
  const scoped = express();
  scoped.use(express.json());
  scoped.use("/api/v1", buildTripRouteRouter(new TripRouteController(service as never), tokens as never, iam as never));
  scoped.use(errorHandler);
  return scoped;
};

describe("trip route plan endpoint guards", () => {
  it("requires authentication", async () => {
    const response = await request(app).get(`/api/v1/trips/${tripId}/route-plan`);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("serves the planned route to a dispatcher who may read trips or positions", async () => {
    const plan = { tripId, planVersion: 1, geometry: { type: "LineString", coordinates: [[106.7, 10.7], [105.8, 21.0]] }, unavailableReason: undefined };
    const service = { getPlan: vi.fn().mockResolvedValue(plan) };
    const scoped = await buildRouter(service, ["trip.position.read"]);

    const response = await request(scoped).get(`/api/v1/trips/${tripId}/route-plan`).set("Authorization", "Bearer token");

    expect(response.status).toBe(200);
    expect(response.body.data.geometry.coordinates).toHaveLength(2);
    expect(service.getPlan).toHaveBeenCalledWith(tripId, "user-1");
  });

  it("denies an account without a trip permission", async () => {
    const service = { getPlan: vi.fn() };
    const scoped = await buildRouter(service, ["package.read"]);

    const response = await request(scoped).get(`/api/v1/trips/${tripId}/route-plan`).set("Authorization", "Bearer token");

    expect(response.status).toBe(403);
    expect(service.getPlan).not.toHaveBeenCalled();
  });

  it("reports a routing failure instead of inventing a line", async () => {
    const service = {
      getPlan: vi.fn().mockRejectedValue(new AppError("The road routing service did not return a route for this trip", 502, "ROUTING_UNAVAILABLE")),
    };
    const scoped = await buildRouter(service, ["trip.read"]);

    const response = await request(scoped).get(`/api/v1/trips/${tripId}/route-plan`).set("Authorization", "Bearer token");

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe("ROUTING_UNAVAILABLE");
  });
});
