import { describe, expect, it, vi } from "vitest";
import { createRoutePlanCache } from "../../../src/shared/cache/route-plan.cache.js";
import { TripRouteService } from "../../../src/modules/tms/services/trip-route.service.js";
import type { RoutingProvider } from "../../../src/modules/tms/services/routing-provider.js";

const tripId = "2f0a3e04-5b64-4c8f-9a2f-2c1a8f5d7c31";
const actorId = "user-dispatcher";

const hub = (id: string, code: string, latitude: number | null, longitude: number | null) => ({
  id,
  code,
  name: `Kho ${code}`,
  latitude,
  longitude,
});

const hubA = hub("hub-a", "A", 10.7769, 106.7009);
const hubB = hub("hub-b", "B", 11.9404, 108.4583);
const hubC = hub("hub-c", "C", 16.0544, 108.2022);
const hubD = hub("hub-d", "D", 21.0285, 105.8542);

const routeContext = (overrides: Record<string, unknown> = {}) => ({
  id: tripId,
  status: "DEPARTED",
  planVersion: 1,
  originHubId: hubB.id,
  destinationHubId: hubD.id,
  originHub: hubB,
  destinationHub: hubD,
  /** No manifest and no scan by default: the trip visits nothing between its two ends. */
  manifests: [],
  packageEvents: [],
  route: {
    id: "route-1",
    code: "RTE-1",
    name: "Bắc Nam",
    stops: [
      { hubId: hubA.id, sequence: 1, hub: hubA },
      { hubId: hubB.id, sequence: 2, hub: hubB },
      { hubId: hubC.id, sequence: 3, hub: hubC },
      { hubId: hubD.id, sequence: 4, hub: hubD },
    ],
  },
  ...overrides,
});

const geometry = (points: [number, number][]) => points;

const build = async (options: { context?: unknown; hubAccess?: boolean } = {}) => {
  const routes = {
    findRouteContext: vi.fn().mockResolvedValue(options.context === undefined ? routeContext() : options.context),
  };
  const trips = { hasHubAccess: vi.fn().mockResolvedValue(options.hubAccess ?? true) };
  const cache = await createRoutePlanCache();
  const route = vi
    .fn()
    .mockResolvedValue({
      coordinates: geometry([
        [108.4583, 11.9404],
        [108.2022, 16.0544],
        [105.8542, 21.0285],
      ]),
      distanceM: 1_500_000,
      durationS: 90_000,
    });
  const routing: RoutingProvider = { name: "test:routing", route };
  const service = new TripRouteService(routes as never, trips as never, cache, routing);
  return { service, routes, trips, cache, routing, route };
};

