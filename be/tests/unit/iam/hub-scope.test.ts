import { describe, expect, it, vi } from "vitest";
import {
  HUB_SCOPE_ALL_PERMISSION,
  hasHubAccess,
  hasOrganizationWideHubScope,
  listScopedHubIds,
} from "../../../src/shared/authorization/hub-scope.js";

const hubA = "hub-a";
const hubB = "hub-b";

/** Minimal prisma double: the helper only reads users, hub grants, roles and hubs. */
const prismaWith = (options: {
  userActive?: boolean;
  granted?: string[];
  permissionCodes?: string[];
  activeHubs?: string[];
}) => ({
  user: { findFirst: vi.fn().mockResolvedValue(options.userActive === false ? null : { id: "user-1" }) },
  userHubAccess: {
    count: vi.fn().mockImplementation(({ where }: { where: { hubId: string } }) => Promise.resolve(options.granted?.includes(where.hubId) ? 1 : 0)),
    findMany: vi.fn().mockResolvedValue((options.granted ?? []).map((hubId) => ({ hubId }))),
  },
  userRole: {
    findMany: vi.fn().mockResolvedValue(
      options.permissionCodes
        ? [{ role: { permissions: options.permissionCodes.map((code) => ({ permission: { code } })) } }]
        : [],
    ),
  },
  hub: { findMany: vi.fn().mockResolvedValue((options.activeHubs ?? []).map((id) => ({ id }))) },
});

describe("hub scope", () => {
  it("recognises the hub administrator by permission, never by role name", async () => {
    const admin = prismaWith({ permissionCodes: [HUB_SCOPE_ALL_PERMISSION, "trip.read"] });
    expect(await hasOrganizationWideHubScope(admin as never, "user-1")).toBe(true);

    const dispatcher = prismaWith({ permissionCodes: ["trip.read", "trip.plan"] });
    expect(await hasOrganizationWideHubScope(dispatcher as never, "user-1")).toBe(false);
  });

  it("lets the hub administrator work in a hub nobody granted them", async () => {
    const admin = prismaWith({ permissionCodes: [HUB_SCOPE_ALL_PERMISSION], activeHubs: [hubA, hubB] });

    expect(await hasHubAccess(admin as never, "user-1", hubA)).toBe(true);
    expect(await listScopedHubIds(admin as never, "user-1")).toEqual([hubA, hubB]);
  });

  it("still keeps a scoped account inside its own hubs", async () => {
    const operator = prismaWith({ granted: [hubA], permissionCodes: ["trip.read"] });

    expect(await hasHubAccess(operator as never, "user-1", hubA)).toBe(true);
    expect(await hasHubAccess(operator as never, "user-1", hubB)).toBe(false);
    expect(await listScopedHubIds(operator as never, "user-1")).toEqual([hubA]);
  });

  it("never grants anything to an inactive account", async () => {
    const disabled = prismaWith({ userActive: false, permissionCodes: [HUB_SCOPE_ALL_PERMISSION], granted: [hubA] });

    expect(await hasHubAccess(disabled as never, "user-1", hubA)).toBe(false);
    expect(await listScopedHubIds(disabled as never, "user-1")).toEqual([]);
  });
});
