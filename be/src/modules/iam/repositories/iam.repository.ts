import type { Permission as DbPermission, Prisma, PrismaClient, RefreshToken, Role as DbRole, User as DbUser } from '@prisma/client';
import type { Permission, Role, UserIdentity, UserStatus } from '../iam.types.js';
import type { ListUsersQuery } from '../dtos/iam.dto.js';

export interface RefreshSession extends Pick<RefreshToken, 'id' | 'userId' | 'tokenHash' | 'expiresAt' | 'revokedAt'> {}
type RoleRow = DbRole & { permissions: Array<{ permission: DbPermission }> };
type UserRow = DbUser & { roles: Array<{ role: RoleRow }> };

/** Database adapter. Services use stable domain shapes rather than Prisma rows. */
export class IamRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserForLogin(email: string): Promise<UserIdentity | null> {
    const user = await this.prisma.user.findUnique({ where: { email }, include: { roles: { where: { role: { isActive: true } }, include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
    return user ? this.toIdentity(user) : null;
  }

  async findPublicUser(userId: string): Promise<{ id: string; email: string; status: UserStatus; roles: Role[]; permissions: Permission[] } | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { roles: { where: { role: { isActive: true } }, include: { role: { include: { permissions: { include: { permission: true } } } } } } } });
    return user ? this.toPublicUser(user) : null;
  }

  listPermissions(): Promise<Permission[]> { return this.prisma.permission.findMany({ orderBy: { code: 'asc' } }); }
  async listRoles(): Promise<Role[]> { const rows = await this.prisma.role.findMany({ include: { permissions: { include: { permission: true } } }, orderBy: { name: 'asc' } }); return rows.map((row) => this.toRole(row)); }
  async listUsers(query: ListUsersQuery) {
    const where: Prisma.UserWhereInput = query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: 'insensitive' } },
            { fullName: { contains: query.search, mode: 'insensitive' } },
            { phone: { contains: query.search } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          roles: { include: { role: { select: { id: true, code: true, name: true } } } },
          hubAccess: { include: { hub: { select: { id: true, code: true, name: true } } } },
        },
        orderBy: { email: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }
  async createUser(input: { email: string; fullName: string; phone?: string; passwordHash: string; roleId: string }) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          fullName: input.fullName,
          phone: input.phone || null,
          passwordHash: input.passwordHash,
          status: "ACTIVE",
          roles: { create: { role: { connect: { id: input.roleId } } } },
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          roles: { include: { role: { select: { id: true, code: true, name: true } } } },
          hubAccess: { include: { hub: { select: { id: true, code: true, name: true } } } },
        },
      });
      return user;
    });
  }
  async getRole(id: string): Promise<Role | null> { const row = await this.prisma.role.findUnique({ where: { id }, include: { permissions: { include: { permission: true } } } }); return row ? this.toRole(row) : null; }
  async createRole(data: { code: string; name: string; description?: string | null }): Promise<Role> { const row = await this.prisma.role.create({ data, include: { permissions: { include: { permission: true } } } }); return this.toRole(row); }
  async updateRole(id: string, data: { name?: string; description?: string | null }): Promise<Role> { const row = await this.prisma.role.update({ where: { id }, data, include: { permissions: { include: { permission: true } } } }); return this.toRole(row); }
  deleteRole(id: string): Promise<void> { return this.prisma.role.delete({ where: { id } }).then(() => undefined); }

  async replaceRolePermissions(roleId: string, permissionIds: string[]): Promise<Role> {
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (permissionIds.length) await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId, permissionId })) });
      return tx.role.findUniqueOrThrow({ where: { id: roleId }, include: { permissions: { include: { permission: true } } } });
    });
    return this.toRole(row);
  }

  countPermissions(ids: string[]): Promise<number> { return this.prisma.permission.count({ where: { id: { in: ids } } }); }
  userExists(id: string): Promise<boolean> { return this.prisma.user.count({ where: { id } }).then((count) => count > 0); }
  roleExists(id: string): Promise<boolean> { return this.prisma.role.count({ where: { id } }).then((count) => count > 0); }
  addUserRole(userId: string, roleId: string): Promise<void> { return this.prisma.userRole.create({ data: { userId, roleId } }).then(() => undefined); }
  removeUserRole(userId: string, roleId: string): Promise<void> { return this.prisma.userRole.delete({ where: { userId_roleId: { userId, roleId } } }).then(() => undefined); }
  hubExists(id: string): Promise<boolean> { return this.prisma.hub.count({ where: { id, isActive: true } }).then((count) => count > 0); }
  listUserHubAccess(userId: string) { return this.prisma.userHubAccess.findMany({ where: { userId }, include: { hub: true }, orderBy: { grantedAt: "asc" } }); }
  addUserHubAccess(userId: string, hubId: string) { return this.prisma.userHubAccess.upsert({ where: { userId_hubId: { userId, hubId } }, update: { isActive: true }, create: { userId, hubId }, include: { hub: true } }); }
  removeUserHubAccess(userId: string, hubId: string): Promise<void> { return this.prisma.userHubAccess.delete({ where: { userId_hubId: { userId, hubId } } }).then(() => undefined); }

  createRefreshSession(data: { id: string; userId: string; tokenHash: string; expiresAt: Date; familyId: string }): Promise<RefreshSession> { return this.prisma.refreshToken.create({ data }); }
  findRefreshSession(id: string): Promise<RefreshSession | null> { return this.prisma.refreshToken.findUnique({ where: { id } }); }
  revokeRefreshSession(id: string, now: Date): Promise<boolean> { return this.prisma.refreshToken.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } }).then((result) => result.count === 1); }

  private toRole(row: RoleRow): Role { return { id: row.id, code: row.code, name: row.name, description: row.description, permissions: row.permissions.map((grant) => grant.permission) }; }
  private toIdentity(row: UserRow): UserIdentity { return { id: row.id, email: row.email, passwordHash: row.passwordHash, status: row.status as UserStatus, roles: row.roles.map((assignment) => this.toRole(assignment.role)) }; }
  private toPublicUser(row: UserRow): { id: string; email: string; status: UserStatus; roles: Role[]; permissions: Permission[] } {
    const roles = row.roles.map((assignment) => this.toRole(assignment.role));
    const permissions = [...new Map(roles.flatMap((role) => role.permissions ?? []).map((permission) => [permission.id, permission])).values()];
    return { id: row.id, email: row.email, status: row.status as UserStatus, roles, permissions };
  }
}
