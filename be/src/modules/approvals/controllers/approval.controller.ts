import type { NextFunction, Request, Response } from "express";
import { decisionDto, idParamsDto, requestApprovalDto, tripIdParamsDto } from "../dtos/approvals.dto.js";
import { paginationDto } from "../../tms/dtos/tms.dto.js";
import { z } from "zod";
import { ApprovalService } from "../services/approval.service.js";
import { DepartureService } from "../services/departure.service.js";
const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });
export class ApprovalController {
  constructor(private readonly approvals: ApprovalService, private readonly departures: DepartureService) {}
  list = async (request: Request, response: Response, next: NextFunction) => { try {
    const pagination = paginationDto.parse(request.query);
    const filters = z.object({ status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional() }).parse(request.query);
    response.json({ data: await this.approvals.list({ ...pagination, ...filters }) });
  } catch (error) { next(error); } };
  request = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.approvals.request(tripIdParamsDto.parse(request.params).id, requestApprovalDto.parse(request.body).reason, context(request)) }); } catch (error) { next(error); } };
  approve = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.approvals.approve(idParamsDto.parse(request.params).id, decisionDto.parse(request.body).comment, context(request)) }); } catch (error) { next(error); } };
  reject = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.approvals.reject(idParamsDto.parse(request.params).id, decisionDto.parse(request.body).comment, context(request)) }); } catch (error) { next(error); } };
  departureReadiness = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.departures.readiness(tripIdParamsDto.parse(request.params).id, request.auth!.userId) }); } catch (error) { next(error); } };
  depart = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.departures.depart(tripIdParamsDto.parse(request.params).id, context(request)) }); } catch (error) { next(error); } };
}
