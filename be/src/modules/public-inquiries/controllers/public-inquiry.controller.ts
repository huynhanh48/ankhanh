import { z } from "zod";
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

  detail = async (request: Request, response: Response, next: NextFunction) => {
    try { response.json({ data: await this.service.detail(z.uuid().parse(request.params.id)) }); }
    catch (error) { next(error); }
  };
  update = async (request: Request, response: Response, next: NextFunction) => {
    try {
      const id = z.uuid().parse(request.params.id);
      const input = createPublicInquiryDto.parse(request.body);
      response.json({ data: await this.service.update(id, input, request.auth!.userId) });
    } catch (error) { next(error); }
  };
  remove = async (request: Request, response: Response, next: NextFunction) => {
    try { response.json({ data: await this.service.remove(z.uuid().parse(request.params.id), request.auth!.userId) }); }
    catch (error) { next(error); }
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
