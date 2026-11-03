import { Router } from "express";
import { authenticate, requireAnyPermission, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { TripPositionController } from "../controllers/trip-position.controller.js";

/**
 * Driver position sharing and the dispatch map feed.
 * Writing needs trip.position.share, reading (latest + history) needs trip.position.read,
 * and both are hub-scoped per trip inside the service.
 */
export const buildTripPositionRouter = (controller: TripPositionController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  // Fleet monitoring and the driver's own trip list.
  router.get("/positions/fleet", auth, requirePermission("trip.position.read"), controller.fleet);
  // The driver screen allows trip.position.share or manager/dispatcher with trip.read/tms:manage.
  router.get("/driver/trips", auth, requireAnyPermission("trip.position.share", "trip.read", "tms:manage"), controller.myTrips);
  router.post("/trips/:id/position-session", auth, requireAnyPermission("trip.position.share", "trip.dispatch", "tms:manage"), controller.startSharing);
  router.delete("/trips/:id/position-session", auth, requireAnyPermission("trip.position.share", "trip.dispatch", "tms:manage"), controller.stopSharing);
  router.post("/trips/:id/position", auth, requireAnyPermission("trip.position.share", "trip.dispatch", "tms:manage"), controller.record);
  router.get("/trips/:id/position", auth, requirePermission("trip.position.read"), controller.latest);
  router.get("/trips/:id/positions", auth, requirePermission("trip.position.read"), controller.history);
  return router;
};
