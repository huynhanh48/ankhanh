export type UserStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DISABLED';

export interface Permission {
  id: string;
  code: string;
  name: string;
  description?: string | null;
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  permissions?: Permission[];
}

export interface UserIdentity {
  id: string;
  email: string;
  passwordHash: string | null;
  status: UserStatus;
  roles: Role[];
}

export interface PublicUser {
  id: string;
  email: string;
  status: UserStatus;
  roles: Role[];
  permissions: Permission[];
}

export interface JwtClaims { sub: string; jti: string; type: 'access' | 'refresh'; iat?: number; exp?: number; }
export interface TokenPair { accessToken: string; refreshToken: string; }
export interface RequestContext { userId?: string | null; ipAddress?: string | null; userAgent?: string | null; }
