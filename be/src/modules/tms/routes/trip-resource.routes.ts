import { Router } from "express";
import { authenticate, requireAnyPermission, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { TripResourceController } from "../controllers/trip-resource.controller.js";

/**
 * Resource availability for trip planning.
 *
 * This router is mounted before the TMS router so the static `/trips/route-preview` path is not
 * swallowed by `/trips/:id`. Hub scope is always enforced inside the service.
 */
export const buildTripResourceRouter = (controller: TripResourceController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  const planner = requireAnyPermission("trip.plan", "trip.create", "trip.read");

  router.get("/resources/vehicles", auth, planner, controller.listVehicles);
  router.get("/resources/drivers", auth, planner, controller.listDrivers);
  router.post("/resources/check", auth, planner, controller.check);
  router.get("/trips/route-preview", auth, planner, controller.routePreview);
  router.get("/trips/:id/resource-availability", auth, requirePermission("trip.read"), controller.tripState);
  router.patch("/trips/:id/assignment", auth, requirePermission("trip.plan"), controller.assign);
  return router;
};
