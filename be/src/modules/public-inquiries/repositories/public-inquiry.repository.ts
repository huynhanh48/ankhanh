import { Prisma, type PrismaClient, type PublicInquiryType } from "@prisma/client";
import type { CreatePublicInquiryInput, ListPublicInquiriesQuery } from "../dtos/public-inquiry.dto.js";

import { AppError } from "../../../shared/errors/app-error.js";

export class PublicInquiryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(input: CreatePublicInquiryInput) {
    const { volumeCbm, packageCount, ...inquiry } = input;
    const notes = [volumeCbm ? `Số khối: ${volumeCbm} m³` : undefined, packageCount ? `Số kiện: ${packageCount}` : undefined, inquiry.notes].filter(Boolean).join("\n");
    return this.prisma.publicInquiry.create({
      data: {
        ...inquiry,
        notes: notes || undefined,
        weightKg: input.weightKg ? new Prisma.Decimal(input.weightKg) : null,
      },
      select: { id: true },
    });
  }

  async findById(id: string) {
    const item = await this.prisma.publicInquiry.findUnique({ where: { id } });
    if (!item) throw new AppError("Không tìm thấy yêu cầu", 404, "INQUIRY_NOT_FOUND");
    return { ...item, weightKg: item.weightKg?.toString() ?? null };
  }

  async replace(id: string, input: CreatePublicInquiryInput, actorId: string) {
    const { volumeCbm, packageCount, ...fields } = input;
    const notes = [volumeCbm ? `Số khối: ${volumeCbm} m³` : undefined, packageCount ? `Số kiện: ${packageCount}` : undefined, fields.notes].filter(Boolean).join("\n");
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.publicInquiry.findUnique({ where: { id } });
      if (!before) throw new AppError("Không tìm thấy yêu cầu", 404, "INQUIRY_NOT_FOUND");
      const after = await tx.publicInquiry.update({ where: { id }, data: {
        ...fields, email: fields.email ?? null, companyName: fields.companyName ?? null,
        serviceType: fields.serviceType ?? null, origin: fields.origin ?? null, destination: fields.destination ?? null,
        weightKg: fields.weightKg ? new Prisma.Decimal(fields.weightKg) : null, notes: notes || null,
      } });
      await tx.auditLog.create({ data: { actorId, action: "inquiry.update", entityType: "PublicInquiry", entityId: id,
        before: JSON.parse(JSON.stringify(before)), after: JSON.parse(JSON.stringify(after)) } });
      return { ...after, weightKg: after.weightKg?.toString() ?? null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async remove(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.publicInquiry.findUnique({ where: { id } });
      if (!before) throw new AppError("Không tìm thấy yêu cầu", 404, "INQUIRY_NOT_FOUND");
      await tx.auditLog.create({ data: { actorId, action: "inquiry.delete", entityType: "PublicInquiry", entityId: id,
        before: JSON.parse(JSON.stringify(before)) } });
      await tx.publicInquiry.delete({ where: { id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { id };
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
