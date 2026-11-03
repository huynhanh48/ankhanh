import { describe, expect, it } from 'vitest';
import { SYSTEM_PERMISSION_DEFINITIONS } from '../../../src/modules/iam/system-bootstrap.js';

describe('system permission labels', () => {
  it('defines a unique Vietnamese name and description for each permission code', () => {
    const codes = SYSTEM_PERMISSION_DEFINITIONS.map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(
      SYSTEM_PERMISSION_DEFINITIONS.every(
        ({ code, name, description }) =>
          name.trim().length > 0 &&
          String(name) !== String(code) &&
          Boolean(description?.trim()),
      ),
    ).toBe(true);
  });

  it('includes the permission required to create user accounts', () => {
    expect(SYSTEM_PERMISSION_DEFINITIONS).toContainEqual(
      expect.objectContaining({
        code: 'iam.user.create',
        name: 'Tạo tài khoản',
      }),
    );
  });
});
