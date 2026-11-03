import { AuditRepository } from '../repositories/audit.repository.js';
import type { Prisma } from '@prisma/client';
import type { AuditLogInput, AuditLogRecord } from '../audit.types.js';

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  /** Persist an append-only, structured security/business event. */
  record(input: AuditLogInput): Promise<AuditLogRecord> {
    if (!input.action || !input.entityType) throw new Error('Audit action and entity type are required');
    return this.repository.create({ ...input, metadata: input.metadata ?? null });
  }

  list(args: Prisma.AuditLogFindManyArgs = {}): Promise<AuditLogRecord[]> {
    return this.repository.list(args);
  }
}
