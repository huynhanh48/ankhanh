import { Router } from "express";
import { authenticate, requireAnyPermission, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { TmsController } from "../controllers/tms.controller.js";

export const buildTmsRouter = (controller: TmsController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  router.post("/routes", auth, requirePermission("route.create"), controller.createRoute);
  router.get("/routes", auth, requirePermission("route.read"), controller.listRoutes);
  router.get("/routes/:id", auth, requirePermission("route.read"), controller.getRoute);
  router.patch("/routes/:id", auth, requirePermission("route.update"), controller.updateRoute);

  router.post("/trips", auth, requirePermission("trip.create"), controller.createTrip);
  router.patch("/trips/:id", auth, requirePermission("trip.update"), controller.updateTrip);
  router.get("/trips/transfer-options", auth, requirePermission("trip.read"), controller.listTransferOptions);
  router.get("/trips", auth, requirePermission("trip.read"), controller.listTrips);
  router.get("/trips/planning-candidates", auth, requirePermission("package.read"), controller.listPlanningCandidates);
  router.get("/trips/:id/eligible-packages", auth, requirePermission("trip.read"), controller.listEligiblePackages);
  router.get("/trips/:id/loading-session", auth, requirePermission("trip.load"), controller.getLoadingSession);
  router.get("/trips/:id/unloading-session", auth, requirePermission("trip.unload"), controller.getUnloadingSession);
  router.post("/trips/:id/unloading-session", auth, requirePermission("trip.unload"), controller.startUnloading);
  router.get("/trips/:id", auth, requirePermission("trip.read"), controller.getTrip);
  router.post("/trips/:id/packages", auth, requirePermission("trip.plan"), controller.addPackages);
  router.delete("/trips/:id/packages/:packageId", auth, requirePermission("trip.plan"), controller.removePackage);
  // Bulk archive/restore of finished trips: the list screen sends the checked rows of a page.
  router.post("/trips/archive", auth, requireAnyPermission("trip.archive", "tms:manage"), controller.archiveTrips);
  router.post("/trips/unarchive", auth, requireAnyPermission("trip.archive", "tms:manage"), controller.restoreTrips);
  // Permanent delete: archived, undocumented trips only, and a separate permission.
  router.post("/trips/purge", auth, requireAnyPermission("trip.purge", "tms:manage"), controller.purgeTrips);
  router.post("/trips/:id/cancel", auth, requireAnyPermission("trip.cancel", "tms:manage"), controller.cancelTrip);
  router.post("/trips/:id/start-loading", auth, requirePermission("trip.start-loading"), controller.startLoading);
  router.post("/trips/:id/scan-load", auth, requirePermission("trip.load"), controller.scanLoad);
  router.post("/trips/:id/arrive", auth, requirePermission("trip.arrive"), controller.arrive);
  router.post("/trips/:id/start-unloading", auth, requirePermission("trip.unload"), controller.startUnloading);
  router.post("/trips/:id/scan-unload", auth, requirePermission("trip.unload"), controller.scanUnload);
  router.get("/trips/:id/load-summary", auth, requirePermission("trip.read"), controller.loadSummary);
  return router;
};