describe("TripRouteService planned road route", () => {
  it("draws a trip that visits nothing in between as a direct origin → destination route", async () => {
    const { service, route } = await build();
    const plan = await service.getPlan(tripId, actorId);

    // The route continues through C, but this trip never loads or unloads there.
    expect(plan.stops.map((stop) => stop.code)).toEqual(["B", "D"]);
    expect(plan.origin?.code).toBe("B");
    expect(plan.destination?.code).toBe("D");
    // Only the two ends are sent to the routing provider: no hub is invented in between.
    expect(route).toHaveBeenCalledWith([
      { latitude: hubB.latitude, longitude: hubB.longitude },
      { latitude: hubD.latitude, longitude: hubD.longitude },
    ]);
    expect(plan.geometry?.type).toBe("LineString");
    expect(plan.cached).toBe(false);
    expect(plan.distanceM).toBe(1_500_000);
  });

  it("adds the intermediate hub only when the trip really loads or unloads there", async () => {
    const { service } = await build({
      context: routeContext({ packageEvents: [{ hubId: hubC.id, eventType: "UNLOADED" }] }),
    });

    const plan = await service.getPlan(tripId, actorId);

    expect(plan.stops.map((stop) => stop.code)).toEqual(["B", "C", "D"]);
    expect(plan.geometry?.coordinates).toHaveLength(3);
  });

  it("keeps the intermediate hub when the trip has a manifest of that hub", async () => {
    const { service } = await build({ context: routeContext({ manifests: [{ hubId: hubC.id }] }) });

    expect((await service.getPlan(tripId, actorId)).stops.map((stop) => stop.code)).toEqual(["B", "C", "D"]);
  });

  it("drops an intermediate hub that only has an unrelated event", async () => {
    const { service } = await build({
      context: routeContext({ packageEvents: [{ hubId: hubC.id, eventType: "SCANNED" }] }),
    });

    expect((await service.getPlan(tripId, actorId)).stops.map((stop) => stop.code)).toEqual(["B", "D"]);
  });

  it("refuses a route for an operator outside the hub scope", async () => {
    const { service, route } = await build({ hubAccess: false });

    await expect(service.getPlan(tripId, actorId)).rejects.toMatchObject({ code: "HUB_ACCESS_DENIED" });
    expect(route).not.toHaveBeenCalled();
  });

  it("routes from the current GPS fix to the trip destination", async () => {
    const { service, route } = await build();
    const currentPosition = { latitude: 20.9996, longitude: 105.8049 };
    const coordinates: [number, number][] = [
      [currentPosition.longitude, currentPosition.latitude],
      [105.8542, 21.0285],
    ];
    route.mockResolvedValue({ coordinates, distanceM: 5_000, durationS: 600 });

    const result = await service.getPositionRoute(tripId, currentPosition, actorId);

    expect(route).toHaveBeenCalledWith([
      currentPosition,
      { latitude: hubD.latitude, longitude: hubD.longitude },
    ]);
    expect(result.geometry?.coordinates[0]).toEqual([
      currentPosition.longitude,
      currentPosition.latitude,
    ]);
    expect(result.geometry?.coordinates.at(-1)).toEqual([
      hubD.longitude,
      hubD.latitude,
    ]);
    expect(result.geometry?.coordinates).toEqual(coordinates);
  });

  it("refuses the current-position route outside the trip hub scope", async () => {
    const { service, route } = await build({ hubAccess: false });

    await expect(
      service.getPositionRoute(tripId, { latitude: 20.9996, longitude: 105.8049 }, actorId),
    ).rejects.toMatchObject({ code: "HUB_ACCESS_DENIED" });
    expect(route).not.toHaveBeenCalled();
  });

  it("does not invent a route when the destination has no coordinates", async () => {
    const { service, route } = await build({
      context: routeContext({ destinationHub: hub("hub-d", "D", null, null) }),
    });

    const result = await service.getPositionRoute(
      tripId,
      { latitude: 20.9996, longitude: 105.8049 },
      actorId,
    );

    expect(result.geometry).toBeNull();
    expect(result.unavailableReason).toContain("D");
    expect(route).not.toHaveBeenCalled();
  });

  it("reports the hub without coordinates and never asks the routing service", async () => {
    const broken = routeContext({
      originHubId: hubA.id,
      originHub: hubA,
      destinationHubId: hubD.id,
      destinationHub: hubD,
      manifests: [{ hubId: hubC.id }],
      route: {
        id: "route-1",
        code: "RTE-1",
        name: "Bắc Nam",
        stops: [
          { hubId: hubA.id, sequence: 1, hub: hubA },
          { hubId: hubB.id, sequence: 2, hub: hubB },
          { hubId: hubC.id, sequence: 3, hub: hub(hubC.id, "C", null, null) },
          { hubId: hubD.id, sequence: 4, hub: hubD },
        ],
      },
    });
    const { service, route } = await build({ context: broken });

    const plan = await service.getPlan(tripId, actorId);

    expect(plan.geometry).toBeNull();
    expect(plan.unavailableReason).toContain("C");
    expect(route).not.toHaveBeenCalled();
  });

  it("serves a repeated request from the cache instead of calling the provider again", async () => {
    const { service, route } = await build();
    await service.getPlan(tripId, actorId);
    const second = await service.getPlan(tripId, actorId);

    expect(route).toHaveBeenCalledTimes(1);
    expect(second.cached).toBe(true);
    expect(second.geometry?.coordinates).toHaveLength(3);
  });

  it("caches per plan version, so a re-planned trip is computed again", async () => {
    const { service, route } = await build();
    await service.getPlan(tripId, actorId);
    const replanned = await build({ context: routeContext({ planVersion: 2 }) });
    await replanned.service.getPlan(tripId, actorId);

    expect(route).toHaveBeenCalledTimes(1);
    expect(replanned.route).toHaveBeenCalledTimes(1);
  });

  it("answers with a routing error when the provider cannot compute the route", async () => {
    const { service, route } = await build();
    route.mockResolvedValue(null);

    await expect(service.getPlan(tripId, actorId)).rejects.toMatchObject({ code: "ROUTING_UNAVAILABLE", statusCode: 502 });
  });

  it("reports an unknown trip", async () => {
    const { service } = await build({ context: null });
    await expect(service.getPlan(tripId, actorId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
