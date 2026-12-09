import express from "express";
import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { PublicInquiryController } from "../../src/modules/public-inquiries/controllers/public-inquiry.controller.js";
import { buildPublicInquiryRouter } from "../../src/modules/public-inquiries/routes/public-inquiry.routes.js";
import { errorHandler } from "../../src/shared/middlewares/error-handler.js";

const createApp = (
  service: { create: ReturnType<typeof vi.fn>; list?: ReturnType<typeof vi.fn> },
  permissions: string[] = [],
) => {
  const app = express();
  app.use(express.json());
  const tokens = { verifyAccess: vi.fn().mockReturnValue({ sub: "user-1" }) };
  const iam = {
    me: vi.fn().mockResolvedValue({
      id: "user-1",
      permissions: permissions.map((code) => ({ code })),
    }),
  };
  app.use(
    "/api/v1",
    buildPublicInquiryRouter(
      new PublicInquiryController(service as never),
      tokens as never,
      iam as never,
    ),
  );
  app.use(errorHandler);
  return app;
};

describe("Public inquiry routes", () => {
  it("accepts a quote request and returns its reference", async () => {
    const service = {
      create: vi.fn().mockResolvedValue({
        requestId: "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5",
        message: "Yêu cầu đã được ghi nhận.",
      }),
    };
    const app = createApp(service);

    const response = await request(app)
      .post("/api/v1/inquiries")
      .send({
        type: "QUOTE",
        contactName: "  An Nguyen ",
        phone: "+84 912 345 678",
        serviceType: "STANDARD_ROAD",
        origin: "Ha Noi",
        destination: "Da Nang",
        weightKg: "1000.125",
      });

    expect(response.status).toBe(201);
    expect(response.body.data.requestId).toBe("225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5");
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({
      contactName: "An Nguyen",
      weightKg: "1000.125",
    }));
  });

  it("rejects incomplete quote and contact requests", async () => {
    const service = { create: vi.fn() };
    const app = createApp(service);

    const quote = await request(app)
      .post("/api/v1/inquiries")
      .send({ type: "QUOTE", contactName: "An", phone: "0912345678" });
    const contact = await request(app)
      .post("/api/v1/inquiries")
      .send({ type: "CONTACT", contactName: "An", phone: "0912345678" });

    expect(quote.status).toBe(400);
    expect(contact.status).toBe(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it.each([
    ["CONSULTATION", { type: "CONSULTATION", contactName: "An", phone: "0912345678" }],
    ["CONTACT", { type: "CONTACT", contactName: "An", phone: "0912345678", email: "an@example.com" }],
  ])("accepts a valid %s inquiry", async (_type, input) => {
    const service = {
      create: vi.fn().mockResolvedValue({
        requestId: "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5",
        message: "Yêu cầu đã được ghi nhận.",
      }),
    };
    const app = createApp(service);

    const response = await request(app).post("/api/v1/inquiries").send(input);

    expect(response.status).toBe(201);
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: _type }),
    );
  });

  it("lists inquiries at the admin API path only with inquiry.read permission", async () => {
    const result = {
      items: [{ id: "inquiry-1", type: "QUOTE" }],
      pagination: { page: 2, pageSize: 5, total: 6, totalPages: 2 },
    };
    const service = { create: vi.fn(), list: vi.fn().mockResolvedValue(result) };
    const app = createApp(service, ["inquiry.read"]);

    const response = await request(app)
      .get("/api/v1/inquiries?page=2&pageSize=5&type=QUOTE&search=Hanoi")
      .set("Authorization", "Bearer test-token");

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(result);
    expect(service.list).toHaveBeenCalledWith({
      page: 2,
      pageSize: 5,
      type: "QUOTE",
      search: "Hanoi",
    });
  });

  it("denies inquiry listing without inquiry.read permission", async () => {
    const service = { create: vi.fn(), list: vi.fn() };
    const app = createApp(service);

    const response = await request(app)
      .get("/api/v1/inquiries")
      .set("Authorization", "Bearer test-token");

    expect(response.status).toBe(403);
    expect(service.list).not.toHaveBeenCalled();
  });
});

describe("Admin inquiry CRUD permissions", () => {
  const id = "225e10a4-4bd2-4eaf-bd89-7cb9cc1272c5";
  const input = { type: "QUOTE", contactName: "Admin contact", phone: "0912345678", serviceType: "STANDARD_ROAD", origin: "Hanoi", destination: "Hong Kong", volumeCbm: "2.5", packageCount: 3 };
  const fixture = (permissions: string[]) => {
    const service = { create: vi.fn().mockResolvedValue({ requestId: id }), detail: vi.fn().mockResolvedValue({ id }), update: vi.fn().mockResolvedValue({ id }), remove: vi.fn().mockResolvedValue({ id }) };
    return { service, app: createApp(service, permissions) };
  };
  it.each([['post', '/admin/inquiries'], ['put', `/inquiries/${id}`], ['delete', `/inquiries/${id}`]])('denies %s without permission', async (method, path) => {
    const { app } = fixture(['inquiry.read']);
    const response = await request(app)[method as 'post'](`/api/v1${path}`).set('Authorization', 'Bearer token').send(input);
    expect(response.status).toBe(403);
  });
  it('requires authentication for mutation', async () => {
    const { app } = fixture(['inquiry.update']);
    expect((await request(app).put(`/api/v1/inquiries/${id}`).send(input)).status).toBe(401);
  });
  it('creates, reads, updates and deletes through permission guarded endpoints', async () => {
    const { app, service } = fixture(['inquiry.read', 'inquiry.create', 'inquiry.update', 'inquiry.delete']);
    expect((await request(app).post('/api/v1/admin/inquiries').set('Authorization', 'Bearer token').send(input)).status).toBe(201);
    expect((await request(app).get(`/api/v1/inquiries/${id}`).set('Authorization', 'Bearer token')).status).toBe(200);
    expect((await request(app).put(`/api/v1/inquiries/${id}`).set('Authorization', 'Bearer token').send({ ...input, actorId: 'spoof' })).status).toBe(200);
    expect(service.update).toHaveBeenCalledWith(id, expect.not.objectContaining({ actorId: 'spoof' }), 'user-1');
    expect((await request(app).delete(`/api/v1/inquiries/${id}`).set('Authorization', 'Bearer token')).status).toBe(200);
    expect(service.remove).toHaveBeenCalledWith(id, 'user-1');
  });
  it('rejects invalid IDs and missing cargo before calling the service', async () => {
    const { app, service } = fixture(['inquiry.update']);
    expect((await request(app).put('/api/v1/inquiries/invalid').set('Authorization', 'Bearer token').send(input)).status).toBe(400);
    expect((await request(app).put(`/api/v1/inquiries/${id}`).set('Authorization', 'Bearer token').send({ ...input, volumeCbm: undefined })).status).toBe(400);
    expect(service.update).not.toHaveBeenCalled();
  });
});
