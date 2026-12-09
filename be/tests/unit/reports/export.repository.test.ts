import { describe, expect, it, vi } from "vitest";
import { ExportRepository } from "../../../src/modules/reports/repositories/export.repository.js";

describe("Excel export hub boundaries", () => {
  it("refuses a trip outside the actor's hub scope", async () => {
    const prisma = { trip: { findUnique: vi.fn().mockResolvedValue({ originHubId: "hub-a", destinationHubId: "hub-b", packages: [] }) },
      user: { findFirst: vi.fn().mockResolvedValue({ id: "u1" }) }, userHubAccess: { count: vi.fn().mockResolvedValue(0) }, userRole: { findMany: vi.fn().mockResolvedValue([]) } };
    await expect(new ExportRepository(prisma as never).trip("trip", "u1")).rejects.toMatchObject({ statusCode: 403 });
  });
  it("applies the actor's hub scope and active shipment filter to package exports", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = { user: { findFirst: vi.fn().mockResolvedValue({ id: "u1" }) }, userRole: { findMany: vi.fn().mockResolvedValue([]) },
      userHubAccess: { findMany: vi.fn().mockResolvedValue([{ hubId: "hub-a" }]) }, package: { findMany } };
    await new ExportRepository(prisma as never).packages({ page: 1, pageSize: 25, search: "DEMO20" }, "u1");
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({ where: { shipment: { deletedAt: null }, OR: [{ currentHubId: null }, { currentHubId: { in: ["hub-a"] } }] }, take: 10001 });
  });
  it("adds selected ids to the database query and refuses partial unauthorized selection", async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: "p1" }]);
    const prisma = { user: { findFirst: vi.fn().mockResolvedValue({ id: "u1" }) }, userRole: { findMany: vi.fn().mockResolvedValue([]) },
      userHubAccess: { findMany: vi.fn().mockResolvedValue([]) }, package: { findMany } };
    const repo = new ExportRepository(prisma as never);
    await repo.packages({ page: 1, pageSize: 25, ids: ["p1"] }, "u1");
    expect(findMany.mock.calls[0]?.[0].where.id).toEqual({ in: ["p1"] });
    await expect(repo.packages({ page: 1, pageSize: 25, ids: ["p1", "p2"] }, "u1")).rejects.toMatchObject({ code: "EXPORT_SELECTION_UNAVAILABLE" });
  });
  it("rejects oversized exports instead of silently truncating", async () => {
    const prisma = { user: { findFirst: vi.fn().mockResolvedValue({ id: "u1" }) }, userRole: { findMany: vi.fn().mockResolvedValue([]) },
      userHubAccess: { findMany: vi.fn().mockResolvedValue([]) }, package: { findMany: vi.fn().mockResolvedValue(Array(10001).fill({})) } };
    await expect(new ExportRepository(prisma as never).packages({ page: 1, pageSize: 25 }, "u1")).rejects.toMatchObject({ code: "EXPORT_TOO_LARGE" });
  });
});
