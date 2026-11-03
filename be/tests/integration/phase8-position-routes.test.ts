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
  const [{ TripPositionController }, { buildTripPositionRouter }, { errorHandler }] = await Promise.all([
    import("../../src/modules/tms/controllers/trip-position.controller.js"),
    import("../../src/modules/tms/routes/trip-position.routes.js"),
    import("../../src/shared/middlewares/error-handler.js"),
  ]);
  const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
  const iam = { me: vi.fn().mockResolvedValue({ id: "user-1", permissions: permissions.map((code) => ({ code })) }) };
  const scoped = express();
  scoped.use(express.json());
  scoped.use("/api/v1", buildTripPositionRouter(new TripPositionController(service as never), tokens as never, iam as never));
  scoped.use(errorHandler);
  return scoped;
};

describe("Phase 8 position route guards", () => {
  it.each([
    ["post", `/api/v1/trips/${tripId}/position-session`],
    ["delete", `/api/v1/trips/${tripId}/position-session`],
    ["post", `/api/v1/trips/${tripId}/position`],
    ["get", `/api/v1/trips/${tripId}/position`],
    ["get", `/api/v1/trips/${tripId}/positions`],
  ] as const)("requires authentication for %s %s", async (method, path) => {
    const response = await request(app)[method](path);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("keeps the driver write and the dispatcher read on separate permissions", async () => {
    const service = { recordPosition: vi.fn().mockResolvedValue({ accepted: true }), getLatest: vi.fn().mockResolvedValue({ tripId, position: null, signalLost: true }) };
    const readerOnly = await buildRouter(service, ["trip.position.read"]);
    const writerOnly = await buildRouter(service, ["trip.position.share"]);

    const write = await request(writerOnly)
      .post(`/api/v1/trips/${tripId}/position`)
      .set("Authorization", "Bearer token")
      .send({ latitude: 10.7, longitude: 106.7, recordedAt: new Date().toISOString(), sessionId: "11111111-2222-4333-8444-555555555555" });
    expect(write.status).toBe(200);
    expect(service.recordPosition).toHaveBeenCalledWith(tripId, expect.objectContaining({ latitude: 10.7 }), expect.objectContaining({ actorId: "user-1" }));

    const read = await request(readerOnly).get(`/api/v1/trips/${tripId}/position`).set("Authorization", "Bearer token");
    expect(read.status).toBe(200);

    const deniedWrite = await request(readerOnly)
      .post(`/api/v1/trips/${tripId}/position`)
      .set("Authorization", "Bearer token")
      .send({ latitude: 10.7, longitude: 106.7, recordedAt: new Date().toISOString(), sessionId: "11111111-2222-4333-8444-555555555555" });
    expect(deniedWrite.status).toBe(403);

    const deniedRead = await request(writerOnly).get(`/api/v1/trips/${tripId}/position`).set("Authorization", "Bearer token");
    expect(deniedRead.status).toBe(403);
  });

  it("validates the position payload before the service sees it", async () => {
    const service = { recordPosition: vi.fn() };
    const scoped = await buildRouter(service, ["trip.position.share"]);

    const bad = await request(scoped)
      .post(`/api/v1/trips/${tripId}/position`)
      .set("Authorization", "Bearer token")
      .send({ latitude: 120, longitude: 106.7, recordedAt: "not-a-date", sessionId: "nope" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    expect(service.recordPosition).not.toHaveBeenCalled();
  });

  it("passes the rejection reason and the reading range through to the client", async () => {
    const service = {
      recordPosition: vi.fn().mockRejectedValue(new AppError("Position is older than the last accepted one", 409, "POSITION_OUT_OF_ORDER")),
      getLatest: vi.fn().mockResolvedValue({ tripId, position: { latitude: 10.7, longitude: 106.7 }, signalLost: false, signalLostAfterMs: 60000 }),
      listHistory: vi.fn().mockResolvedValue({ tripId, limit: 50, items: [] }),
    };
    const scoped = await buildRouter(service, ["trip.position.share", "trip.position.read"]);

    const rejected = await request(scoped)
      .post(`/api/v1/trips/${tripId}/position`)
      .set("Authorization", "Bearer token")
      .send({ latitude: 10.7, longitude: 106.7, recordedAt: new Date().toISOString(), sessionId: "11111111-2222-4333-8444-555555555555" });
    expect(rejected.status).toBe(409);
    expect(rejected.body.error.code).toBe("POSITION_OUT_OF_ORDER");

    const latest = await request(scoped).get(`/api/v1/trips/${tripId}/position`).set("Authorization", "Bearer token");
    expect(latest.body.data).toMatchObject({ tripId, signalLost: false, signalLostAfterMs: 60000 });

    const history = await request(scoped).get(`/api/v1/trips/${tripId}/positions?limit=50`).set("Authorization", "Bearer token");
    expect(history.status).toBe(200);
    expect(service.listHistory).toHaveBeenCalledWith(tripId, expect.objectContaining({ limit: 50 }), "user-1");
  });
});
