import { createClient, type RedisClientType } from "redis";
import { logger } from "../logger/logger.js";

/**
 * Latest known position per trip and the driver's sharing session.
 *
 * Both are ephemeral: PostgreSQL keeps the selective history, this cache keeps the one row the
 * dispatcher map needs and the consent flag that gates writes. Redis is used when `REDIS_URL`
 * is configured; a single Backend instance is fully served by the in-process fallback, which is
 * also what happens when Redis is unreachable (the API must not depend on it to stay up).
 */

export type LatestTripPosition = {
  tripId: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  speedKph: number | null;
  headingDeg: number | null;
  /** Device time of the accepted fix (the last real movement). */
  recordedAt: string;
  /** Server time of the accepted fix. */
  receivedAt: string;
  /** Server time of the latest request from the still-active sharing session (accepted or not). */
  lastContactAt: string;
  sharedById: string | null;
  sessionId: string;
};

export type SharingSessionStatus = "ACTIVE" | "STOPPED";

export type SharingSession = {
  sessionId: string;
  tripId: string;
  actorId: string;
  startedAt: string;
  status: SharingSessionStatus;
};

export const LATEST_POSITION_TTL_SECONDS = 6 * 60 * 60;
/** A stopped session is remembered long enough that a stale tab cannot silently resume sharing. */
export const SHARING_SESSION_TTL_SECONDS = 12 * 60 * 60;

export interface TripPositionCache {
  getLatest(tripId: string): Promise<LatestTripPosition | null>;
  /** Writes only when the incoming sample is newer, so a late request cannot move the truck back. */
  putLatest(position: LatestTripPosition): Promise<void>;
  /** Refreshes liveness only: a heartbeat keeps a parked truck "Đang dừng" instead of "Mất tín hiệu". */
  touchLatest(tripId: string, lastContactAt: string): Promise<void>;
  getSession(tripId: string): Promise<SharingSession | null>;
  putSession(session: SharingSession): Promise<void>;
  close(): Promise<void>;
}

const isNewer = (incoming: LatestTripPosition, current: LatestTripPosition | null): boolean =>
  !current || new Date(incoming.recordedAt).getTime() > new Date(current.recordedAt).getTime();

type Entry = { value: string; expiresAt: number };

class MemoryTripPositionCache implements TripPositionCache {
  private readonly entries = new Map<string, Entry>();

  private read<T>(key: string): T | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  private write(key: string, value: unknown, ttlSeconds: number): void {
    this.entries.set(key, { value: JSON.stringify(value), expiresAt: Date.now() + ttlSeconds * 1_000 });
  }

  async getLatest(tripId: string): Promise<LatestTripPosition | null> {
    return this.read<LatestTripPosition>(`latest:${tripId}`);
  }

  async putLatest(position: LatestTripPosition): Promise<void> {
    if (!isNewer(position, await this.getLatest(position.tripId))) return;
    this.write(`latest:${position.tripId}`, position, LATEST_POSITION_TTL_SECONDS);
  }

  async touchLatest(tripId: string, lastContactAt: string): Promise<void> {
    const current = await this.getLatest(tripId);
    if (!current) return;
    this.write(`latest:${tripId}`, { ...current, lastContactAt }, LATEST_POSITION_TTL_SECONDS);
  }

  async getSession(tripId: string): Promise<SharingSession | null> {
    return this.read<SharingSession>(`session:${tripId}`);
  }

  async putSession(session: SharingSession): Promise<void> {
    this.write(`session:${session.tripId}`, session, SHARING_SESSION_TTL_SECONDS);
  }

  async close(): Promise<void> {
    this.entries.clear();
  }
}

class RedisTripPositionCache implements TripPositionCache {
  constructor(private readonly client: RedisClientType) {}

  async getLatest(tripId: string): Promise<LatestTripPosition | null> {
    const raw = await this.client.get(`trip:position:latest:${tripId}`);
    return raw ? (JSON.parse(raw) as LatestTripPosition) : null;
  }

  async putLatest(position: LatestTripPosition): Promise<void> {
    // The service serializes writes per trip, so read-then-write cannot interleave here.
    if (!isNewer(position, await this.getLatest(position.tripId))) return;
    await this.client.set(`trip:position:latest:${position.tripId}`, JSON.stringify(position), { EX: LATEST_POSITION_TTL_SECONDS });
  }

  async touchLatest(tripId: string, lastContactAt: string): Promise<void> {
    const current = await this.getLatest(tripId);
    if (!current) return;
    await this.client.set(`trip:position:latest:${tripId}`, JSON.stringify({ ...current, lastContactAt }), { EX: LATEST_POSITION_TTL_SECONDS });
  }

  async getSession(tripId: string): Promise<SharingSession | null> {
    const raw = await this.client.get(`trip:position:session:${tripId}`);
    return raw ? (JSON.parse(raw) as SharingSession) : null;
  }

  async putSession(session: SharingSession): Promise<void> {
    await this.client.set(`trip:position:session:${session.tripId}`, JSON.stringify(session), { EX: SHARING_SESSION_TTL_SECONDS });
  }

  async close(): Promise<void> {
    await this.client.quit();
  }
}

/**
 * Same cache, created without awaiting: the Redis connection is opened on the first call, so
 * application startup never waits for (or depends on) Redis.
 */
export const createLazyTripPositionCache = (redisUrl?: string): TripPositionCache => {
  let pending: Promise<TripPositionCache> | undefined;
  const resolve = (): Promise<TripPositionCache> => (pending ??= createTripPositionCache(redisUrl));
  return {
    getLatest: async (tripId) => (await resolve()).getLatest(tripId),
    putLatest: async (position) => (await resolve()).putLatest(position),
    touchLatest: async (tripId, lastContactAt) => (await resolve()).touchLatest(tripId, lastContactAt),
    getSession: async (tripId) => (await resolve()).getSession(tripId),
    putSession: async (session) => (await resolve()).putSession(session),
    close: async () => {
      if (pending) await (await pending).close();
    },
  };
};

/**
 * Redis when `REDIS_URL` is set and reachable, in-process memory otherwise.
 * No Redis adapter is registered anywhere: one Backend instance is the supported deployment.
 */
export const createTripPositionCache = async (redisUrl?: string): Promise<TripPositionCache> => {
  if (!redisUrl) return new MemoryTripPositionCache();
  const client = createClient({ url: redisUrl });
  client.on("error", (error: unknown) => logger.warn({ err: error }, "Redis position cache error"));
  try {
    await client.connect();
    logger.info("Trip position cache backed by Redis");
    return new RedisTripPositionCache(client as RedisClientType);
  } catch (error) {
    logger.warn({ err: error }, "Redis position cache unavailable; falling back to in-process memory");
    await client.disconnect().catch(() => undefined);
    return new MemoryTripPositionCache();
  }
};
