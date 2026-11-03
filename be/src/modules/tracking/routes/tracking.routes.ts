import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { TrackingController } from "../controllers/tracking.controller.js";

export const buildTrackingRouter = (controller: TrackingController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  router.get("/public/tracking/:trackingNumber", controller.getStatus);
  router.get("/public/qr/:trackingNumber", controller.getPublicQr);
  router.get("/shipments/:id/qr", auth, requirePermission("shipment.read"), controller.getShipmentQr);
  router.get("/packages/:id/qr", auth, requirePermission("package.read"), controller.getPackageQr);
  return router;
};
