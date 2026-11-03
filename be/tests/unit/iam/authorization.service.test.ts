import { describe, expect, it, vi } from 'vitest';
import { AuthorizationService } from '../../../src/modules/iam/services/authorization.service.js';

const prismaWith = (assignments: unknown[] = [], hasAccess = true) => ({
  user: { findFirst: vi.fn().mockResolvedValue(hasAccess ? { id: 'user-1' } : null) },
  userHubAccess: { findFirst: vi.fn().mockResolvedValue(hasAccess ? { userId: 'user-1' } : null) },
  userRole: { findMany: vi.fn().mockResolvedValue(assignments) },
});

const effectivePermissionsSelect = { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } };

describe('AuthorizationService.getEffectivePermissions', () => {
  it('merges and de-duplicates permissions across global active roles', async () => {
    const prisma = prismaWith([
      { role: { permissions: [{ permission: { code: 'shipment.read' } }, { permission: { code: 'shipment.update' } }] } },
      { role: { permissions: [{ permission: { code: 'shipment.update' } }, { permission: { code: 'invoice.read' } }] } },
    ]);
    const service = new AuthorizationService(prisma);

    await expect(service.getEffectivePermissions('user-1', 'hub-1')).resolves.toEqual(new Set(['shipment.read', 'shipment.update', 'invoice.read']));
    expect(prisma.userRole.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', role: { isActive: true } },
      select: effectivePermissionsSelect,
    });
  });

  it('excludes disabled roles in the database query', async () => {
    const prisma = prismaWith([{ role: { permissions: [{ permission: { code: 'hub.read' } }] } }]);
    const service = new AuthorizationService(prisma);

    await expect(service.getEffectivePermissions('user-1', 'hub-1')).resolves.toEqual(new Set(['hub.read']));
    expect(prisma.userRole.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'user-1', role: { isActive: true } },
    }));
  });

  it('returns no permissions after hub access is disabled or removed', async () => {
    const prisma = prismaWith([], false);
    const service = new AuthorizationService(prisma);

    await expect(service.getEffectivePermissions('user-1', 'hub-1')).resolves.toEqual(new Set());
    expect(prisma.userRole.findMany).not.toHaveBeenCalled();
  });

describe('AuthorizationService.hasHubAccess', () => {
  it('accepts an explicit hub grant', async () => {
    const prisma = prismaWith([], true);
    await expect(new AuthorizationService(prisma as never).hasHubAccess('user-1', 'hub-1')).resolves.toBe(true);
  });

  it('accepts the hub administrator without any grant, so the bootstrap admin is not locked out', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'user-1' }) },
      userHubAccess: { findFirst: vi.fn().mockResolvedValue(null) },
      userRole: { findMany: vi.fn().mockResolvedValue([{ role: { permissions: [{ permission: { code: 'iam.user.assign-hub' } }] } }]) },
    };
    await expect(new AuthorizationService(prisma as never).hasHubAccess('user-1', 'hub-1')).resolves.toBe(true);
  });

  it('refuses an account with neither a grant nor the hub-administrator permission', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'user-1' }) },
      userHubAccess: { findFirst: vi.fn().mockResolvedValue(null) },
      userRole: { findMany: vi.fn().mockResolvedValue([{ role: { permissions: [{ permission: { code: 'trip.read' } }] } }]) },
    };
    await expect(new AuthorizationService(prisma as never).hasHubAccess('user-1', 'hub-1')).resolves.toBe(false);
  });
});
});
