import type { NextFunction, Request, Response } from "express";
import { idParamsDto } from "../dtos/tms.dto.js";
import { fleetPositionQueryDto, tripPositionDto, tripPositionHistoryQueryDto } from "../dtos/trip-position.dto.js";
import { TripPositionService } from "../services/trip-position.service.js";

const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });

export class TripPositionController {
  constructor(private readonly service: TripPositionService) {}

  startSharing = async (request: Request, response: Response, next: NextFunction) => { try {
    response.status(201).json({ data: await this.service.startSharing(idParamsDto.parse(request.params).id, context(request)) });
  } catch (error) { next(error); } };

  stopSharing = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.stopSharing(idParamsDto.parse(request.params).id, context(request)) });
  } catch (error) { next(error); } };

  record = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.recordPosition(id, tripPositionDto.parse(request.body), context(request)) });
  } catch (error) { next(error); } };

  latest = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.getLatest(id, request.auth!.userId) });
  } catch (error) { next(error); } };

  history = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.listHistory(id, tripPositionHistoryQueryDto.parse(request.query), request.auth!.userId) });
  } catch (error) { next(error); } };

  /** Fleet monitoring screen: every active trip the operator can reach, with its newest position. */
  fleet = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.listFleet(fleetPositionQueryDto.parse(request.query), request.auth!.userId) });
  } catch (error) { next(error); } };

  /** Mobile "Chuyến xe của tôi": trips assigned to the signed-in driver profile. */
  myTrips = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.listMyTrips(request.auth!.userId) });
  } catch (error) { next(error); } };
}
