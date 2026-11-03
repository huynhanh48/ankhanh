import type { NextFunction, Request, Response } from 'express';

export type AuthorizationMiddleware = (request: { auth?: AuthContext }, response: Response, next: NextFunction) => void | Promise<void>;
import { AppError } from '../../../shared/errors/app-error.js';
import { AuthorizationService } from '../services/authorization.service.js';

type AuthContext = { userId: string; hubId?: string; organizationId?: string; permissions?: Set<string> };
type RequestWithAuth = Request & { auth?: AuthContext };
type HubIdResolver = (request: RequestWithAuth) => string | undefined;

let authorizationService: AuthorizationService | undefined;
/** Set once by the composition root; passing a fake implementation is convenient in tests. */
export const configureAuthorization = (service: AuthorizationService): void => { authorizationService = service; };

const forbidden = () => new AppError('Insufficient permission', 403, 'FORBIDDEN');
const unauthenticated = () => new AppError('Authentication required', 401, 'UNAUTHORIZED');

const getContext = (request: { auth?: AuthContext }, hubIdResolver?: HubIdResolver): { request: RequestWithAuth; userId: string; hubId: string } => {
  const requestWithAuth = request as RequestWithAuth;
  const auth = requestWithAuth.auth;
  const hubId = hubIdResolver ? hubIdResolver(requestWithAuth) : auth?.hubId ?? auth?.organizationId;
  if (!auth?.userId || !hubId) throw unauthenticated();
  return { request: requestWithAuth, userId: auth.userId, hubId };
};

const resolve = async (request: { auth?: AuthContext }): Promise<Set<string>> => {
  const context = getContext(request);
  if (context.request.auth?.permissions) return context.request.auth.permissions;
  if (!authorizationService) throw new AppError('Authorization service is not configured', 500, 'AUTHORIZATION_NOT_CONFIGURED');
  const permissions = await authorizationService.getEffectivePermissions(context.userId, context.hubId);
  if (context.request.auth) context.request.auth.permissions = permissions;
  return permissions;
};

const check = (predicate: (permissions: Set<string>, codes: readonly string[]) => boolean, codes: string[]): AuthorizationMiddleware => async (request, _response, next): Promise<void> => {
  try {
    if (!codes.length) throw new AppError('At least one permission is required', 500, 'AUTHORIZATION_CONFIGURATION_ERROR');
    if (!predicate(await resolve(request), codes)) throw forbidden();
    next();
  } catch (error) { next(error); }
};

export const requirePermission = (...codes: string[]): AuthorizationMiddleware => check((permissions, required) => required.every((code) => permissions.has(code)), codes);
export const requireAllPermissions = requirePermission;
export const requireAnyPermission = (...codes: string[]): AuthorizationMiddleware => check((permissions, required) => required.some((code) => permissions.has(code)), codes);

/** Explicitly validates active user plus active user-hub access; zero permissions is allowed. */
export const requireHubAccess = (hubIdResolver?: HubIdResolver): AuthorizationMiddleware => async (request, _response, next): Promise<void> => {
  try {
    const { userId, hubId } = getContext(request, hubIdResolver);
    if (!authorizationService) throw new AppError('Authorization service is not configured', 500, 'AUTHORIZATION_NOT_CONFIGURED');
    if (!await authorizationService.hasHubAccess(userId, hubId)) throw new AppError('Active hub access is required', 403, 'HUB_ACCESS_DENIED');
    next();
  } catch (error) { next(error); }
};
