import { createHash } from "node:crypto";
import type { RoutePlanCache } from "../../../shared/cache/route-plan.cache.js";
import { isValidCoordinate, type Coordinates } from "../../../shared/utils/geo.js";
import type { TmsRepository } from "../repositories/tms.repository.js";
import type { TripRouteContext, TripRouteRepository } from "../repositories/trip-route.repository.js";
import { tmsError } from "../tms.errors.js";
import type { RoutingProvider } from "./routing-provider.js";

export type TripPositionRoute = {
  provider: string;
  distanceM: number | null;
  durationS: number | null;
  geometry: { type: "LineString"; coordinates: [number, number][] } | null;
  unavailableReason?: string;
};

/** One stop of the trip leg, with the coordinates the road route is computed from. */
export type RoutePlanStop = {
  hubId: string;
  code: string;
  name: string;
  sequence: number;
  latitude: number;
  longitude: number;
};

export type TripRoutePlan = {
  /** Null for the create-form preview, which is not a stored trip. */
  tripId: string | null;
  /** Null for the preview; a trip answers with its own plan version. */
  status: string;
  planVersion: number | null;
  provider: string;
  cached: boolean;
  distanceM: number | null;
  durationS: number | null;
  origin: RoutePlanStop | null;
  destination: RoutePlanStop | null;
  stops: RoutePlanStop[];
  /** GeoJSON LineString in [longitude, latitude] order, or null when no road route is available. */
  geometry: { type: "LineString"; coordinates: [number, number][] } | null;
  /** Why the planned route is missing; the screen shows this instead of drawing a straight line. */
  unavailableReason?: string;
};

type HubWithCoordinates = {
  id: string;
  code: string;
  name: string;
  latitude: unknown;
  longitude: unknown;
};

/**
 * Everything the plan builder needs, from a stored trip or from the create-form selection.
 * The preview passes `id`/`planVersion` as null because the trip does not exist yet.
 */
type PlanSource = {
  id: string | null;
  status: string;
  planVersion: number | null;
  originHubId: string;
  destinationHubId: string;
  route: {
    id: string;
    stops: { hubId: string; sequence: number; hub: HubWithCoordinates }[];
  };
  originHub: HubWithCoordinates;
  destinationHub: HubWithCoordinates;
  /**
   * Hubs where this trip really loads or unloads (its manifests and its LOADED/UNLOADED scans).
   * Only these count as intermediate stops of the trip: the rest of the route is not visited.
   */
  activityHubIds?: string[];
  manifests?: { hubId: string }[];
  packageEvents?: { hubId: string | null; eventType: string }[];
};

/** Hubs the trip actually touches, deduplicated and without a null hub (events may have none). */
const activityHubIdsOf = (context: {
  manifests?: { hubId: string }[];
  packageEvents?: { hubId: string | null; eventType: string }[];
}): string[] => {
  const ids = new Set<string>();
  for (const manifest of context.manifests ?? []) ids.add(manifest.hubId);
  for (const event of context.packageEvents ?? []) {
    if (!event.hubId) continue;
    if (event.eventType !== "LOADED" && event.eventType !== "UNLOADED") continue;
    ids.add(event.hubId);
  }
  return [...ids];
};

const toCoordinates = (hub: HubWithCoordinates): Coordinates | null => {
  const latitude = hub.latitude === null || hub.latitude === undefined ? Number.NaN : Number(hub.latitude);
  const longitude = hub.longitude === null || hub.longitude === undefined ? Number.NaN : Number(hub.longitude);
  if (!isValidCoordinate(latitude, "latitude") || !isValidCoordinate(longitude, "longitude")) return null;
  return { latitude, longitude };
};

/**
 * Road route the trip is planned to drive: origin hub → intermediate stops of its own leg →
 * destination hub.
 *
 * The leg is the slice of the route between the trip's origin and destination, so a trip that only
 * covers part of a long route never gets hubs it does not visit. Geometry comes from the routing
 * provider and is cached per route, stop set and plan version — a GPS fix never calls the provider.
 */
export class TripRouteService {
  constructor(
    private readonly routes: TripRouteRepository,
    private readonly trips: TmsRepository,
    private readonly cache: RoutePlanCache,
    private readonly routing: RoutingProvider,
  ) {}

  async getPlan(tripId: string, actorId: string): Promise<TripRoutePlan> {
    const context = await this.routes.findRouteContext(tripId);
    if (!context) throw tmsError("TRIP_NOT_FOUND");
    await this.assertHubScope(context.originHubId, context.destinationHubId, actorId);
    // The trip's own documents and scans decide which intermediate hubs are really visited.
    return this.planFor({ ...context, activityHubIds: activityHubIdsOf(context) });
  }

  /** Road route from a real GPS fix to this trip's destination; never cached as the fix moves. */
  async getPositionRoute(
    tripId: string,
    position: Coordinates,
    actorId: string,
  ): Promise<TripPositionRoute> {
    const context = await this.routes.findRouteContext(tripId);
    if (!context) throw tmsError("TRIP_NOT_FOUND");
    await this.assertHubScope(context.originHubId, context.destinationHubId, actorId);

    const destination = toCoordinates(context.destinationHub);
    if (!destination) {
      return {
        provider: this.routing.name,
        distanceM: null,
        durationS: null,
        geometry: null,
        unavailableReason: `Kho đích ${context.destinationHub.code} chưa cấu hình vị trí.`,
      };
    }

    const answer = await this.routing.route([position, destination]);
    if (!answer) {
      return {
        provider: this.routing.name,
        distanceM: null,
        durationS: null,
        geometry: null,
        unavailableReason: "Không thể tính đường từ vị trí GPS hiện tại đến kho đích.",
      };
    }

    const coordinates = [...answer.coordinates];
    coordinates[0] = [position.longitude, position.latitude];
    coordinates[coordinates.length - 1] = [destination.longitude, destination.latitude];

    return {
      provider: this.routing.name,
      distanceM: answer.distanceM,
      durationS: answer.durationS,
      geometry: { type: "LineString", coordinates },
    };
  }

