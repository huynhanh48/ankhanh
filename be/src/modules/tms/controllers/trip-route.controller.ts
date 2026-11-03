import type { NextFunction, Request, Response } from "express";
import { idParamsDto } from "../dtos/tms.dto.js";
import { tripPositionRouteQueryDto } from "../dtos/trip-route.dto.js";
import { TripRouteService } from "../services/trip-route.service.js";

/** Planned road route of one trip, drawn by the trip detail and the fleet monitoring screens. */
export class TripRouteController {
  constructor(private readonly service: TripRouteService) {}

  plan = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.getPlan(id, request.auth!.userId) });
  } catch (error) { next(error); } };

  positionRoute = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    const position = tripPositionRouteQueryDto.parse(request.query);
    response.json({ data: await this.service.getPositionRoute(id, position, request.auth!.userId) });
  } catch (error) { next(error); } };
}
