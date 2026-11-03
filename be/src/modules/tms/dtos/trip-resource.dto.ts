import { z } from "zod";
import { RESOURCE_MODES } from "../services/trip-resource.rules.js";

const uuid = z.string().uuid();
/** JSON body: a real number. */
const durationMinutes = z.number().int().positive().max(60 * 24 * 14);
/** Query string: numbers arrive as text, so they are coerced instead of rejected. */
const durationMinutesQuery = z.coerce.number().int().positive().max(60 * 24 * 14);

/** READY = chỉ nhận tài nguyên đang rảnh; WAITING = lập chuyến chờ sau tài nguyên đang bận. */
export const resourceModeDto = z.enum(RESOURCE_MODES);

export const resourceListQueryDto = z.object({
  hubId: uuid.optional(),
  /** Giờ chất hàng dự kiến; bỏ trống nghĩa là "ngay bây giờ". */
  from: z.string().datetime().optional(),
  /** Thời lượng dự kiến của chuyến, thường lấy từ route.estimatedMinutes. */
  estimatedMinutes: durationMinutesQuery.optional(),
  mode: resourceModeDto.default("READY"),
  search: z.string().trim().max(128).optional(),
});
export type ResourceListQueryInput = z.infer<typeof resourceListQueryDto>;

export const resourceCheckDto = z.object({
  vehicleId: uuid.optional(),
  driverId: uuid.optional(),
  originHubId: uuid,
  plannedDepartureAt: z.string().datetime().optional(),
  estimatedMinutes: durationMinutes.optional(),
  mode: resourceModeDto.default("READY"),
  excludeTripId: uuid.optional(),
}).refine((value) => Boolean(value.vehicleId || value.driverId), {
  path: ["vehicleId"],
  message: "Cần ít nhất một phương tiện hoặc tài xế để kiểm tra.",
});
export type ResourceCheckInput = z.infer<typeof resourceCheckDto>;

export const assignTripResourcesDto = z.object({
  vehicleId: uuid.optional(),
  driverId: uuid.optional(),
  mode: resourceModeDto.default("READY"),
}).refine((value) => Boolean(value.vehicleId || value.driverId), {
  path: ["vehicleId"],
  message: "Cần chọn phương tiện hoặc tài xế mới.",
});
export type AssignTripResourcesInput = z.infer<typeof assignTripResourcesDto>;

export const routePreviewQueryDto = z.object({
  routeId: uuid,
  originHubId: uuid,
  destinationHubId: uuid,
});
export type RoutePreviewQuery = z.infer<typeof routePreviewQueryDto>;
