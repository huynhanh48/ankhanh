import { isValidCoordinate, type Coordinates } from "../../../shared/utils/geo.js";

/** One road answer: the geometry the map draws plus its distance and duration. */
export type RoutingResult = {
  coordinates: [number, number][];
  distanceM: number;
  durationS: number;
};

/** Port for the external road routing service, so the trip route can be tested without network. */
export interface RoutingProvider {
  readonly name: string;
  /** Road route through the points in order, or null when the provider cannot answer. */
  route(points: Coordinates[]): Promise<RoutingResult | null>;
}

export type OsrmRoutingProviderOptions = {
  baseUrl: string;
  timeoutMs: number;
  profile?: string;
};

const isRoadLine = (value: unknown): value is [number, number][] =>
  Array.isArray(value) &&
  value.length >= 2 &&
  value.every(
    (point) =>
      Array.isArray(point) &&
      point.length >= 2 &&
      typeof point[0] === "number" &&
      typeof point[1] === "number" &&
      isValidCoordinate(point[1], "latitude") &&
      isValidCoordinate(point[0], "longitude"),
  );

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

/**
 * One retry for a shared public provider: measured on the OSRM demo server, a first request can be
 * dropped and the very next identical one answered, and a map that says "no route" for that hiccup
 * would be wrong. Each attempt keeps its own timeout, so the worst case stays bounded.
 */
const ATTEMPTS = 2;
const RETRY_DELAY_MS = 250;
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * OSRM-compatible routing over HTTP.
 *
 * A provider failure (timeout, non-2xx, unusable body) returns null instead of throwing: the
 * service turns that into a clear "route unavailable" answer and never into a straight line,
 * because a made-up route would be worse than no route.
 */
export const createOsrmRoutingProvider = ({
  baseUrl,
  timeoutMs,
  profile = "driving",
}: OsrmRoutingProviderOptions): RoutingProvider => {
  const base = baseUrl.replace(/\/+$/, "");
  const requestOnce = async (url: string): Promise<RoutingResult | null> => {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { accept: "application/json" },
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { routes?: unknown } | null;
      const first = Array.isArray(body?.routes) ? (body.routes[0] as Record<string, unknown> | undefined) : undefined;
      if (!first) return null;
      const geometry = first.geometry as { coordinates?: unknown } | undefined;
      if (!isRoadLine(geometry?.coordinates)) return null;
      return {
        coordinates: geometry.coordinates,
        distanceM: finiteOrNull(first.distance) ?? 0,
        durationS: finiteOrNull(first.duration) ?? 0,
      };
    } catch {
      return null;
    }
  };
  return {
    name: `osrm:${profile}`,
    async route(points) {
      if (points.length < 2) return null;
      const path = points.map((point) => `${point.longitude},${point.latitude}`).join(";");
      const url = `${base}/route/v1/${profile}/${path}?overview=full&geometries=geojson&steps=false`;
      for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
        const answer = await requestOnce(url);
        if (answer) return answer;
        if (attempt < ATTEMPTS) await delay(RETRY_DELAY_MS);
      }
      return null;
    },
  };
};
