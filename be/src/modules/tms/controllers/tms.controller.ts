import type { NextFunction, Request, Response } from "express";
import { addTripPackagesDto, archiveTripsDto, cancelTripDto, createRouteDto, createTripDto, idParamsDto, idempotencyKeyDto, listEligiblePackagesQueryDto, listPlanningCandidatesQueryDto, listTripsQueryDto, paginationDto, scanLoadDto, scanUnloadDto, transferOptionsQueryDto, tripPackageParamsDto, updateRouteDto, updateTripDto } from "../dtos/tms.dto.js";
import { TmsService } from "../services/tms.service.js";

const context = (request: Request) => ({ actorId: request.auth!.userId, permissions: request.auth!.permissions, ipAddress: request.ip, userAgent: request.get("user-agent") });
export class TmsController {
  constructor(private readonly service: TmsService) {}
  createRoute = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createRoute(createRouteDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  getRoute = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getRoute(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  listRoutes = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listRoutes(paginationDto.parse(request.query)) }); } catch (error) { next(error); } };
  updateRoute = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.updateRoute(idParamsDto.parse(request.params).id, updateRouteDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };

  createTrip = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createTrip(createTripDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  updateTrip = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.updateTrip(idParamsDto.parse(request.params).id, updateTripDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  listTrips = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listTrips(listTripsQueryDto.parse(request.query)) }); } catch (error) { next(error); } };
  listTransferOptions = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listTransferOptions(transferOptionsQueryDto.parse(request.query), request.auth!.userId) }); } catch (error) { next(error); } };
  listPlanningCandidates = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listPlanningCandidatesForRoute(listPlanningCandidatesQueryDto.parse(request.query), request.auth!.userId) }); } catch (error) { next(error); } };
  getTrip = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getTrip(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  listEligiblePackages = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listEligiblePackages(idParamsDto.parse(request.params).id, listEligiblePackagesQueryDto.parse(request.query), request.auth!.userId) }); } catch (error) { next(error); } };
  getLoadingSession = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getLoadingSession(idParamsDto.parse(request.params).id, request.auth!.userId) }); } catch (error) { next(error); } };
  getUnloadingSession = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getUnloadingSession(idParamsDto.parse(request.params).id, request.auth!.userId) }); } catch (error) { next(error); } };
  addPackages = async (request: Request, response: Response, next: NextFunction) => { try { const { id } = idParamsDto.parse(request.params); const { packageIds, reason } = addTripPackagesDto.parse(request.body); response.json({ data: await this.service.addPackages(id, packageIds, reason, context(request)) }); } catch (error) { next(error); } };
  removePackage = async (request: Request, response: Response, next: NextFunction) => { try { const { id, packageId } = tripPackageParamsDto.parse(request.params); response.json({ data: await this.service.removePackage(id, packageId, context(request)) }); } catch (error) { next(error); } };
  archiveTrips = async (request: Request, response: Response, next: NextFunction) => { try {
    const { tripIds } = archiveTripsDto.parse(request.body);
    response.json({ data: await this.service.archiveTrips(tripIds, true, context(request)) });
  } catch (error) { next(error); } };

  restoreTrips = async (request: Request, response: Response, next: NextFunction) => { try {
    const { tripIds } = archiveTripsDto.parse(request.body);
    response.json({ data: await this.service.archiveTrips(tripIds, false, context(request)) });
  } catch (error) { next(error); } };

  purgeTrips = async (request: Request, response: Response, next: NextFunction) => { try {
    const { tripIds } = archiveTripsDto.parse(request.body);
    response.json({ data: await this.service.purgeTrips(tripIds, context(request)) });
  } catch (error) { next(error); } };

  cancelTrip = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.cancelTrip(id, cancelTripDto.parse(request.body).reason, context(request)) });
  } catch (error) { next(error); } };
  startLoading = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.startLoading(idParamsDto.parse(request.params).id, request.auth!.userId, context(request)) }); } catch (error) { next(error); } };
  scanLoad = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    const { trackingNumber } = scanLoadDto.parse(request.body);
    const idempotencyKey = idempotencyKeyDto.parse(request.header("idempotency-key"));
    response.json({ data: await this.service.scanLoad(id, trackingNumber, idempotencyKey, context(request)) });
  } catch (error) { next(error); } };
  arrive = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.arrive(idParamsDto.parse(request.params).id, context(request)) }); } catch (error) { next(error); } };
  startUnloading = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.startUnloading(idParamsDto.parse(request.params).id, context(request)) }); } catch (error) { next(error); } };
  scanUnload = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    const input = scanUnloadDto.parse(request.body);
    const idempotencyKey = idempotencyKeyDto.parse(request.header("idempotency-key"));
    response.json({ data: await this.service.scanUnload(id, input, idempotencyKey, context(request)) });
  } catch (error) { next(error); } };
  loadSummary = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.loadSummary(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
}
