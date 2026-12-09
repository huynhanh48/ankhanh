import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { packageExportQueryDto } from "../dtos/reports.dto.js";
import type { ExportService } from "../services/export.service.js";

const send = (response: Response, file: { filename: string; buffer: Buffer }) => {
  response.set("Cache-Control", "private, no-store");
  response.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  response.attachment(file.filename);
  response.send(file.buffer);
};
export class ExportController {
  constructor(private readonly service: ExportService) {}
  packages = async (request: Request, response: Response, next: NextFunction) => {
    try { send(response, await this.service.packages(packageExportQueryDto.parse({ ...request.query, ...(request.method === "POST" ? request.body : {}) }), request.auth!.userId)); } catch (error) { next(error); }
  };
  trip = async (request: Request, response: Response, next: NextFunction) => {
    try { send(response, await this.service.trip(z.string().uuid().parse(request.params.id), request.auth!.userId, request.auth!.permissions.has("billing.charge.read"))); } catch (error) { next(error); }
  };
}
