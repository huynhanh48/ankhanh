import type { AuditService } from '../../audit/services/audit.service.js';
import { conflict, forbidden, notFound, unauthorized, validation } from '../iam.errors.js';
import type { CreateRoleDto, CreateUserDto, LoginDto, ListUsersQuery, UpdateRoleDto } from '../dtos/iam.dto.js';
import { IamRepository } from '../repositories/iam.repository.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';
import type { PublicUser, RequestContext, TokenPair } from '../iam.types.js';

const ACTIVE = 'ACTIVE';
const prismaCode = (error: unknown): string | undefined => typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : undefined;

export class IamService {
  constructor(
    private readonly repository: IamRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly refreshTtlMs: number,
  ) {}

  async login(input: LoginDto, context: RequestContext): Promise<{ user: PublicUser; tokens: TokenPair }> {
    const user = await this.repository.findUserForLogin(input.email.toLowerCase());
    if (!user?.passwordHash || user.status !== ACTIVE || !await this.passwords.verify(user.passwordHash, input.password)) {
      await this.record('AUTH_LOGIN_FAILED', 'user', user?.id, context, { email: input.email.toLowerCase() });
      throw unauthorized('Invalid email or password');
    }
    const tokens = await this.issueSession(user.id);
    const publicUser = await this.repository.findPublicUser(user.id);
    if (!publicUser) throw unauthorized('Account no longer exists');
    await this.record('AUTH_LOGIN', 'user', user.id, context);
    return { user: publicUser, tokens };
  }

  async refresh(refreshToken: string, context: RequestContext): Promise<TokenPair> {
    const claims = this.tokens.verifyRefresh(refreshToken);
    const session = await this.repository.findRefreshSession(claims.jti);
    const isCurrent = session && !session.revokedAt && session.userId === claims.sub && session.expiresAt > new Date() && session.tokenHash === this.tokens.hashRefreshToken(refreshToken);
    if (!isCurrent || !await this.repository.revokeRefreshSession(claims.jti, new Date())) {
      // A reused/revoked token is rejected; issuing no replacement prevents replay.
      await this.record('AUTH_REFRESH_REJECTED', 'refreshToken', claims.jti, context, { userId: claims.sub });
      throw unauthorized('Refresh token is invalid or has already been used');
    }
    const tokens = await this.issueSession(claims.sub);
    await this.record('AUTH_REFRESH', 'user', claims.sub, context);
    return tokens;
  }

  async logout(refreshToken: string | undefined, context: RequestContext): Promise<void> {
    if (!refreshToken) return;
    try {
      const claims = this.tokens.verifyRefresh(refreshToken);
      await this.repository.revokeRefreshSession(claims.jti, new Date());
      await this.record('AUTH_LOGOUT', 'user', claims.sub, context);
    } catch { /* logout is idempotent and must not reveal token validity */ }
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.repository.findPublicUser(userId);
    if (!user || user.status !== ACTIVE) throw unauthorized('Account is not active');
    return user;
  }

  listPermissions() { return this.repository.listPermissions(); }
  listRoles() { return this.repository.listRoles(); }
  listUsers(query: ListUsersQuery) { return this.repository.listUsers(query); }

  async createUser(input: CreateUserDto, context: RequestContext) {
    if (!await this.repository.roleExists(input.roleId)) throw notFound('Role not found');
    try {
      const user = await this.repository.createUser({
        email: input.email,
        fullName: input.fullName,
        phone: input.phone || undefined,
        passwordHash: await this.passwords.hash(input.password),
        roleId: input.roleId,
      });
      await this.record('IAM_USER_CREATED', 'user', user.id, context, { roleId: input.roleId });
      return user;
    } catch (error: unknown) {
      if (prismaCode(error) === 'P2002') throw conflict('Email already exists');
      throw error;
    }
  }

