import { z } from "zod";

const code = z.string().regex(/^\d{1,12}$/, "Must be a numeric administrative code");
export const provinceParamsDto = z.object({ provinceCode: code });
export const wardParamsDto = z.object({ provinceCode: code, wardCode: code });
export const wardQueryDto = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(200).default(50),
});
export const resolveQueryDto = z.object({ provinceCode: code, wardCode: code });

export const placeAutocompleteQueryDto = z.object({
  input: z.string().trim().min(2, "Nhập tối thiểu 2 ký tự để tìm kiếm").max(255),
});

export const placeDetailQueryDto = z.object({
  placeId: z.string().trim().min(1, "Place ID is required").max(255),
});

export const placeReverseQueryDto = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

