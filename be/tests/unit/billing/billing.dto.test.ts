import { describe, expect, it } from "vitest";
import { createFreightChargeDto, recordPaymentDto } from "../../../src/modules/billing/dtos/billing.dto.js";

describe("Billing decimal validation", () => {
  it("accepts two-decimal money strings and uppercases currency", () => {
    const charge = createFreightChargeDto.parse({ code: "FREIGHT", amount: "100000.50", currency: "vnd" });
    expect(charge.amount).toBe("100000.50");
    expect(charge.currency).toBe("VND");
  });
  it.each(["0", "-1", "10.001", "abc"])("rejects invalid money: %s", (amount) => {
    expect(() => createFreightChargeDto.parse({ code: "FREIGHT", amount })).toThrow();
    expect(() => recordPaymentDto.parse({ amount, method: "CASH" })).toThrow();
  });
});
