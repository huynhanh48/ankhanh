import { z } from "zod";
import { optionalIsoDateDto, optionalSearchDto, optionalUuidDto, tableSortDto } from "../../../shared/utils/table-query.js";
import { RESOURCE_MODES } from "../services/trip-resource.rules.js";

const uuid = z.string().uuid();
const decimal = (scale: number) => z.string()
  .regex(new RegExp(`^\\d+(?:\\.\\d{1,${scale}})?$`), `Must be a decimal with up to ${scale} fraction digits`)
  .refine((value) => /[1-9]/.test(value), "Must be positive");

/**
 * Query booleans arrive as text. `z.coerce.boolean()` would read the string "false" as true, which
 * silently returns the opposite list, so the two accepted spellings are parsed explicitly.
 */
export const queryBooleanDto = z
  .union([z.boolean(), z.enum(["true", "false"])])
  .transform((value) => value === true || value === "true");

export const idParamsDto = z.object({ id: uuid });
export const tripPackageParamsDto = z.object({ id: uuid, packageId: uuid });
export const paginationDto = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});
export const listEligiblePackagesQueryDto = paginationDto.extend({
  search: optionalSearchDto,
});
export type ListEligiblePackagesQuery = z.infer<typeof listEligiblePackagesQueryDto>;
export const listPlanningCandidatesQueryDto = paginationDto.extend({
  routeId: uuid,
  originHubId: uuid,
  destinationHubId: uuid,
  search: optionalSearchDto,
}).refine((value) => value.originHubId !== value.destinationHubId, {
  path: ["destinationHubId"],
  message: "Destination hub must differ from origin hub",
});
export type ListPlanningCandidatesQuery = z.infer<typeof listPlanningCandidatesQueryDto>;
export const tripSortFields = ["tripNumber", "status", "plannedDepartureAt", "createdAt", "departedAt", "arrivedAt"] as const;
export const listTripsQueryDto = paginationDto.extend({
  ...tableSortDto,
  search: optionalSearchDto,
  tripNumber: z.string().trim().min(1).max(64).optional(),
  status: z.enum(["DRAFT", "PLANNED", "LOADING", "DEPARTED", "ARRIVED", "CLOSED", "CANCELLED"]).optional(),
  routeId: optionalUuidDto,
  originHubId: optionalUuidDto,
  destinationHubId: optionalUuidDto,
  vehicleId: optionalUuidDto,
  createdFrom: optionalIsoDateDto,
  createdTo: optionalIsoDateDto,
  /** false (mặc định): chỉ chuyến đang dùng; true: chỉ chuyến đã lưu trữ. */
  archived: queryBooleanDto.default(false),
  departureFrom: optionalIsoDateDto,
  departureTo: optionalIsoDateDto,
});
export const transferOptionsQueryDto = paginationDto.extend({
  originHubId: uuid,
  destinationHubId: uuid,
}).refine((value) => value.originHubId !== value.destinationHubId, {
  path: ["destinationHubId"],
  message: "Destination hub must differ from origin hub",
});
const routeStopDto = z.object({
  hubId: uuid,
  sequence: z.number().int().positive(),
  plannedMinutes: z.number().int().nonnegative().optional(),
});
export const createRouteDto = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(255),
  originHubId: uuid,
  destinationHubId: uuid,
  distanceKm: decimal(2).optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  stops: z.array(routeStopDto).min(2).max(100).optional(),
});
export const createTripDto = z.object({
  routeId: uuid,
  vehicleId: uuid,
  driverId: uuid,
  /**
   * READY refuses a busy vehicle/driver; WAITING plans the trip behind the trip that owns them and
   * stores Trip.resourceState = WAITING until the service re-checks it.
   */
  resourceMode: z.enum(RESOURCE_MODES).default("READY"),
  originHubId: uuid.optional(),
  destinationHubId: uuid.optional(),
  plannedDepartureAt: z.string().datetime().optional(),
  packageIds: z.array(uuid).max(500).default([]).transform((ids) => [...new Set(ids)]),
});
/** Bulk archive of finished trips: the list screen sends the checked rows of a page. */
export const archiveTripsDto = z.object({
  tripIds: z.array(uuid).min(1).max(200).transform((ids) => [...new Set(ids)]),
});
export type ArchiveTripsInput = z.infer<typeof archiveTripsDto>;

export const cancelTripDto = z.object({
  reason: z.string().trim().min(3, "Vui lòng nhập lý do hủy chuyến").max(500),
});
export type CancelTripInput = z.infer<typeof cancelTripDto>;

export const updateTripDto = z.object({
  routeId: uuid,
  originHubId: uuid,
  destinationHubId: uuid,
  packageIds: z.array(uuid).max(500).transform((ids) => [...new Set(ids)]),
  plannedDepartureAt: z.union([z.string().datetime(), z.null()]).optional(),
  resourceMode: z.enum(RESOURCE_MODES).optional(),
});
export type UpdateTripInput = z.infer<typeof updateTripDto>;

export const addTripPackagesDto = z.object({
  packageIds: z.array(uuid).min(1).max(500).transform((ids) => [...new Set(ids)]),
  reason: z.string().trim().min(3, "Vui lòng nhập lý do điều chuyển").max(500),
});
export const scanLoadDto = z.object({
  trackingNumber: z.string().trim().min(4).max(64).regex(/^[A-Za-z0-9-]+$/),
});
export const idempotencyKeyDto = z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/, "Idempotency-Key contains invalid characters");
export const scanUnloadDto = z.object({
  trackingNumber: z.string().trim().min(4).max(64).regex(/^[A-Za-z0-9-]+$/),
  warehouseLocationId: uuid.optional(),
  condition: z.enum(["OK", "DAMAGED"]).default("OK"),
  note: z.string().trim().max(1000).optional(),
});
export type ScanUnloadInput = z.infer<typeof scanUnloadDto>;
export type CreateRouteInput = z.infer<typeof createRouteDto>;
export type CreateTripInput = z.infer<typeof createTripDto>;
export type PaginationInput = z.infer<typeof paginationDto>;
export type ListTripsQuery = z.infer<typeof listTripsQueryDto>;
export type TransferOptionsQuery = z.infer<typeof transferOptionsQueryDto>;
export const updateRouteDto = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  distanceKm: decimal(2).optional(),
  estimatedMinutes: z.number().int().positive().optional(),
  stops: z.array(routeStopDto).min(2).max(100).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required");
export type UpdateRouteInput = z.infer<typeof updateRouteDto>;
export type RouteStopInput = z.infer<typeof routeStopDto>;
