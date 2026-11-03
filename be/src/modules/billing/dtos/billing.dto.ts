import { z } from "zod";
const uuid = z.string().uuid();
const money = z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Must be a decimal with up to two fraction digits").refine((value) => /[1-9]/.test(value), "Must be positive");
export const idParamsDto = z.object({ id: uuid });
export const shipmentIdParamsDto = z.object({ id: uuid });
export const createFreightChargeDto = z.object({
  code: z.string().trim().min(1).max(64),
  description: z.string().trim().max(255).optional(),
  amount: money,
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()).default("VND"),
  dueAt: z.string().datetime().optional(),
});
export const recordPaymentDto = z.object({
  amount: money,
  method: z.string().trim().min(1).max(64),
  reference: z.string().trim().max(128).optional(),
  paidAt: z.string().datetime().optional(),
});
