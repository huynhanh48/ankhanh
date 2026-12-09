import { describe, expect, it } from "vitest";
import { createPublicInquiryDto } from "../../../src/modules/public-inquiries/dtos/public-inquiry.dto.js";
const input = { type: "QUOTE", contactName: "An", phone: "0912345678", serviceType: "STANDARD_ROAD", origin: "Hà Nội, Việt Nam", destination: "Lyndhurst Terrace, Hong Kong" };
describe("quote cargo validation", () => {
  it("accepts international volume-only quotes without inventing weight", () => {
    const result = createPublicInquiryDto.parse({ ...input, volumeCbm: "0.000001", packageCount: 3 });
    expect(result.weightKg).toBeUndefined();
    expect(result.volumeCbm).toBe("0.000001");
    expect(result.destination).toBe(input.destination);
  });
  it("preserves existing weight-only requests", () => {
    expect(createPublicInquiryDto.safeParse({ ...input, weightKg: "100.125" }).success).toBe(true);
  });
  it.each([{}, { volumeCbm: "0" }, { volumeCbm: "-1" }, { volumeCbm: "1.1234567" }, { volumeCbm: "2", packageCount: 1.5 }, { volumeCbm: "2", packageCount: 0 }, { volumeCbm: "2", notes: "a".repeat(2000) }])("rejects invalid cargo %j", (cargo) => {
    expect(createPublicInquiryDto.safeParse({ ...input, ...cargo }).success).toBe(false);
  });
});
