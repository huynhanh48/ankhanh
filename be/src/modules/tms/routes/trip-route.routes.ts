import { Router } from "express";
import { authenticate, requireAnyPermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { TripRouteController } from "../controllers/trip-route.controller.js";

/**
 * Planned road route of one trip. Hub scope is enforced inside the service, so holding the
 * permission alone never reveals the route of a hub the account cannot reach.
 */
export const buildTripRouteRouter = (controller: TripRouteController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  router.get("/trips/:id/route-from-position", auth, requireAnyPermission("trip.read", "trip.position.read"), controller.positionRoute);
  router.get("/trips/:id/route-plan", auth, requireAnyPermission("trip.read", "trip.position.read"), controller.plan);
  return router;
};
