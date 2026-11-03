import { z } from 'zod';

const id = z.string().uuid();
export const loginDto = z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(1024) });
export const refreshDto = z.object({ refreshToken: z.string().min(1) });
export const createRoleDto = z.object({ code: z.string().trim().min(1).max(64).regex(/^[a-z0-9._-]+$/), name: z.string().trim().min(1).max(100), description: z.string().trim().max(500).nullable().optional() });
export const updateRoleDto = createRoleDto.partial().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export const replaceRolePermissionsDto = z.object({ permissionIds: z.array(id).max(500).transform((ids) => [...new Set(ids)]) });
export const addUserRoleDto = z.object({ roleId: id });
export const createUserDto = z.object({
  email: z.string().trim().email().max(320).transform((value) => value.toLowerCase()),
  fullName: z.string().trim().min(1).max(255),
  phone: z.string().trim().max(32).optional(),
  password: z.string().min(12).max(1024),
  roleId: id,
});
export const addUserHubDto = z.object({ hubId: id });
export const userHubParamsDto = z.object({ id, hubId: id });
export const entityIdDto = z.object({ id });
export const listUsersQueryDto = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  search: z.string().trim().max(128).optional(),
});

export type LoginDto = z.infer<typeof loginDto>;
export type CreateRoleDto = z.infer<typeof createRoleDto>;
export type UpdateRoleDto = z.infer<typeof updateRoleDto>;
export type CreateUserDto = z.infer<typeof createUserDto>;
export type ListUsersQuery = z.infer<typeof listUsersQueryDto>;
