import type { NextFunction, Request, Response } from "express";
import { createHubDto, createLocationDto, hubPackageParamsDto, hubParamsDto, listHubPackagesQueryDto, listHubsQueryDto, listReceivablePackagesQueryDto, paginationDto, receivePackagesDto, undoPackageReceiptDto, updateHubDto } from "../dtos/wms.dto.js";
import { WmsService } from "../services/wms.service.js";

const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });
export class WmsController {
  constructor(private readonly service: WmsService) {}
  createHub = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createHub(createHubDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  updateHub = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.updateHub(hubParamsDto.parse(request.params).id, updateHubDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  deactivateHub = async (request: Request, response: Response, next: NextFunction) => { try { await this.service.deactivateHub(hubParamsDto.parse(request.params).id, context(request)); response.status(204).end(); } catch (error) { next(error); } };
  getHub = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getHub(hubParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  listHubs = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listHubs(listHubsQueryDto.parse(request.query)) }); } catch (error) { next(error); } };
  createLocation = async (request: Request, response: Response, next: NextFunction) => { try { const hubId = hubParamsDto.parse(request.params).id; response.status(201).json({ data: await this.service.createLocation(hubId, createLocationDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  listLocations = async (request: Request, response: Response, next: NextFunction) => { try { const hubId = hubParamsDto.parse(request.params).id; response.json({ data: await this.service.listLocations(hubId, paginationDto.parse(request.query)) }); } catch (error) { next(error); } };
  listHubPackages = async (request: Request, response: Response, next: NextFunction) => { try {
    const hubId = hubParamsDto.parse(request.params).id;
    const query = listHubPackagesQueryDto.parse(request.query);
    response.json({ data: await this.service.listHubPackages(hubId, request.auth!.userId, query) });
  } catch (error) { next(error); } };
  listReceivablePackages = async (request: Request, response: Response, next: NextFunction) => { try {
    const hubId = hubParamsDto.parse(request.params).id;
    const query = listReceivablePackagesQueryDto.parse(request.query);
    response.json({ data: await this.service.listReceivablePackages(hubId, request.auth!.userId, query) });
  } catch (error) { next(error); } };
  receivePackages = async (request: Request, response: Response, next: NextFunction) => { try {
    const hubId = hubParamsDto.parse(request.params).id;
    const input = receivePackagesDto.parse(request.body);
    response.status(200).json({ data: await this.service.receivePackages(hubId, input, context(request)) });
  } catch (error) { next(error); } };
  undoPackageReceipt = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id: hubId, packageId } = hubPackageParamsDto.parse(request.params);
    const input = undoPackageReceiptDto.parse(request.body);
    response.json({ data: await this.service.undoPackageReceipt(hubId, packageId, input, context(request)) });
  } catch (error) { next(error); } };
}
