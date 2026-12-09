import { listPackagesQueryDto } from "../../oms/dtos/oms.dto.js";
import { z } from "zod";
export const reportQueryDto = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export const packageExportQueryDto = listPackagesQueryDto.extend({
  ids: z.array(z.string().uuid()).min(1).max(10000).transform((ids) => [...new Set(ids)]).optional(),
});
export type PackageExportQuery = z.infer<typeof packageExportQueryDto>;
