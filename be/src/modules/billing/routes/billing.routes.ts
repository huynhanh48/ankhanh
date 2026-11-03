import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { BillingController } from "../controllers/billing.controller.js";
export const buildBillingRouter = (controller: BillingController, tokens: TokenService, iam: IamService): Router => {
  const router = Router(); const auth = authenticate(tokens, iam);
  router.post("/shipments/:id/freight-charges", auth, requirePermission("billing.charge.create"), controller.createCharge);
  router.get("/shipments/:id/freight-charges", auth, requirePermission("billing.charge.read"), controller.listCharges);
  router.get("/freight-charges/:id", auth, requirePermission("billing.charge.read"), controller.getCharge);
  router.post("/freight-charges/:id/payments", auth, requirePermission("billing.payment.create"), controller.recordPayment);
  return router;
};
