import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Data access for the planned journey of one trip: the trip leg, its route stops in order, and the
 * coordinates the road route is computed from. Trip and hub checks live in TmsRepository.
 */
const tripRouteContextSelect = {
  id: true,
  status: true,
  planVersion: true,
  originHubId: true,
  destinationHubId: true,
  route: {
    select: {
      id: true,
      code: true,
      name: true,
      stops: {
        orderBy: { sequence: "asc" as const },
        select: {
          hubId: true,
          sequence: true,
          hub: { select: { id: true, code: true, name: true, latitude: true, longitude: true } },
        },
      },
    },
  },
  originHub: { select: { id: true, code: true, name: true, latitude: true, longitude: true } },
  destinationHub: { select: { id: true, code: true, name: true, latitude: true, longitude: true } },
  /**
   * Hubs where this trip really loads or unloads. The route may pass other hubs, but a trip only
   * visits the ones its own documents/events touch; the map must not add the rest.
   */
  manifests: { select: { hubId: true } },
  packageEvents: { select: { hubId: true, eventType: true } },
} satisfies Prisma.TripSelect;

export type TripRouteContext = Prisma.TripGetPayload<{ select: typeof tripRouteContextSelect }>;

export class TripRouteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findRouteContext(tripId: string) {
    return this.prisma.trip.findUnique({ where: { id: tripId }, select: tripRouteContextSelect });
  }

  /**
   * Route and hub pair of a trip that is not created yet (create-form preview).
   * The stops come from the route itself, so the preview shows the same leg the trip will drive.
   */
  async findPreviewContext(input: { routeId: string; originHubId: string; destinationHubId: string }) {
    const route = await this.prisma.route.findFirst({
      where: { id: input.routeId, isActive: true },
      select: {
        id: true,
        stops: {
          orderBy: { sequence: "asc" },
          select: { hubId: true, sequence: true, hub: { select: { id: true, code: true, name: true, latitude: true, longitude: true } } },
        },
      },
    });
    if (!route) return null;
    const hubs = await this.prisma.hub.findMany({
      where: { id: { in: [input.originHubId, input.destinationHubId] } },
      select: { id: true, code: true, name: true, latitude: true, longitude: true },
    });
    const originHub = hubs.find((hub) => hub.id === input.originHubId);
    const destinationHub = hubs.find((hub) => hub.id === input.destinationHubId);
    if (!originHub || !destinationHub) return null;
    // A trip that is not created yet has no document and no scan, so it has no intermediate hub.
    return { route, originHub, destinationHub, originHubId: originHub.id, destinationHubId: destinationHub.id, activityHubIds: [] as string[] };
  }
}
