import type { NextFunction, Request, Response } from "express";
import { reportQueryDto } from "../dtos/reports.dto.js";
import { ReportService } from "../services/report.service.js";
export class ReportController {
  constructor(private readonly service: ReportService) {}
  summary = async (request: Request, response: Response, next: NextFunction) => { try { const query = reportQueryDto.parse(request.query); response.json({ data: await this.service.summary(query.from, query.to) }); } catch (error) { next(error); } };
}
