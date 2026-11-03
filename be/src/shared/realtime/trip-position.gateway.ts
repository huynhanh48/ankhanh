import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { env } from "../../config/env.js";
import type { IamService } from "../../modules/iam/services/iam.service.js";
import type { TokenService } from "../../modules/iam/services/token.service.js";
import type { LatestTripPosition, TripPositionCache } from "../cache/trip-position.cache.js";
import { logger } from "../logger/logger.js";

/** Socket.IO event names shared with the dispatcher screen. */
export const TRIP_POSITION_EVENT = "trip:position";
export const TRIP_POSITION_SNAPSHOT_EVENT = "trip:position:snapshot";
export const TRIP_SUBSCRIBE_EVENT = "trip:subscribe";
export const TRIP_UNSUBSCRIBE_EVENT = "trip:unsubscribe";
/** Fleet monitoring screen: one room per hub the operator is allowed to monitor. */
export const FLEET_POSITION_EVENT = "fleet:position";
export const FLEET_SUBSCRIBE_EVENT = "fleet:subscribe";
export const FLEET_UNSUBSCRIBE_EVENT = "fleet:unsubscribe";
/** A parked truck still proves its session is alive without moving the marker. */
export const TRIP_POSITION_CONTACT_EVENT = "trip:position:contact";
export const FLEET_POSITION_CONTACT_EVENT = "fleet:position:contact";
const READ_PERMISSION = "trip.position.read";

/** Hubs a position belongs to; the fleet screen only receives what its own hubs cover. */
export type PositionScope = { originHubId: string; destinationHubId: string };

export interface TripPositionPublisher {
  /** One accepted fix: fanned out to the trip room and to the fleet rooms of its own hubs. */
  publish(position: LatestTripPosition, scope: PositionScope): void;
  /** Liveness only (parked truck or heartbeat): never moves a marker. */
  publishContact(tripId: string, lastContactAt: string, scope: PositionScope): void;
}

export type TripPositionGatewayDeps = {
  tokens: TokenService;
  iam: IamService;
  cache: TripPositionCache;
  /** Trip visibility uses the same hub scope as every other trip endpoint. */
  authorizeTrip: (userId: string, tripId: string) => Promise<boolean>;
  /** Fleet monitoring: the hubs the operator may watch, so an unassigned account sees nothing. */
  authorizeFleet: (userId: string) => Promise<string[]>;
};

const room = (tripId: string): string => `trip:${tripId}`;
/** Fleet fan-out is per hub: a dispatcher scoped to hub A never receives hub B trucks. */
const fleetRoom = (hubId: string): string => `fleet:hub:${hubId}`;
const fleetRoomsOf = (scope: PositionScope): string[] => [...new Set([fleetRoom(scope.originHubId), fleetRoom(scope.destinationHubId)])];
const tripIdOf = (payload: unknown): string | null => {
  if (typeof payload !== "object" || payload === null) return null;
  const value = (payload as { tripId?: unknown }).tripId;
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
};

/**
 * Live position fan-out for the dispatch screen.
 *
 * One Backend instance owns the socket server, so no Redis adapter is registered: broadcasts stay
 * in-process and the ephemeral state lives in the position cache. The handshake reuses the HTTP
 * auth (JWT + permissions loaded from the database), and every subscription is hub-scoped.
 */
export class TripPositionGateway implements TripPositionPublisher {
  private server?: Server;

  attach(httpServer: HttpServer, deps: TripPositionGatewayDeps): Server {
    const io = new Server(httpServer, {
      serveClient: false,
      cors: { origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()), credentials: true },
    });

    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token;
        const header = socket.handshake.headers.authorization;
        const bearer = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
        const value = typeof token === "string" && token ? token : bearer;
        if (!value) return next(new Error("UNAUTHORIZED"));
        const claims = deps.tokens.verifyAccess(value);
        const user = await deps.iam.me(claims.sub);
        if (!user.permissions.some((permission) => permission.code === READ_PERMISSION)) return next(new Error("FORBIDDEN"));
        socket.data.userId = user.id;
        return next();
      } catch {
        return next(new Error("UNAUTHORIZED"));
      }
    });

    io.on("connection", (socket: Socket) => {
      socket.on(TRIP_SUBSCRIBE_EVENT, async (payload: unknown) => {
        const tripId = tripIdOf(payload);
        const userId = socket.data.userId as string | undefined;
        if (!tripId || !userId) return;
        try {
          if (!(await deps.authorizeTrip(userId, tripId))) return;
          await socket.join(room(tripId));
          const latest = await deps.cache.getLatest(tripId);
          socket.emit(TRIP_POSITION_SNAPSHOT_EVENT, { tripId, position: latest });
        } catch (error) {
          logger.warn({ err: error, tripId }, "Trip position subscription failed");
        }
      });

      socket.on(TRIP_UNSUBSCRIBE_EVENT, (payload: unknown) => {
        const tripId = tripIdOf(payload);
        if (tripId) void socket.leave(room(tripId));
      });

      socket.on(FLEET_SUBSCRIBE_EVENT, async () => {
        const userId = socket.data.userId as string | undefined;
        if (!userId) return;
        try {
          const hubIds = await deps.authorizeFleet(userId);
          if (!hubIds.length) return;
          const rooms = hubIds.map(fleetRoom);
          await socket.join(rooms);
          socket.data.fleetRooms = rooms;
        } catch (error) {
          logger.warn({ err: error }, "Fleet position subscription failed");
        }
      });

      socket.on(FLEET_UNSUBSCRIBE_EVENT, () => {
        const rooms = (socket.data.fleetRooms as string[] | undefined) ?? [];
        socket.data.fleetRooms = undefined;
        for (const name of rooms) void socket.leave(name);
      });
    });

    this.server = io;
    logger.info({ event: TRIP_POSITION_EVENT }, "Trip position Socket.IO gateway attached");
    return io;
  }

  publish(position: LatestTripPosition, scope: PositionScope): void {
    if (!this.server) return;
    this.server.to(room(position.tripId)).emit(TRIP_POSITION_EVENT, position);
    this.emitToFleet(fleetRoomsOf(scope), FLEET_POSITION_EVENT, position);
  }

  publishContact(tripId: string, lastContactAt: string, scope: PositionScope): void {
    if (!this.server) return;
    const payload = { tripId, lastContactAt };
    this.server.to(room(tripId)).emit(TRIP_POSITION_CONTACT_EVENT, payload);
    this.emitToFleet(fleetRoomsOf(scope), FLEET_POSITION_CONTACT_EVENT, payload);
  }

  private emitToFleet(rooms: string[], event: string, payload: unknown): void {
    if (!this.server || !rooms.length) return;
    this.server.to(rooms).emit(event, payload);
  }

  close(): void {
    this.server?.close();
    this.server = undefined;
  }
}
