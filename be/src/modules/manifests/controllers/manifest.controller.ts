import type { NextFunction, Request, Response } from "express";
import { createManifestDto, idParamsDto } from "../dtos/manifests.dto.js";
import { ManifestService } from "../services/manifest.service.js";
const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });
export class ManifestController {
  constructor(private readonly service: ManifestService) {}
  create = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.create(createManifestDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  get = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.get(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  confirm = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.confirm(idParamsDto.parse(request.params).id, context(request)) }); } catch (error) { next(error); } };
}
