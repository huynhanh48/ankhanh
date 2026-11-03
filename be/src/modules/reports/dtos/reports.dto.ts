import { z } from "zod";
export const reportQueryDto = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