  async createRole(input: CreateRoleDto, context: RequestContext) {
    try { const role = await this.repository.createRole(input); await this.record('IAM_ROLE_CREATED', 'role', role.id, context); return role; }
    catch (error: unknown) { if (prismaCode(error) === 'P2002') throw conflict('Role name already exists'); throw error; }
  }
  async updateRole(id: string, input: UpdateRoleDto, context: RequestContext) {
    try { const role = await this.repository.updateRole(id, input); await this.record('IAM_ROLE_UPDATED', 'role', id, context); return role; }
    catch (error: unknown) { if (prismaCode(error) === 'P2025') throw notFound('Role not found'); if (prismaCode(error) === 'P2002') throw conflict('Role name already exists'); throw error; }
  }
  async deleteRole(id: string, context: RequestContext) {
    try { await this.repository.deleteRole(id); await this.record('IAM_ROLE_DELETED', 'role', id, context); }
    catch (error: unknown) { if (prismaCode(error) === 'P2025') throw notFound('Role not found'); throw error; }
  }
  async replaceRolePermissions(roleId: string, permissionIds: string[], context: RequestContext) {
    if (!await this.repository.roleExists(roleId)) throw notFound('Role not found');
    if (permissionIds.length !== await this.repository.countPermissions(permissionIds)) throw validation('One or more permissions do not exist');
    const role = await this.repository.replaceRolePermissions(roleId, permissionIds);
    await this.record('IAM_ROLE_PERMISSIONS_REPLACED', 'role', roleId, context, { permissionIds });
    return role;
  }
  async addUserRole(userId: string, roleId: string, context: RequestContext) {
    if (context.userId === userId) throw forbidden('You cannot assign a role to yourself');
    if (!await this.repository.userExists(userId)) throw notFound('User not found');
    if (!await this.repository.roleExists(roleId)) throw notFound('Role not found');
    try { await this.repository.addUserRole(userId, roleId); }
    catch (error: unknown) { if (prismaCode(error) === 'P2002') throw conflict('User already has this role'); throw error; }
    await this.record('IAM_USER_ROLE_ADDED', 'user', userId, context, { roleId });
  }
  async removeUserRole(userId: string, roleId: string, context: RequestContext) {
    try { await this.repository.removeUserRole(userId, roleId); }
    catch (error: unknown) { if (prismaCode(error) === 'P2025') throw notFound('User does not have this role'); throw error; }
    await this.record('IAM_USER_ROLE_REMOVED', 'user', userId, context, { roleId });
  }
  async listUserHubAccess(userId: string) {
    if (!await this.repository.userExists(userId)) throw notFound('User not found');
    return this.repository.listUserHubAccess(userId);
  }
  async addUserHubAccess(userId: string, hubId: string, context: RequestContext) {
    if (context.userId === userId) throw forbidden('You cannot grant hub access to yourself');
    if (!await this.repository.userExists(userId)) throw notFound('User not found');
    if (!await this.repository.hubExists(hubId)) throw notFound('Active hub not found');
    const access = await this.repository.addUserHubAccess(userId, hubId);
    await this.record('IAM_USER_HUB_ACCESS_GRANTED', 'user', userId, context, { hubId });
    return access;
  }
  async removeUserHubAccess(userId: string, hubId: string, context: RequestContext) {
    try { await this.repository.removeUserHubAccess(userId, hubId); }
    catch (error: unknown) { if (prismaCode(error) === 'P2025') throw notFound('User does not have access to this hub'); throw error; }
    await this.record('IAM_USER_HUB_ACCESS_REMOVED', 'user', userId, context, { hubId });
  }

  private async issueSession(userId: string): Promise<TokenPair> {
    const tokens = this.tokens.issue(userId);
    const claims = this.tokens.verifyRefresh(tokens.refreshToken);
    await this.repository.createRefreshSession({ id: claims.jti, userId, tokenHash: this.tokens.hashRefreshToken(tokens.refreshToken), familyId: claims.jti, expiresAt: new Date(Date.now() + this.refreshTtlMs) });
    return tokens;
  }
  private record(action: string, entityType: string, entityId: string | undefined, context: RequestContext, metadata?: Record<string, unknown>) {
    return this.audit.record({ action, entityType, entityId, actorId: context.userId, ipAddress: context.ipAddress, userAgent: context.userAgent, metadata });
  }
}
