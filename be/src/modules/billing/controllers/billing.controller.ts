import type { NextFunction, Request, Response } from "express";
import { createFreightChargeDto, idParamsDto, recordPaymentDto, shipmentIdParamsDto } from "../dtos/billing.dto.js";
import { BillingService } from "../services/billing.service.js";
const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });
export class BillingController {
  constructor(private readonly service: BillingService) {}
  createCharge = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createCharge(shipmentIdParamsDto.parse(request.params).id, createFreightChargeDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  getCharge = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getCharge(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  listCharges = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listByShipment(shipmentIdParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  recordPayment = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.recordPayment(idParamsDto.parse(request.params).id, recordPaymentDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
}
