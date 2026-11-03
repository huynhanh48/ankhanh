import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../errors/app-error.js";

interface IdempotencyRecord {
  requestHash: string;
  statusCode: number | null;
  responseBody: Prisma.JsonValue | null;
  expiresAt: Date;
}

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

export interface IdempotentResult<T> { result: T; replayed: boolean }

/**
 * Reserves a key before work starts, caches the successful JSON response, and removes
 * the reservation on business failure so the caller can retry safely.
 */
export class IdempotencyService {
  constructor(private readonly prisma: PrismaClient, private readonly ttlMs = 24 * 60 * 60 * 1000) {}

  async execute<T>(scope: string, key: string, requestHash: string, work: () => Promise<T>): Promise<IdempotentResult<T>> {
    const storageKey = `${scope}:${key}`;
    const existing = await this.find(storageKey);
    if (existing) return this.fromExisting(storageKey, requestHash, existing);
    const expiresAt = new Date(Date.now() + this.ttlMs);
    try {
      await this.prisma.idempotencyKey.create({ data: { key: storageKey, requestHash, expiresAt, statusCode: null, responseBody: Prisma.JsonNull } });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const raced = await this.find(storageKey);
      if (!raced) throw error;
      return this.fromExisting(storageKey, requestHash, raced);
    }
    try {
      const result = await work();
      const responseBody = JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue;
      await this.prisma.idempotencyKey.update({ where: { key: storageKey }, data: { statusCode: 200, responseBody, expiresAt: new Date(Date.now() + this.ttlMs) } });
      return { result, replayed: false };
    } catch (error) {
      await this.prisma.idempotencyKey.deleteMany({ where: { key: storageKey, statusCode: null } });
      throw error;
    }
  }

  private find(storageKey: string): Promise<IdempotencyRecord | null> {
    return this.prisma.idempotencyKey.findUnique({
      where: { key: storageKey },
      select: { requestHash: true, statusCode: true, responseBody: true, expiresAt: true },
    });
  }

  private async fromExisting<T>(storageKey: string, requestHash: string, record: IdempotencyRecord): Promise<IdempotentResult<T>> {
    if (record.expiresAt <= new Date()) {
      await this.prisma.idempotencyKey.deleteMany({ where: { key: storageKey } });
      throw new AppError("Idempotency key has expired; retry with a new key", 409, "IDEMPOTENCY_KEY_EXPIRED");
    }
    if (record.requestHash !== requestHash) throw new AppError("Idempotency key was used for a different request", 409, "IDEMPOTENCY_KEY_REUSED");
    if (record.statusCode === null) throw new AppError("A request with this idempotency key is still in progress", 409, "IDEMPOTENCY_IN_PROGRESS");
    return { result: record.responseBody as T, replayed: true };
  }
}
