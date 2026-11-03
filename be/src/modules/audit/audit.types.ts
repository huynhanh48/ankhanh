export interface AuditActor {
  actorId?: string | null;
  organizationId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuditLogInput extends AuditActor {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditLogRecord extends AuditLogInput {
  id: string;
  createdAt: Date;
}
