import { Prisma, type PrismaClient, type PublicInquiryType } from "@prisma/client";
import type { CreatePublicInquiryInput, ListPublicInquiriesQuery } from "../dtos/public-inquiry.dto.js";

export class PublicInquiryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(input: CreatePublicInquiryInput) {
    return this.prisma.publicInquiry.create({
      data: {
        ...input,
        weightKg: input.weightKg ? new Prisma.Decimal(input.weightKg) : null,
      },
      select: { id: true },
    });
  }

  async findMany(query: ListPublicInquiriesQuery) {
    const { page, pageSize, type, search } = query;
    const where: Prisma.PublicInquiryWhereInput = {};

    if (type) {
      where.type = type as PublicInquiryType;
    }

    if (search) {
      where.OR = [
        { contactName: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { companyName: { contains: search, mode: "insensitive" } },
        { origin: { contains: search, mode: "insensitive" } },
        { destination: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.publicInquiry.count({ where }),
      this.prisma.publicInquiry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        weightKg: item.weightKg ? item.weightKg.toString() : null,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }
}
