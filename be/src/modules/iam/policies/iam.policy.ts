import type { NextFunction, Request, Response, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../iam.errors.js';
import { TokenService } from '../services/token.service.js';
import type { IamService } from '../services/iam.service.js';

declare global {
  namespace Express { interface Request { auth?: { userId: string; permissions: Set<string> }; } }
}

/** Dynamic authorization: permissions are loaded from DB on every authenticated request. */
export const authenticate = (tokens: TokenService, iam: IamService): RequestHandler => async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) throw unauthorized('Bearer access token is required');
    const claims = tokens.verifyAccess(header.slice(7));
    const user = await iam.me(claims.sub);
    req.auth = { userId: user.id, permissions: new Set(user.permissions.map((permission) => permission.code)) };
    next();
  } catch (error) { next(error); }
};

/** Do not authorize roles by name. Route policies always name a stable permission code. */
export const requirePermission = (code: string): RequestHandler => (req, _res, next) => {
  if (!req.auth) return next(unauthorized());
  if (!req.auth.permissions.has(code)) return next(forbidden());
  next();
};

export const requireAnyPermission = (...codes: string[]): RequestHandler => (req, _res, next) => {
  if (!req.auth) return next(unauthorized());
  if (!codes.some((code) => req.auth?.permissions.has(code))) return next(forbidden());
  next();
};
