import type { ExportController } from "../controllers/export.controller.js";
import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { ReportController } from "../controllers/report.controller.js";
export const buildReportsRouter = (controller: ReportController, tokens: TokenService, iam: IamService, exports?: ExportController): Router => {
  const router = Router(); const auth = authenticate(tokens, iam);
  router.get("/reports/summary", auth, requirePermission("report.read"), controller.summary);
  if (exports) {
    router.post("/reports/packages.xlsx", auth, requirePermission("package.read"), exports.packages);
    router.get("/reports/packages.xlsx", auth, requirePermission("package.read"), exports.packages);
    router.get("/reports/trips/:id.xlsx", auth, requirePermission("trip.read"), requirePermission("package.read"), exports.trip);
  }
  return router;
};
