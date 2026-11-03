import type { Prisma, PrismaClient } from '@prisma/client';
import type { AuditLogInput, AuditLogRecord } from '../audit.types.js';

const json = (value: Record<string, unknown> | null | undefined): Prisma.InputJsonValue | undefined =>
  value === null || value === undefined ? undefined : value as Prisma.InputJsonValue;

export class AuditRepository {
  constructor(private readonly prisma: Pick<PrismaClient, 'auditLog'>) {}

  async create(input: AuditLogInput): Promise<AuditLogRecord> {
    const record = await this.prisma.auditLog.create({
      data: {
        action: input.action,
        entityType: input.entityType,
        ...(input.actorId ? { actorId: input.actorId } : {}),
        ...(input.entityId ? { entityId: input.entityId } : {}),
        ...(input.ipAddress ? { ipAddress: input.ipAddress } : {}),
        ...(input.userAgent ? { userAgent: input.userAgent } : {}),
        ...(json(input.before) ? { before: json(input.before) } : {}),
        ...(json(input.after) ? { after: json(input.after) } : {}),
        ...(json(input.metadata) ? { metadata: json(input.metadata) } : {}),
      },
    });
    return { id: record.id, actorId: record.actorId, action: record.action, entityType: record.entityType, entityId: record.entityId, before: record.before as Record<string, unknown> | null, after: record.after as Record<string, unknown> | null, metadata: record.metadata as Record<string, unknown> | null, ipAddress: record.ipAddress, userAgent: record.userAgent, createdAt: record.createdAt };
  }

  async list(args: Prisma.AuditLogFindManyArgs = {}): Promise<AuditLogRecord[]> {
    const records = await this.prisma.auditLog.findMany(args);
    return records.map((record) => ({ id: record.id, actorId: record.actorId, action: record.action, entityType: record.entityType, entityId: record.entityId, before: record.before as Record<string, unknown> | null, after: record.after as Record<string, unknown> | null, metadata: record.metadata as Record<string, unknown> | null, ipAddress: record.ipAddress, userAgent: record.userAgent, createdAt: record.createdAt }));
  }
}
