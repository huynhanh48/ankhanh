import { Router } from 'express';
import { authenticate, requirePermission } from '../../iam/policies/iam.policy.js';
import type { IamService } from '../../iam/services/iam.service.js';
import type { TokenService } from '../../iam/services/token.service.js';
import { AuditController } from '../controllers/audit.controller.js';

export const buildAuditRouter = (controller: AuditController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  router.get('/', authenticate(tokens, iam), requirePermission('iam.audit.read'), controller.list);
  return router;
};
