import { z } from "zod";

const phone = z.string()
  .trim()
  .min(8)
  .max(32)
  .regex(/^[+\d() .-]+$/)
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return digits >= 8 && digits <= 15;
  }, "Phone number must contain 8 to 15 digits");

const weight = z.string()
  .trim()
  .regex(/^(?=.*[1-9])\d+(?:\.\d{1,3})?$/, "Weight must be a positive decimal with up to three fraction digits");

export const createPublicInquiryDto = z.object({
  type: z.enum(["QUOTE", "CONSULTATION", "CONTACT"]),
  contactName: z.string().trim().min(1).max(255),
  phone,
  email: z.string().trim().max(255).email().optional(),
  companyName: z.string().trim().min(1).max(255).optional(),
  serviceType: z.string().trim().min(1).max(80).optional(),
  origin: z.string().trim().min(1).max(255).optional(),
  destination: z.string().trim().min(1).max(255).optional(),
  weightKg: weight.optional(),
  notes: z.string().trim().max(2000).optional(),
}).superRefine((inquiry, context) => {
  if (inquiry.type === "QUOTE") {
    for (const field of ["serviceType", "origin", "destination", "weightKg"] as const) {
      if (!inquiry[field]) {
        context.addIssue({
          code: "custom",
          path: [field],
          message: `${field} is required for a quote request`,
        });
      }
    }
  }
  if (inquiry.type === "CONTACT" && !inquiry.email) {
    context.addIssue({
      code: "custom",
      path: ["email"],
      message: "Email is required for a contact request",
    });
  }
});

export type CreatePublicInquiryInput = z.infer<typeof createPublicInquiryDto>;

export const listPublicInquiriesQueryDto = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  type: z.enum(["QUOTE", "CONSULTATION", "CONTACT"]).optional(),
  search: z.string().trim().optional(),
});

export type ListPublicInquiriesQuery = z.infer<typeof listPublicInquiriesQueryDto>;
