import { describe, expect, it, vi } from "vitest";
import { IdempotencyService } from "../../../src/shared/idempotency/idempotency.service.js";

const fakePrisma = () => {
  const rows = new Map<string, { key: string; requestHash: string; statusCode: number | null; responseBody: unknown; expiresAt: Date }>();
  return {
    rows,
    prisma: {
      idempotencyKey: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) => rows.get(where.key) ?? null),
        create: vi.fn(async ({ data }: { data: { key: string; requestHash: string; expiresAt: Date; statusCode: null; responseBody: unknown } }) => {
          if (rows.has(data.key)) throw Object.assign(new Error("unique"), { code: "P2002" });
          const row = { ...data, responseBody: null };
          rows.set(data.key, row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { key: string }; data: Record<string, unknown> }) => {
          const row = rows.get(where.key);
          if (!row) throw new Error("missing");
          Object.assign(row, data);
          return row;
        }),
        deleteMany: vi.fn(async ({ where }: { where: { key: string; statusCode?: number | null } }) => {
          const row = rows.get(where.key);
          if (!row || (where.statusCode !== undefined && row.statusCode !== where.statusCode)) return { count: 0 };
          rows.delete(where.key);
          return { count: 1 };
        }),
      },
    },
  };
};

describe("IdempotencyService", () => {
  it("executes work once and replays the cached response for the same key", async () => {
    const { prisma } = fakePrisma();
    const service = new IdempotencyService(prisma as never);
    const work = vi.fn().mockResolvedValue({ loadedCount: 1 });
    const first = await service.execute("trip.scan-load", "key-1", "hash-1", work);
    const second = await service.execute("trip.scan-load", "key-1", "hash-1", work);
    expect(first.replayed).toBe(false);
    expect(second).toEqual({ result: { loadedCount: 1 }, replayed: true });
    expect(work).toHaveBeenCalledOnce();
  });

  it("rejects reusing a key for a different request", async () => {
    const { prisma } = fakePrisma();
    const service = new IdempotencyService(prisma as never);
    await service.execute("trip.scan-load", "key-1", "hash-1", vi.fn().mockResolvedValue({ ok: true }));
    await expect(service.execute("trip.scan-load", "key-1", "hash-2", vi.fn())).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
  });

  it("removes the reservation after a failed transaction so retry is possible", async () => {
    const { prisma, rows } = fakePrisma();
    const service = new IdempotencyService(prisma as never);
    await expect(service.execute("trip.scan-load", "key-1", "hash-1", vi.fn().mockRejectedValue(new Error("boom")))).rejects.toThrow("boom");
    expect(rows.size).toBe(0);
    await expect(service.execute("trip.scan-load", "key-1", "hash-1", vi.fn().mockResolvedValue({ ok: true }))).resolves.toMatchObject({ replayed: false });
  });
});
