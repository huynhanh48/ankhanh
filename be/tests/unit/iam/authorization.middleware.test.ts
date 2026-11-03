import { describe, expect, it, vi } from 'vitest';
import {
  configureAuthorization,
  requireAllPermissions,
  requireAnyPermission,
  requireHubAccess,
  requirePermission,
} from '../../../src/modules/iam/policies/authorization.middleware.js';

type Auth = { userId: string; hubId: string; permissions?: Set<string> };
type Middleware = (request: { auth?: Auth }, response: unknown, next: ReturnType<typeof vi.fn>) => Promise<void>;

const invoke = async (middleware: Middleware, auth?: Auth) => {
  const next = vi.fn();
  await middleware({ auth }, {}, next);
  return next;
};

const expectForbidden = (next: ReturnType<typeof vi.fn>) => {
  expect(next).toHaveBeenCalledOnce();
  expect(next.mock.calls[0]?.[0]).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
};

describe('authorization middleware', () => {
  it('allows a request with the required permission', async () => {
    const next = await invoke(requirePermission('shipment.update') as Middleware, {
      userId: 'user-1', hubId: 'hub-1', permissions: new Set(['shipment.update']),
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('returns 403 for a missing permission', async () => {
    const next = await invoke(requirePermission('shipment.update') as Middleware, {
      userId: 'user-1', hubId: 'hub-1', permissions: new Set(['shipment.read']),
    });
    expectForbidden(next);
  });

  it('requires every requested permission for requireAllPermissions', async () => {
    const next = await invoke(requireAllPermissions('shipment.read', 'shipment.update') as Middleware, {
      userId: 'user-1', hubId: 'hub-1', permissions: new Set(['shipment.read']),
    });
    expectForbidden(next);
  });

  it('allows any matching permission for requireAnyPermission', async () => {
    const next = await invoke(requireAnyPermission('shipment.delete', 'shipment.read') as Middleware, {
      userId: 'user-1', hubId: 'hub-1', permissions: new Set(['shipment.read']),
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('returns 403 when the user does not have active hub access', async () => {
    configureAuthorization({ hasHubAccess: vi.fn().mockResolvedValue(false) } as never);
    const next = await invoke(requireHubAccess() as Middleware, { userId: 'user-1', hubId: 'hub-1' });
    expect(next).toHaveBeenCalledOnce();
    expect(next.mock.calls[0]?.[0]).toMatchObject({ statusCode: 403, code: 'HUB_ACCESS_DENIED' });
  });
});
