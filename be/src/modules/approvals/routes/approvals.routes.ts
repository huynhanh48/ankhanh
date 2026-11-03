import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { ApprovalController } from "../controllers/approval.controller.js";
export const buildApprovalsRouter = (controller: ApprovalController, tokens: TokenService, iam: IamService): Router => {
  const router = Router(); const auth = authenticate(tokens, iam);
  router.get("/departure-approvals", auth, requirePermission("trip.departure.approve"), controller.list);
  router.post("/trips/:id/departure-approvals", auth, requirePermission("trip.departure.request"), controller.request);
  router.post("/departure-approvals/:id/approve", auth, requirePermission("trip.departure.approve"), controller.approve);
  router.post("/departure-approvals/:id/reject", auth, requirePermission("trip.departure.approve"), controller.reject);
  router.get("/trips/:id/departure-readiness", auth, requirePermission("trip.depart"), controller.departureReadiness);
  router.post("/trips/:id/depart", auth, requirePermission("trip.depart"), controller.depart);
  return router;
};
