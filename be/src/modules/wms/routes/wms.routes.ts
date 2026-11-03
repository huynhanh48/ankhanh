import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import { requireHubAccess } from "../../iam/policies/authorization.middleware.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { WmsController } from "../controllers/wms.controller.js";

export const buildWmsRouter = (controller: WmsController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  router.post("/hubs", auth, requirePermission("wms.hub.create"), controller.createHub);
  router.get("/hubs", auth, requirePermission("wms.hub.read"), controller.listHubs);
  router.patch("/hubs/:id", auth, requirePermission("wms.hub.update"), controller.updateHub);
  router.delete("/hubs/:id", auth, requirePermission("wms.hub.delete"), controller.deactivateHub);
  router.get("/hubs/:id", auth, requirePermission("wms.hub.read"), controller.getHub);
  router.post("/hubs/:id/locations", auth, requirePermission("wms.location.create"), controller.createLocation);
  router.get("/hubs/:id/locations", auth, requirePermission("wms.location.read"), controller.listLocations);
  router.get("/hubs/:id/packages", auth, requirePermission("package.read"), requireHubAccess((request) => Array.isArray(request.params.id) ? request.params.id[0] : request.params.id), controller.listHubPackages);
  router.get("/hubs/:id/receivable-packages", auth, requirePermission("package.receive"), requireHubAccess((request) => Array.isArray(request.params.id) ? request.params.id[0] : request.params.id), controller.listReceivablePackages);
  router.post("/hubs/:id/packages/receive", auth, requirePermission("package.receive"), requireHubAccess((request) => Array.isArray(request.params.id) ? request.params.id[0] : request.params.id), controller.receivePackages);
  router.post("/hubs/:id/packages/:packageId/undo-receipt", auth, requirePermission("package.receive"), requireHubAccess((request) => Array.isArray(request.params.id) ? request.params.id[0] : request.params.id), controller.undoPackageReceipt);
  return router;
};
