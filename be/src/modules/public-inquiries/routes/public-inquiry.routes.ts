import { Router } from "express";
import { inquiryLimiter } from "../../../shared/middlewares/rate-limit.js";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { PublicInquiryController } from "../controllers/public-inquiry.controller.js";

export const buildPublicInquiryRouter = (
  controller: PublicInquiryController,
  tokens?: TokenService,
  iam?: IamService,
): Router => {
  const router = Router();
  // Public endpoint for submitting inquiries (rate-limited)
  router.post("/inquiries", inquiryLimiter, controller.create);

  // Authenticated admin endpoint for viewing inquiries
  if (tokens && iam) {
    const auth = authenticate(tokens, iam);
    router.post("/admin/inquiries", auth, requirePermission("inquiry.create"), controller.create);
    router.get("/inquiries/:id", auth, requirePermission("inquiry.read"), controller.detail);
    router.put("/inquiries/:id", auth, requirePermission("inquiry.update"), controller.update);
    router.delete("/inquiries/:id", auth, requirePermission("inquiry.delete"), controller.remove);
    router.get("/inquiries", auth, requirePermission("inquiry.read"), controller.list);
  }

  return router;
};
