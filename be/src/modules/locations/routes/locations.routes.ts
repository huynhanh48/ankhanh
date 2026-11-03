import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { LocationsController } from "../controllers/locations.controller.js";

export const buildLocationsRouter = (controller: LocationsController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  // Public location lookup for landing page quote calculator
  router.get("/public/locations/provinces", controller.listProvinces);
  router.get("/public/locations/provinces/:provinceCode/wards", controller.listWards);

  router.get("/locations/provinces", auth, requirePermission("location.read"), controller.listProvinces);
  router.get("/locations/provinces/:provinceCode/wards", auth, requirePermission("location.read"), controller.listWards);
  router.get("/locations/provinces/:provinceCode/wards/:wardCode", auth, requirePermission("location.read"), controller.getWard);
  router.get("/locations/resolve", auth, requirePermission("location.read"), controller.resolve);
  router.get("/locations/places/autocomplete", auth, requirePermission("location.read"), controller.autocomplete);
  router.get("/locations/places/detail", auth, requirePermission("location.read"), controller.placeDetail);
  router.get("/locations/places/reverse", auth, requirePermission("location.read"), controller.reverseGeocode);
  router.post("/locations/refresh", auth, requirePermission("location.refresh"), controller.refresh);
  return router;
};
