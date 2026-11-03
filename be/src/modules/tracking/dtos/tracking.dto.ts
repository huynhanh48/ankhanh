import { z } from "zod";
export const trackingParamsDto = z.object({ trackingNumber: z.string().trim().min(4).max(64).regex(/^[A-Za-z0-9-]+$/) });
export const idParamsDto = z.object({ id: z.string().uuid() });
