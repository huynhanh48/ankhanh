import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { JwtClaims, TokenPair } from '../iam.types.js';
import { unauthorized } from '../iam.errors.js';

export interface TokenConfig {
  accessSecret: string;
  refreshSecret: string;
  accessTtl: string | number;
  refreshTtl: string | number;
}

export class TokenService {
  constructor(private readonly config: TokenConfig) {}

  issue(userId: string, refreshId = crypto.randomUUID()): TokenPair {
    const accessToken = jwt.sign({ sub: userId, jti: crypto.randomUUID(), type: 'access' }, this.config.accessSecret, { expiresIn: this.config.accessTtl as SignOptions['expiresIn'] });
    const refreshToken = jwt.sign({ sub: userId, jti: refreshId, type: 'refresh' }, this.config.refreshSecret, { expiresIn: this.config.refreshTtl as SignOptions['expiresIn'] });
    return { accessToken, refreshToken };
  }
  verifyAccess(token: string): JwtClaims { return this.verify(token, this.config.accessSecret, 'access'); }
  verifyRefresh(token: string): JwtClaims { return this.verify(token, this.config.refreshSecret, 'refresh'); }
  hashRefreshToken(token: string): string { return crypto.createHash('sha256').update(token).digest('hex'); }

  private verify(token: string, secret: string, type: JwtClaims['type']): JwtClaims {
    try {
      const claims = jwt.verify(token, secret) as JwtClaims;
      if (!claims.sub || !claims.jti || claims.type !== type) throw unauthorized('Invalid token');
      return claims;
    } catch (error) {
      if (error instanceof Error && error.name === 'IamError') throw error;
      throw unauthorized('Invalid or expired token');
    }
  }
}
