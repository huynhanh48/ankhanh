import { z } from "zod";

export const tripPositionRouteQueryDto = z.object({
  latitude: z.coerce.number().finite().min(-90).max(90),
  longitude: z.coerce.number().finite().min(-180).max(180),
});
export type TripPositionRouteQuery = z.infer<typeof tripPositionRouteQueryDto>;
