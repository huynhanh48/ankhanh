import { z } from "zod";
const uuid = z.string().uuid();
export const idParamsDto = z.object({ id: uuid });
export const createManifestDto = z.object({
  tripId: uuid,
  packageIds: z.array(uuid).max(500).transform((ids) => [...new Set(ids)]).optional(),
});
export type CreateManifestInput = z.infer<typeof createManifestDto>;
