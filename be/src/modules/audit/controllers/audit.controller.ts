import type { Request, Response, NextFunction } from 'express';
import { AuditService } from '../services/audit.service.js';

/** Optional read controller; mount only behind an audit-read permission policy. */
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const take = Math.min(Math.max(Number(req.query.limit ?? 50), 1), 100);
      const logs = await this.auditService.list({ take, orderBy: { createdAt: 'desc' } });
      res.json({ data: logs });
    } catch (error) { next(error); }
  };
}
