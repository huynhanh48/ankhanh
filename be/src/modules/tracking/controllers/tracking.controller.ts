import type { NextFunction, Request, Response } from "express";
import { idParamsDto, trackingParamsDto } from "../dtos/tracking.dto.js";
import { TrackingQrService } from "../qr.service.js";
import { TrackingService } from "../services/tracking.service.js";

const sendQr = (response: Response, image: Buffer) => {
  response.status(200).type("png").set("Cache-Control", "public, max-age=3600").set("Content-Disposition", 'inline; filename="tracking-qr.png"').send(image);
};

export class TrackingController {
  constructor(private readonly service: TrackingService, private readonly qr: TrackingQrService) {}
  getStatus = async (request: Request, response: Response, next: NextFunction) => { try {
    response.json({ data: await this.service.getStatus(trackingParamsDto.parse(request.params).trackingNumber) });
  } catch (error) { next(error); } };
  getPublicQr = async (request: Request, response: Response, next: NextFunction) => { try {
    const { trackingNumber } = trackingParamsDto.parse(request.params);
    await this.service.ensureExists(trackingNumber);
    sendQr(response, await this.qr.render(trackingNumber));
  } catch (error) { next(error); } };
  getShipmentQr = async (request: Request, response: Response, next: NextFunction) => { try {
    const trackingNumber = await this.service.shipmentTrackingNumber(idParamsDto.parse(request.params).id);
    sendQr(response, await this.qr.render(trackingNumber));
  } catch (error) { next(error); } };
  getPackageQr = async (request: Request, response: Response, next: NextFunction) => { try {
    const trackingNumber = await this.service.packageTrackingNumber(idParamsDto.parse(request.params).id);
    sendQr(response, await this.qr.render(trackingNumber));
  } catch (error) { next(error); } };
}
