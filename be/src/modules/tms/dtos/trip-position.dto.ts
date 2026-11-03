import { z } from "zod";
import { optionalIsoDateDto } from "../../../shared/utils/table-query.js";

const latitude = z.number().finite().min(-90).max(90);
const longitude = z.number().finite().min(-180).max(180);

/**
 * One GPS fix from the driver page. `recordedAt` is device time; the server refuses fixes that are
 * stale, from the future, or older than the last accepted one (see trip-position.rules.ts).
 */
export const tripPositionDto = z.object({
  latitude,
  longitude,
  accuracyM: z.number().finite().min(0).max(20_000).optional(),
  speedKph: z.number().finite().min(0).max(400).optional(),
  headingDeg: z.number().finite().min(0).max(360).optional(),
  recordedAt: z.string().datetime(),
  sessionId: z.string().uuid(),
});
export type TripPositionInput = z.infer<typeof tripPositionDto>;

export const fleetVehicleStateDto = z.enum(["NO_POSITION", "MOVING", "STOPPED", "SIGNAL_LOST"]);
export const fleetPositionQueryDto = z.object({
  search: z.string().trim().max(128).optional(),
  state: fleetVehicleStateDto.optional(),
});
export type FleetPositionQuery = z.infer<typeof fleetPositionQueryDto>;

export const tripPositionHistoryQueryDto = z.object({
  from: optionalIsoDateDto,
  to: optionalIsoDateDto,
  limit: z.coerce.number().int().positive().max(500).default(200),
});
export type TripPositionHistoryQuery = z.infer<typeof tripPositionHistoryQueryDto>;