  /**
   * Road route of a route + hub pair the create form has not saved yet, so the operator sees the
   * leg before committing. Uses the same leg slice, the same provider and the same cache as the
   * saved trip, so the preview and the trip can never draw different roads.
   */
  async preview(input: { routeId: string; originHubId: string; destinationHubId: string }, actorId: string): Promise<TripRoutePlan> {
    const context = await this.routes.findPreviewContext(input);
    if (!context) throw tmsError("ROUTE_NOT_FOUND");
    await this.assertHubScope(context.originHubId, context.destinationHubId, actorId);
    return this.planFor({ ...context, id: null, status: "PLANNED", planVersion: null });

  }

  private async assertHubScope(originHubId: string, destinationHubId: string, actorId: string): Promise<void> {
    const [originAccess, destinationAccess] = await Promise.all([
      this.trips.hasHubAccess(actorId, originHubId),
      this.trips.hasHubAccess(actorId, destinationHubId),
    ]);
    if (!originAccess && !destinationAccess) throw tmsError("HUB_ACCESS_DENIED");
  }

  private async planFor(context: PlanSource): Promise<TripRoutePlan> {
    const leg = this.legHubs(context);
    const points: Coordinates[] = [];
    const stops: RoutePlanStop[] = [];
    const missing: string[] = [];
    for (const hub of leg) {
      const coordinates = toCoordinates(hub);
      if (!coordinates) {
        missing.push(hub.code);
        continue;
      }
      points.push(coordinates);
      stops.push({ hubId: hub.id, code: hub.code, name: hub.name, sequence: hub.sequence, ...coordinates });
    }

    const base = {
      tripId: context.id,
      status: context.status,
      planVersion: context.planVersion,
      provider: this.routing.name,
      stops,
      origin: stops[0] ?? null,
      destination: stops[stops.length - 1] ?? null,
    };

    // A hub without coordinates, or a leg that collapses to a single point, has no road route:
    // the screen must say so instead of drawing something invented.
    if (missing.length) {
      return {
        ...base,
        cached: false,
        distanceM: null,
        durationS: null,
        geometry: null,
        unavailableReason: `Kho ${missing.join(", ")} chưa cấu hình vị trí.`,
      };
    }
    if (points.length < 2 || new Set(points.map((point) => `${point.latitude},${point.longitude}`)).size < 2) {
      return {
        ...base,
        cached: false,
        distanceM: null,
        durationS: null,
        geometry: null,
        unavailableReason: "Chặng xe chưa có đủ hai điểm khác nhau để tính tuyến đường.",
      };
    }

    const key = this.cacheKey(context, stops);
    const cached = await this.cache.get(key);
    if (cached) {
      return {
        ...base,
        provider: cached.provider,
        cached: true,
        distanceM: cached.distanceM,
        durationS: cached.durationS,
        geometry: { type: "LineString", coordinates: cached.coordinates },
      };
    }

    const answer = await this.routing.route(points);
    if (!answer) throw tmsError("ROUTING_UNAVAILABLE");
    await this.cache.put(key, {
      coordinates: answer.coordinates,
      distanceM: answer.distanceM,
      durationS: answer.durationS,
      provider: this.routing.name,
    });
    return {
      ...base,
      cached: false,
      distanceM: answer.distanceM,
      durationS: answer.durationS,
      geometry: { type: "LineString", coordinates: answer.coordinates },
    };
  }

  /**
   * Hubs the trip really shows on the map, in driving order: its origin, its destination, and only
   * those route stops in between where this trip actually loads or unloads.
   *
   * A route is a fixed corridor for packages, not a promise that every trip drives every stop: a
   * trip A → B on a route A → C → B is drawn A → B, and C appears only once the trip has a
   * manifest or a LOADED/UNLOADED scan there.
   */
  private legHubs(context: PlanSource): (HubWithCoordinates & { sequence: number })[] {
    const routeStops = context.route.stops;
    const originIndex = routeStops.findIndex((stop) => stop.hubId === context.originHubId);
    const destinationIndex = routeStops.findIndex((stop) => stop.hubId === context.destinationHubId);
    if (originIndex >= 0 && destinationIndex >= originIndex) {
      const activity = new Set(context.activityHubIds ?? activityHubIdsOf(context));
      return routeStops
        .slice(originIndex, destinationIndex + 1)
        .filter((stop, index, leg) =>
          index === 0
          || index === leg.length - 1
          || activity.has(stop.hubId))
        .map((stop) => ({ ...stop.hub, sequence: stop.sequence }));
    }
    return [
      { ...context.originHub, sequence: 1 },
      { ...context.destinationHub, sequence: 2 },
    ];
  }

  /** Key by route, ordered stops and plan version, so changed coordinates or a re-plan cache-miss. */
  private cacheKey(context: PlanSource, stops: RoutePlanStop[]): string {
    const signature = stops
      .map((stop) => `${stop.hubId}:${stop.sequence}:${stop.latitude.toFixed(7)}:${stop.longitude.toFixed(7)}`)
      .join(",");
    return createHash("sha1")
      .update(`${context.route.id}|${context.planVersion ?? "preview"}|${this.routing.name}|${signature}`)
      .digest("hex");
  }
}
