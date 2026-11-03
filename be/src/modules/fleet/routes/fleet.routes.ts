import { Router } from "express";
import { authenticate, requirePermission } from "../../iam/policies/iam.policy.js";
import type { IamService } from "../../iam/services/iam.service.js";
import type { TokenService } from "../../iam/services/token.service.js";
import { FleetController } from "../controllers/fleet.controller.js";

export const buildFleetRouter = (controller: FleetController, tokens: TokenService, iam: IamService): Router => {
  const router = Router();
  const auth = authenticate(tokens, iam);
  router.get("/vehicles", auth, requirePermission("fleet.vehicle.read"), controller.listVehicles);
  router.post("/vehicles", auth, requirePermission("fleet.vehicle.create"), controller.createVehicle);
  router.patch("/vehicles/:id", auth, requirePermission("fleet.vehicle.update"), controller.updateVehicle);
  router.put("/vehicles/:id", auth, requirePermission("fleet.vehicle.update"), controller.updateVehicle);
  router.get("/vehicles/:id", auth, requirePermission("fleet.vehicle.read"), controller.getVehicle);
  router.get("/drivers", auth, requirePermission("fleet.driver.read"), controller.listDrivers);
  router.post("/drivers", auth, requirePermission("fleet.driver.create"), controller.createDriver);
  router.patch("/drivers/:id", auth, requirePermission("fleet.driver.update"), controller.updateDriver);
  // Registered before /drivers/:id so the literal path wins.
  router.get("/drivers/linkable-users", auth, requirePermission("fleet.driver.read"), controller.listLinkableUsers);
  router.get("/drivers/:id", auth, requirePermission("fleet.driver.read"), controller.getDriver);
  return router;
};
