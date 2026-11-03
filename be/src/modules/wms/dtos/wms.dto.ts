import { z } from "zod";
import { tableSortDto } from "../../../shared/utils/table-query.js";

const uuid = z.string().uuid();
const coordinate = z.string().regex(/^-?\d+(?:\.\d{1,7})?$/, "Must be a decimal coordinate with up to seven fraction digits");
const hubCoordinatesDto = z.object({
  latitude: coordinate.nullable().optional(),
  longitude: coordinate.nullable().optional(),
}).superRefine((value, context) => {
  const latitudeProvided = value.latitude !== undefined && value.latitude !== null;
  const longitudeProvided = value.longitude !== undefined && value.longitude !== null;
  if (latitudeProvided !== longitudeProvided || (value.latitude === null) !== (value.longitude === null)) {
    context.addIssue({ code: "custom", message: "Latitude and longitude must be provided together", path: ["latitude"] });
    return;
  }
  if (latitudeProvided && (Number(value.latitude) < -90 || Number(value.latitude) > 90)) {
    context.addIssue({ code: "custom", message: "Latitude must be between -90 and 90", path: ["latitude"] });
  }
  if (longitudeProvided && (Number(value.longitude) < -180 || Number(value.longitude) > 180)) {
    context.addIssue({ code: "custom", message: "Longitude must be between -180 and 180", path: ["longitude"] });
  }
});
export const hubParamsDto = z.object({ id: uuid });
export const hubPackageParamsDto = z.object({ id: uuid, packageId: uuid });
export const paginationDto = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().max(100).default(25) });
export const hubPackagesQueryDto = paginationDto;
export const listHubsQueryDto = paginationDto.extend({
  ...tableSortDto,
  search: z.string().trim().max(128).optional(),
  province: z.string().trim().max(128).optional(),
});
export const listHubPackagesQueryDto = paginationDto.extend({
  ...tableSortDto,
  search: z.string().trim().max(128).optional(),
});
export const listReceivablePackagesQueryDto = paginationDto.extend({
  search: z.string().trim().max(128).optional(),
});
export const receivePackagesDto = z.object({
  packageIds: z.array(uuid).min(1).max(100).transform((ids) => [...new Set(ids)]),
  warehouseLocationId: uuid.optional(),
});
export const undoPackageReceiptDto = z.object({
  reason: z.string().trim().min(3, "Vui lòng nhập lý do hoàn tác").max(500),
});
export const createHubDto = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(255),
  address: z.string().trim().min(1).max(500),
  province: z.string().trim().max(128).optional(),
}).merge(hubCoordinatesDto);
export const updateHubDto = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(255).optional(),
  address: z.string().trim().min(1).max(500).optional(),
  province: z.string().trim().max(128).optional(),
}).merge(hubCoordinatesDto).refine((value) => Object.keys(value).length > 0, "At least one field is required");
export const createLocationDto = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().max(255).optional(),
});
export type HubPackagesQuery = z.infer<typeof listHubPackagesQueryDto>;
export type ReceivablePackagesQuery = z.infer<typeof listReceivablePackagesQueryDto>;
export type ReceivePackagesInput = z.infer<typeof receivePackagesDto>;
export type UndoPackageReceiptInput = z.infer<typeof undoPackageReceiptDto>;
export type ListHubsQuery = z.infer<typeof listHubsQueryDto>;
export type PaginationInput = z.infer<typeof paginationDto>;
export type CreateHubInput = z.infer<typeof createHubDto>;
export type UpdateHubInput = z.infer<typeof updateHubDto>;
export type CreateLocationInput = z.infer<typeof createLocationDto>;
