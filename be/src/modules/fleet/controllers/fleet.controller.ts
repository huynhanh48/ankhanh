import type { NextFunction, Request, Response } from "express";
import { createDriverDto, createVehicleDto, idParamsDto, listDriversQueryDto, listLinkableUsersQueryDto, listVehiclesQueryDto, updateDriverDto, updateVehicleDto } from "../dtos/fleet.dto.js";
import { FleetService } from "../services/fleet.service.js";

const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });
export class FleetController {
  constructor(private readonly service: FleetService) {}
  createVehicle = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createVehicle(createVehicleDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  updateVehicle = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.updateVehicle(idParamsDto.parse(request.params).id, updateVehicleDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  getVehicle = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getVehicle(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  listVehicles = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listVehicles(listVehiclesQueryDto.parse(request.query)) }); } catch (error) { next(error); } };
  createDriver = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createDriver(createDriverDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  updateDriver = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.updateDriver(idParamsDto.parse(request.params).id, updateDriverDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  listLinkableUsers = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listLinkableUsers(listLinkableUsersQueryDto.parse(request.query)) }); } catch (error) { next(error); } };
  getDriver = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getDriver(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  listDrivers = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listDrivers(listDriversQueryDto.parse(request.query)) }); } catch (error) { next(error); } };
}
