import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { ManifestController } from "../controllers/manifest.controller.js";
export const buildManifestsRouter = (controller: ManifestController, tokens: TokenService, iam: IamService): Router => {
  const router = Router(); const auth = authenticate(tokens, iam);
  router.post("/manifests", auth, requirePermission("manifest.create"), controller.create);
  router.get("/manifests/:id", auth, requirePermission("manifest.read"), controller.get);
  router.post("/manifests/:id/confirm", auth, requirePermission("manifest.confirm"), controller.confirm);
  return router;
};
