import { createClient, type RedisClientType } from "redis";
import { logger } from "../logger/logger.js";

/**
 * Planned road geometry per trip leg.
 *
 * The routing provider is a shared external service, so an answered route is kept for a day and
 * keyed by the route, its ordered stops and the plan version: a GPS fix never triggers a routing
 * call, and a re-planned trip cannot reuse the geometry of the previous plan. Redis is used when
 * `REDIS_URL` is configured; otherwise the cache is in-process, exactly like the position cache.
 */
export type CachedRoutePlan = {
  coordinates: [number, number][];
  distanceM: number;
  durationS: number;
  provider: string;
};

export const ROUTE_PLAN_TTL_SECONDS = 24 * 60 * 60;

export interface RoutePlanCache {
  get(key: string): Promise<CachedRoutePlan | null>;
  put(key: string, plan: CachedRoutePlan): Promise<void>;
  close(): Promise<void>;
}

type Entry = { value: string; expiresAt: number };

class MemoryRoutePlanCache implements RoutePlanCache {
  private readonly entries = new Map<string, Entry>();

  async get(key: string): Promise<CachedRoutePlan | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as CachedRoutePlan;
  }

  async put(key: string, plan: CachedRoutePlan): Promise<void> {
    this.entries.set(key, { value: JSON.stringify(plan), expiresAt: Date.now() + ROUTE_PLAN_TTL_SECONDS * 1_000 });
  }

  async close(): Promise<void> {
    this.entries.clear();
  }
}

class RedisRoutePlanCache implements RoutePlanCache {
  constructor(private readonly client: RedisClientType) {}

  async get(key: string): Promise<CachedRoutePlan | null> {
    const raw = await this.client.get(`trip:route:plan:${key}`);
    return raw ? (JSON.parse(raw) as CachedRoutePlan) : null;
  }

  async put(key: string, plan: CachedRoutePlan): Promise<void> {
    await this.client.set(`trip:route:plan:${key}`, JSON.stringify(plan), { EX: ROUTE_PLAN_TTL_SECONDS });
  }

  async close(): Promise<void> {
    await this.client.quit();
  }
}

/**
 * Redis when `REDIS_URL` is set and reachable, in-process memory otherwise. The connection is
 * opened on first use and shared by every request, so the map never waits for Redis at startup.
 */
export const createLazyRoutePlanCache = (redisUrl?: string): RoutePlanCache => {
  let pending: Promise<RoutePlanCache> | undefined;
  const resolve = (): Promise<RoutePlanCache> => (pending ??= createRoutePlanCache(redisUrl));
  return {
    get: async (key) => (await resolve()).get(key),
    put: async (key, plan) => (await resolve()).put(key, plan),
    close: async () => {
      if (pending) await (await pending).close();
    },
  };
};

export const createRoutePlanCache = async (redisUrl?: string): Promise<RoutePlanCache> => {
  if (!redisUrl) return new MemoryRoutePlanCache();
  const client = createClient({ url: redisUrl });
  client.on("error", (error: unknown) => logger.warn({ err: error }, "Redis route plan cache error"));
  try {
    await client.connect();
    logger.info("Trip route plan cache backed by Redis");
    return new RedisRoutePlanCache(client as RedisClientType);
  } catch (error) {
    logger.warn({ err: error }, "Redis route plan cache unavailable; falling back to in-process memory");
    await client.disconnect().catch(() => undefined);
    return new MemoryRoutePlanCache();
  }
};
