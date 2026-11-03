import type { NextFunction, Request, Response } from "express";
import { bulkIdsDto, createPackageDto, createShipmentDto, createShipmentStatusUpdateDto, deliveryIdempotencyKeyDto, idParamsDto, listPackagesQueryDto, listShipmentsQueryDto, packageDeliveryConfirmationDto, packageLabelQueryDto, packageLabelsDto, shipmentStatusUpdateParamsDto, updateMeasurementsDto, updateShipmentDto, updateShipmentStatusDto, updateShipmentStatusUpdateDto } from "../dtos/oms.dto.js";
import { OmsService } from "../services/oms.service.js";

const context = (request: Request) => ({ actorId: request.auth!.userId, ipAddress: request.ip, userAgent: request.get("user-agent") });
const sendPdf = (response: Response, buffer: Buffer, filename: string) => {
  response.status(200)
    .type("application/pdf")
    .set("Content-Disposition", `inline; filename="${filename}"`)
    .set("Content-Length", String(buffer.length))
    // Documents carry customer data; keep them out of shared caches.
    .set("Cache-Control", "private, no-store")
    .send(buffer);
};
export class OmsController {
  constructor(private readonly service: OmsService) {}
  createShipment = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createShipment(createShipmentDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  listShipments = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listShipments(listShipmentsQueryDto.parse(request.query)) }); } catch (error) { next(error); } };
  updateShipment = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.updateShipment(id, updateShipmentDto.parse(request.body), context(request)) });
  } catch (error) { next(error); } };
  archiveShipments = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.archiveShipments(bulkIdsDto.parse(request.body).ids, context(request)) });
  } catch (error) { next(error); } };
  restoreShipments = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.restoreShipments(bulkIdsDto.parse(request.body).ids, context(request)) });
  } catch (error) { next(error); } };
  updateShipmentStatus = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.updateShipmentStatus(id, updateShipmentStatusDto.parse(request.body), context(request)) });
  } catch (error) { next(error); } };

  listShipmentStatusUpdates = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.json({ data: await this.service.listShipmentStatusUpdates(id) });
  } catch (error) { next(error); } };
  createShipmentStatusUpdate = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id } = idParamsDto.parse(request.params);
    response.status(201).json({ data: await this.service.createShipmentStatusUpdate(id, createShipmentStatusUpdateDto.parse(request.body), context(request)) });
  } catch (error) { next(error); } };
  updateShipmentStatusUpdate = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id, updateId } = shipmentStatusUpdateParamsDto.parse(request.params);
    response.json({ data: await this.service.updateShipmentStatusUpdate(id, updateId, updateShipmentStatusUpdateDto.parse(request.body), context(request)) });
  } catch (error) { next(error); } };
  deleteShipmentStatusUpdate = async (request: Request, response: Response, next: NextFunction) => { try {
    const { id, updateId } = shipmentStatusUpdateParamsDto.parse(request.params);
    await this.service.deleteShipmentStatusUpdate(id, updateId, context(request));
    response.status(204).end();
  } catch (error) { next(error); } };

  getShipment = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getShipment(idParamsDto.parse(request.params).id) }); } catch (error) { next(error); } };
  createPackage = async (request: Request, response: Response, next: NextFunction) => { try { response.status(201).json({ data: await this.service.createPackage(idParamsDto.parse(request.params).id, createPackageDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  getPackage = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getPackage(idParamsDto.parse(request.params).id, request.auth!.userId) }); } catch (error) { next(error); } };
  listPackages = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.listPackages(listPackagesQueryDto.parse(request.query), request.auth!.userId) }); } catch (error) { next(error); } };
  archivePackages = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.archivePackages(bulkIdsDto.parse(request.body).ids, context(request)) });
  } catch (error) { next(error); } };
  restorePackages = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.restorePackages(bulkIdsDto.parse(request.body).ids, context(request)) });
  } catch (error) { next(error); } };
  getPackageEvents = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.getPackageEvents(idParamsDto.parse(request.params).id, request.auth!.userId) }); } catch (error) { next(error); } };
  updateMeasurements = async (request: Request, response: Response, next: NextFunction) => { try { response.json({ data: await this.service.updateMeasurements(idParamsDto.parse(request.params).id, updateMeasurementsDto.parse(request.body), context(request)) }); } catch (error) { next(error); } };
  confirmPackageDelivery = async (request: Request, response: Response, next: NextFunction) => { try {
    const id = idParamsDto.parse(request.params).id;
    const idempotencyKey = deliveryIdempotencyKeyDto.parse(request.header("idempotency-key"));
    response.json({
      data: await this.service.confirmPackageDelivery(
        id,
        packageDeliveryConfirmationDto.parse(request.body),
        idempotencyKey,
        context(request),
      ),
    });
  } catch (error) { next(error); } };
  packageLabel = async (request: Request, response: Response, next: NextFunction) => { try {
    const size = packageLabelQueryDto.parse(request.query);
    const { buffer, filename } = await this.service.packageLabel(idParamsDto.parse(request.params).id, size, request.auth!.userId);
    sendPdf(response, buffer, filename);
  } catch (error) { next(error); } };
  packageLabels = async (request: Request, response: Response, next: NextFunction) => { try {
    const input = packageLabelsDto.parse(request.body);
    const { buffer, filename } = await this.service.packageLabels(input, input, request.auth!.userId);
    sendPdf(response, buffer, filename);
  } catch (error) { next(error); } };
  shipmentDocument = async (request: Request, response: Response, next: NextFunction) => { try {
    const includeFreight = request.auth!.permissions.has("billing.charge.read");
    const { buffer, filename } = await this.service.shipmentDocument(idParamsDto.parse(request.params).id, includeFreight, request.auth!.userId);
    sendPdf(response, buffer, filename);
  } catch (error) { next(error); } };
}
