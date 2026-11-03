import { describe, expect, it, vi } from 'vitest';
import { IamService } from '../../../src/modules/iam/services/iam.service.js';

const service = (repository: { userExists: ReturnType<typeof vi.fn>; roleExists: ReturnType<typeof vi.fn>; addUserRole: ReturnType<typeof vi.fn> }) => new IamService(
  repository as never,
  {} as never,
  {} as never,
  { record: vi.fn() } as never,
  1,
);

describe('IamService.addUserRole', () => {
  it('rejects self-assignment before accessing role persistence', async () => {
    const repository = { userExists: vi.fn(), roleExists: vi.fn(), addUserRole: vi.fn() };
    await expect(service(repository).addUserRole('user-1', 'role-1', { userId: 'user-1' })).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(repository.userExists).not.toHaveBeenCalled();
    expect(repository.addUserRole).not.toHaveBeenCalled();
  });
});

describe('IamService.createUser', () => {
  it('hashes the initial password, assigns the selected role, and records the user', async () => {
    const user = {
      id: 'user-2',
      email: 'new@example.com',
      fullName: 'New User',
      status: 'ACTIVE',
      roles: [{ role: { id: 'role-1', code: 'warehouse.staff', name: 'Nhân viên kho' } }],
      hubAccess: [],
    };
    const repository = {
      roleExists: vi.fn().mockResolvedValue(true),
      createUser: vi.fn().mockResolvedValue(user),
    };
    const passwords = { hash: vi.fn().mockResolvedValue('argon-hash') };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const iam = new IamService(
      repository as never,
      passwords as never,
      {} as never,
      audit as never,
      1,
    );

    await expect(
      iam.createUser(
        {
          email: 'new@example.com',
          fullName: 'New User',
          password: 'a-long-initial-password',
          roleId: 'role-1',
        },
        { userId: 'admin-1' },
      ),
    ).resolves.toEqual(user);

    expect(passwords.hash).toHaveBeenCalledWith('a-long-initial-password');
    expect(repository.createUser).toHaveBeenCalledWith({
      email: 'new@example.com',
      fullName: 'New User',
      phone: undefined,
      passwordHash: 'argon-hash',
      roleId: 'role-1',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'IAM_USER_CREATED',
        entityId: 'user-2',
      }),
    );
  });

  it('rejects creation if the initial role does not exist', async () => {
    const repository = {
      roleExists: vi.fn().mockResolvedValue(false),
      createUser: vi.fn(),
    };
    const iam = new IamService(
      repository as never,
      { hash: vi.fn() } as never,
      {} as never,
      { record: vi.fn() } as never,
      1,
    );

    await expect(
      iam.createUser(
        {
          email: 'new@example.com',
          fullName: 'New User',
          password: 'a-long-initial-password',
          roleId: 'missing-role',
        },
        { userId: 'admin-1' },
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(repository.createUser).not.toHaveBeenCalled();
  });
});
