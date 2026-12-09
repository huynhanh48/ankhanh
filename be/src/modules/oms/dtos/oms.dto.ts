import { z } from "zod";
import { optionalIsoDateDto, optionalUuidDto, tableSortDto } from "../../../shared/utils/table-query.js";

const uuid = z.string().uuid();
const decimal = (scale: number) => z.string()
  .regex(new RegExp(`^\\d+(?:\\.\\d{1,${scale}})?$`), `Must be a decimal with up to ${scale} fraction digits`)
  .refine((value) => /[1-9]/.test(value), "Must be positive");
const weightDecimal = decimal(3);
const dimensionDecimal = decimal(2);
const optionalWeight = weightDecimal.optional();
const optionalDimension = dimensionDecimal.optional();
const customerDetails = z.object({
  name: z.string().trim().min(1).max(255),
  phone: z.string().trim().min(3).max(32),
  email: z.string().trim().email().max(320).optional(),
  address: z.string().trim().max(500).optional(),
  addressLine: z.string().trim().max(255).optional(),
  provinceCode: z.string().trim().max(20).optional(),
  wardCode: z.string().trim().max(20).optional(),
  taxCode: z.string().trim().max(64).optional(),
}).superRefine((value, context) => {
  const structured = value.addressLine !== undefined || value.provinceCode !== undefined || value.wardCode !== undefined;
  if (structured && !(value.addressLine && value.provinceCode && value.wardCode)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "addressLine, provinceCode, and wardCode are required together" });
  }
});
const customerReference = z.union([uuid, customerDetails]);

export const createShipmentDto = z.object({
  sender: customerReference,
  recipient: customerReference,
  originAddress: z.string().trim().min(1).max(500),
  destinationAddress: z.string().trim().min(1).max(500),
  declaredValue: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Must be a non-negative decimal with up to two fraction digits").default("0"),
  notes: z.string().trim().max(2000).optional(),
});

export const shipmentStatusDto = z.enum(["DRAFT", "CONFIRMED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "CANCELLED"]);
export const updateShipmentStatusDto = z.object({
  status: shipmentStatusDto,
  note: z.string().trim().max(500).optional(),
});
export type UpdateShipmentStatusInput = z.infer<typeof updateShipmentStatusDto>;

export const updateShipmentDto = z.object({
  originAddress: z.string().trim().min(1).max(500).optional(),
  destinationAddress: z.string().trim().min(1).max(500).optional(),
  declaredValue: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Must be a non-negative decimal with up to two fraction digits").optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required");
export type UpdateShipmentInput = z.infer<typeof updateShipmentDto>;

export const bulkIdsDto = z.object({ ids: z.array(uuid).min(1).max(100) }).transform(({ ids }) => ({ ids: [...new Set(ids)] }));

const shipmentStatusUpdateFields = {
  label: z.string().trim().min(1).max(128),
  description: z.string().trim().max(500).nullable().optional(),
  occurredAt: z.string().datetime().transform((value) => new Date(value)).optional(),
};
export const createShipmentStatusUpdateDto = z.object(shipmentStatusUpdateFields);
export const updateShipmentStatusUpdateDto = z.object({
  label: shipmentStatusUpdateFields.label.optional(),
  description: shipmentStatusUpdateFields.description,
  occurredAt: shipmentStatusUpdateFields.occurredAt,
}).refine((value) => Object.keys(value).length > 0, "At least one field is required");
export const shipmentStatusUpdateParamsDto = z.object({ id: uuid, updateId: uuid });
export type CreateShipmentStatusUpdateInput = z.infer<typeof createShipmentStatusUpdateDto>;
export type UpdateShipmentStatusUpdateInput = z.infer<typeof updateShipmentStatusUpdateDto>;

export const createPackageDto = z.object({
  description: z.string().trim().max(2000).optional(),
  // Route assignment is controlled by transport planning, never supplied by the client.
  currentHubId: uuid.optional(),
  warehouseLocationId: uuid.optional(),
  weightKg: optionalWeight,
  lengthCm: optionalDimension,
  widthCm: optionalDimension,
  heightCm: optionalDimension,
  volumeCbm: decimal(6).refine((v) => v.split(".")[0]!.length <= 12, "Volume is too large").optional(),
}).superRefine((value, context) => {
  if (value.warehouseLocationId && !value.currentHubId) context.addIssue({ code: z.ZodIssueCode.custom, path: ["currentHubId"], message: "currentHubId is required with warehouseLocationId" });
});

export const packageDeliveryConfirmationDto = z.object({
  recipientName: z.string().trim().min(1).max(255),
  note: z.string().trim().max(1000).optional(),
});
export type CreatePackageDeliveryInput = z.infer<typeof packageDeliveryConfirmationDto>;
export const deliveryIdempotencyKeyDto = z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/);

const labelSize = {
  widthMm: z.coerce.number().positive().min(20).max(200).default(70),
  heightMm: z.coerce.number().positive().min(20).max(200).default(50),
};
export const packageLabelQueryDto = z.object({ ...labelSize });
export const packageLabelsDto = z.object({
  packageIds: z.array(uuid).min(1).max(200).transform((ids) => [...new Set(ids)]),
  ...labelSize,
});
export const updateMeasurementsDto = z.object({
  description: z.string().trim().max(2000).nullable().optional(),
  weightKg: weightDecimal.optional(),
  lengthCm: dimensionDecimal.optional(),
  widthCm: dimensionDecimal.optional(),
  heightCm: dimensionDecimal.optional(),
  volumeCbm: decimal(6).refine((v) => v.split(".")[0]!.length <= 12, "Volume is too large").nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required");

export const idParamsDto = z.object({ id: uuid });
const pagination = {
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
};
export const listShipmentsQueryDto = z.object({
  ...pagination,
  ...tableSortDto,
  search: z.string().trim().max(128).optional(),
  trackingNumber: z.string().trim().min(1).max(64).optional(),
  status: z.enum(["DRAFT", "CONFIRMED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "CANCELLED"]).optional(),
  createdFrom: optionalIsoDateDto,
  createdTo: optionalIsoDateDto,
  archived: z.enum(["true", "false"]).optional(),
});
export const listPackagesQueryDto = z.object({
  ...pagination,
  ...tableSortDto,
  search: z.string().trim().max(128).optional(),
  trackingNumber: z.string().trim().min(1).max(64).optional(),
  status: z.enum(["CREATED", "RECEIVED", "AT_HUB", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "LOST", "DAMAGED", "CANCELLED"]).optional(),
  shipmentId: optionalUuidDto,
  currentHubId: optionalUuidDto,
  createdFrom: optionalIsoDateDto,
  createdTo: optionalIsoDateDto,
  archived: z.enum(["true", "false"]).optional(),
});
export type CreateShipmentInput = z.infer<typeof createShipmentDto>;
export type CreatePackageInput = z.infer<typeof createPackageDto>;
export type UpdateMeasurementsInput = z.infer<typeof updateMeasurementsDto>;
export type CustomerDetails = z.infer<typeof customerDetails>;
export type ListShipmentsQuery = z.infer<typeof listShipmentsQueryDto>;
export type ListPackagesQuery = z.infer<typeof listPackagesQueryDto>;
export type PackageLabelQuery = z.infer<typeof packageLabelQueryDto>;
export type PackageLabelsInput = z.infer<typeof packageLabelsDto>;
