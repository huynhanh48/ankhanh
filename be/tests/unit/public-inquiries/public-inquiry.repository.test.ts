import { describe, expect, it, vi } from "vitest";
import { PublicInquiryRepository } from "../../../src/modules/public-inquiries/repositories/public-inquiry.repository.js";

describe("PublicInquiryRepository", () => {
  it("persists weight as an exact decimal", async () => {
    const create = vi.fn().mockResolvedValue({ id: "inquiry-id" });
    const repository = new PublicInquiryRepository({
      publicInquiry: { create },
    } as never);

    await repository.create({
      type: "QUOTE",
      contactName: "An Nguyen",
      phone: "0912345678",
      serviceType: "STANDARD_ROAD",
      origin: "Ha Noi",
      destination: "Da Nang",
      weightKg: "0.001",
      volumeCbm: "2.500001",
      packageCount: 10,
      notes: "Hong Kong",
    });

    const data = create.mock.calls[0]?.[0].data;
    expect(data.notes).toBe("Số khối: 2.500001 m³\nSố kiện: 10\nHong Kong");
    expect(data).not.toHaveProperty("volumeCbm");
    expect(data).not.toHaveProperty("packageCount");
    const persistedWeight = create.mock.calls[0]?.[0].data.weightKg;
    expect(persistedWeight?.toString()).toBe("0.001");
  });
});

describe("inquiry changes preserve audit history", () => {
  it("saves before/after snapshots atomically with an update and clears optional fields", async () => {
    const before = { id: "id", contactName: "Old", createdAt: new Date(), weightKg: null };
    const tx = { publicInquiry: { findUnique: vi.fn().mockResolvedValue(before), update: vi.fn().mockResolvedValue({ ...before, contactName: "New" }) }, auditLog: { create: vi.fn() } };
    const repository = new PublicInquiryRepository({ $transaction: (callback: (client: typeof tx) => unknown) => callback(tx) } as never);
    await repository.replace("id", { type: "CONSULTATION", contactName: "New", phone: "0912345678" }, "actor");
    expect(tx.publicInquiry.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: null, weightKg: null, notes: null }) }));
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ actorId: "actor", action: "inquiry.update", before: expect.objectContaining({ contactName: "Old" }), after: expect.objectContaining({ contactName: "New" }) }) });
  });
  it("keeps the deleted record in an audit snapshot", async () => {
    const tx = { publicInquiry: { findUnique: vi.fn().mockResolvedValue({ id: "id", notes: "original" }), delete: vi.fn() }, auditLog: { create: vi.fn() } };
    const repository = new PublicInquiryRepository({ $transaction: (callback: (client: typeof tx) => unknown) => callback(tx) } as never);
    await repository.remove("id", "actor");
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "inquiry.delete", before: { id: "id", notes: "original" } }) });
    expect(tx.publicInquiry.delete).toHaveBeenCalledWith({ where: { id: "id" } });
  });
  it("returns 404 for missing records", async () => {
    const repository = new PublicInquiryRepository({ publicInquiry: { findUnique: vi.fn().mockResolvedValue(null) } } as never);
    await expect(repository.findById("missing")).rejects.toMatchObject({ statusCode: 404 });
  });
});
