import { z } from "zod";
import { tableSortDto } from "../../../shared/utils/table-query.js";

const uuid = z.string().uuid();
const decimal = (scale: number) => z.string()
  .regex(new RegExp(`^\\d+(?:\\.\\d{1,${scale}})?$`), `Must be a decimal with up to ${scale} fraction digits`)
  .refine((value) => /[1-9]/.test(value), "Must be positive");

export const idParamsDto = z.object({ id: uuid });
export const paginationDto = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});
export const vehicleOwnershipDto = z.enum(["COMPANY", "EXTERNAL"]);
export const listVehiclesQueryDto = paginationDto.extend({
  ...tableSortDto,
  search: z.string().trim().max(128).optional(),
  // "false" must mean false: z.coerce.boolean() would read it as true.
  isActive: z.union([z.boolean(), z.enum(["true", "false"])]).transform((value) => value === true || value === "true").optional(),
  ownership: vehicleOwnershipDto.optional(),
});
export const listDriversQueryDto = paginationDto.extend({
  ...tableSortDto,
  search: z.string().trim().max(128).optional(),
});
export const createVehicleDto = z.object({
  plateNumber: z.string().trim().min(1).max(32),
  type: z.string().trim().min(1).max(64),
  /** COMPANY = xe công ty, EXTERNAL = xe ngoài (thuê ngoài). */
  ownership: vehicleOwnershipDto,
  maxPayloadKg: decimal(3),
  /** Hub the truck is at now; a truck moves between hubs while empty. */
  currentHubId: uuid.nullable().optional(),
});
export const updateVehicleDto = createVehicleDto.partial()
  .refine((value) => Object.keys(value).length > 0, "At least one field is required");
export const createDriverDto = z.object({
  code: z.string().trim().min(1).max(64),
  fullName: z.string().trim().min(1).max(255),
  phone: z.string().trim().max(32).optional(),
  licenseNumber: z.string().trim().max(64).optional(),
  /** Login account the driver uses on the mobile pages; optional but unique when set. */
  userId: uuid.optional(),
});
export const updateDriverDto = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  fullName: z.string().trim().min(1).max(255).optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  licenseNumber: z.string().trim().max(64).nullable().optional(),
  userId: uuid.nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required");
export const listLinkableUsersQueryDto = z.object({
  search: z.string().trim().max(128).optional(),
});
export type CreateVehicleInput = z.infer<typeof createVehicleDto>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleDto>;
export type CreateDriverInput = z.infer<typeof createDriverDto>;
export type UpdateDriverInput = z.infer<typeof updateDriverDto>;
export type PaginationInput = z.infer<typeof paginationDto>;
export type ListVehiclesQuery = z.infer<typeof listVehiclesQueryDto>;
export type ListDriversQuery = z.infer<typeof listDriversQueryDto>;
export type ListLinkableUsersQuery = z.infer<typeof listLinkableUsersQueryDto>;
export type VehicleOwnership = z.infer<typeof vehicleOwnershipDto>;
