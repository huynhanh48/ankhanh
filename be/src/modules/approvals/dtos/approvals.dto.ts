import { z } from "zod";
const uuid = z.string().uuid();
export const idParamsDto = z.object({ id: uuid });
export const tripIdParamsDto = z.object({ id: uuid });
export const requestApprovalDto = z.object({
  reason: z.string().trim().min(1, "Vui lòng nhập lý do xin duyệt").max(1000),
});
export const decisionDto = z.object({ comment: z.string().trim().max(1000).optional() });
