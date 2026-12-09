import type { CreatePublicInquiryInput, ListPublicInquiriesQuery } from "../dtos/public-inquiry.dto.js";
import { PublicInquiryRepository } from "../repositories/public-inquiry.repository.js";

export class PublicInquiryService {
  constructor(private readonly repository: PublicInquiryRepository) {}

  async create(input: CreatePublicInquiryInput) {
    const inquiry = await this.repository.create(input);
    return {
      requestId: inquiry.id,
      message: "Yêu cầu đã được ghi nhận. Chuyên viên sẽ liên hệ lại với bạn.",
    };
  }

  async detail(id: string) { return this.repository.findById(id); }
  async update(id: string, input: CreatePublicInquiryInput, actorId: string) { return this.repository.replace(id, input, actorId); }
  async remove(id: string, actorId: string) { return this.repository.remove(id, actorId); }

  async list(query: ListPublicInquiriesQuery) {
    return this.repository.findMany(query);
  }
}
