import type { Prisma, PrismaClient } from "@prisma/client";

/** Any client: a repository's own client, or the transaction that is writing. */
type Client = Prisma.TransactionClient | PrismaClient;

/**
 * Hub scope of an account: which hubs its work belongs to.
 *
 * Hub access is granted data (one row per user and hub), but the account that administers those
 * grants — the holder of `iam.user.assign-hub` — is the organization's hub administrator and sees
 * every active hub. Without this, an administrator created by the bootstrap would be locked out of
 * every hub-scoped screen until somebody granted them a hub by hand.
 */
export const HUB_SCOPE_ALL_PERMISSION = "iam.user.assign-hub";

/** True when the account administers hub access, so no per-hub row is needed. */
export const hasOrganizationWideHubScope = async (prisma: Client, userId: string): Promise<boolean> => {
  const assignments = await prisma.userRole.findMany({
    where: { userId, role: { isActive: true } },
    select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } },
  });
  return assignments.some((assignment) =>
    assignment.role.permissions.some((grant) => grant.permission.code === HUB_SCOPE_ALL_PERMISSION));
};

/**
 * Active user with either an explicit grant on that hub or organization-wide hub scope.
 * Every module must ask this one question, so the rule cannot drift between screens.
 */
export const hasHubAccess = async (prisma: Client, userId: string, hubId: string): Promise<boolean> => {
  const user = await prisma.user.findFirst({ where: { id: userId, status: "ACTIVE" }, select: { id: true } });
  if (!user) return false;
  const granted = await prisma.userHubAccess.count({ where: { userId, hubId, isActive: true } });
  if (granted > 0) return true;
  return hasOrganizationWideHubScope(prisma, userId);
};

/** Hubs of the account: every active hub for a hub administrator, otherwise the granted ones. */
export const listScopedHubIds = async (prisma: Client, userId: string): Promise<string[]> => {
  const user = await prisma.user.findFirst({ where: { id: userId, status: "ACTIVE" }, select: { id: true } });
  if (!user) return [];
  if (await hasOrganizationWideHubScope(prisma, userId)) {
    const hubs = await prisma.hub.findMany({ where: { isActive: true }, select: { id: true } });
    return hubs.map((hub) => hub.id);
  }
  const rows = await prisma.userHubAccess.findMany({ where: { userId, isActive: true }, select: { hubId: true } });
  return rows.map((row) => row.hubId);
};
