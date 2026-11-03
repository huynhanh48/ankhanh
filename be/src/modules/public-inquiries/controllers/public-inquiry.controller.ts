import type { NextFunction, Request, Response } from "express";
import { createPublicInquiryDto, listPublicInquiriesQueryDto } from "../dtos/public-inquiry.dto.js";
import { PublicInquiryService } from "../services/public-inquiry.service.js";

export class PublicInquiryController {
  constructor(private readonly service: PublicInquiryService) {}

  create = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const input = createPublicInquiryDto.parse(request.body);
      response.status(201).json({ data: await this.service.create(input) });
    } catch (error) {
      next(error);
    }
  };

  list = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const query = listPublicInquiriesQueryDto.parse(request.query);
      response.status(200).json({ data: await this.service.list(query) });
    } catch (error) {
      next(error);
    }
  };
}
