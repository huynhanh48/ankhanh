import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { ReportController } from "../controllers/report.controller.js";
export const buildReportsRouter = (controller: ReportController, tokens: TokenService, iam: IamService): Router => {
  const router = Router(); const auth = authenticate(tokens, iam);
  router.get("/reports/summary", auth, requirePermission("report.read"), controller.summary);
  return router;
};
