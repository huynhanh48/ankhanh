import type { NextFunction, Request, Response } from "express";
import {
  assignTripResourcesDto,
  resourceCheckDto,
  resourceListQueryDto,
  routePreviewQueryDto,
} from "../dtos/trip-resource.dto.js";
import { idParamsDto } from "../dtos/tms.dto.js";
import { TripResourceService } from "../services/trip-resource.service.js";
import { TripRouteService } from "../services/trip-route.service.js";

const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });

/** Availability of trucks/drivers, the assignment command, and the create-form route preview. */
export class TripResourceController {
  constructor(
    private readonly resources: TripResourceService,
    private readonly routes: TripRouteService,
  ) {}

  listVehicles = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.resources.listVehicles(resourceListQueryDto.parse(request.query), request.auth!.userId) });
  } catch (error) { next(error); } };

  listDrivers = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.resources.listDrivers(resourceListQueryDto.parse(request.query), request.auth!.userId) });
  } catch (error) { next(error); } };

  check = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.resources.check(resourceCheckDto.parse(request.body), request.auth!.userId) });
  } catch (error) { next(error); } };

  tripState = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.resources.tripState(id, request.auth!.userId) });
  } catch (error) { next(error); } };

  assign = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.resources.assign(id, assignTripResourcesDto.parse(request.body), context(request)) });
  } catch (error) { next(error); } };

  /** Planned road route of a selection that is not saved yet (create form preview). */
  routePreview = async (request: Request, response: Response, next: NextFunction) => { try {
    const query = routePreviewQueryDto.parse(request.query);
    response.json({ data: await this.routes.preview(query, request.auth!.userId) });
  } catch (error) { next(error); } };
}
