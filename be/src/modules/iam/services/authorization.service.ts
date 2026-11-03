/** The hub-access administrator sees every hub; the code lives in one shared constant. */
import { HUB_SCOPE_ALL_PERMISSION } from '../../../shared/authorization/hub-scope.js';

export interface AuthorizationPrisma {
  user: { findFirst(args: { where: { id: string; status: 'ACTIVE' } }): Promise<{ id: string } | null> };
  userHubAccess: { findFirst(args: { where: { userId: string; hubId: string; isActive: true }; select: { userId: true } }): Promise<{ userId: string } | null> };
  userRole: {
    findMany(args: {
      where: { userId: string; role: { isActive: true } };
      select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } };
    }): Promise<Array<{ role: { permissions: Array<{ permission: { code: string } }> } }>>;
  };
}

/** Resolves global-role permissions from the DB; role names never authorize. */
export class AuthorizationService {
  constructor(private readonly prisma: AuthorizationPrisma) {}

  /**
   * Hub scope of the account: an explicit grant on that hub, or organization-wide scope for the
   * holder of `iam.user.assign-hub` (the organization's hub administrator), who sees every hub.
   */
  async hasHubAccess(userId: string, hubId: string): Promise<boolean> {
    const [user, access] = await Promise.all([
      this.prisma.user.findFirst({ where: { id: userId, status: 'ACTIVE' } }),
      this.prisma.userHubAccess.findFirst({ where: { userId, hubId, isActive: true }, select: { userId: true } }),
    ]);
    if (user === null) return false;
    if (access !== null) return true;
    return this.hasOrganizationWideScope(userId);
  }

  /** True when the account administers hub access, so no per-hub grant is required. */
  private async hasOrganizationWideScope(userId: string): Promise<boolean> {
    const assignments = await this.prisma.userRole.findMany({
      where: { userId, role: { isActive: true } },
      select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } },
    });
    return assignments.some((assignment) =>
      assignment.role.permissions.some((grant) => grant.permission.code === HUB_SCOPE_ALL_PERMISSION));
  }

  async getEffectivePermissions(userId: string, hubId: string): Promise<Set<string>> {
    if (!await this.hasHubAccess(userId, hubId)) return new Set();
    const assignments = await this.prisma.userRole.findMany({
      where: { userId, role: { isActive: true } },
      select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } },
    });
    return new Set(assignments.flatMap((assignment) => assignment.role.permissions.map((grant) => grant.permission.code)));
  }

  async hasAll(userId: string, hubId: string, codes: readonly string[]): Promise<boolean> {
    const permissions = await this.getEffectivePermissions(userId, hubId);
    return codes.every((code) => permissions.has(code));
  }
}
