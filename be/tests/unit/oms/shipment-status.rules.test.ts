import { describe, expect, it } from "vitest";
import { allowedNextStatuses, evaluateShipmentStatusChange } from "../../../src/modules/oms/services/shipment-status.rules.js";

describe("shipment status flow", () => {
  it("walks the delivery flow forward", () => {
    expect(allowedNextStatuses("DRAFT")).toEqual(["CONFIRMED", "CANCELLED"]);
    expect(allowedNextStatuses("CONFIRMED")).toEqual(["PICKED_UP", "CANCELLED"]);
    expect(allowedNextStatuses("PICKED_UP")).toEqual(["IN_TRANSIT", "CANCELLED"]);
    expect(allowedNextStatuses("IN_TRANSIT")).toEqual(["DELIVERED", "CANCELLED"]);
    // Final states offer nothing, so the screen shows no action.
    expect(allowedNextStatuses("DELIVERED")).toEqual([]);
    expect(allowedNextStatuses("CANCELLED")).toEqual([]);
  });

  it("accepts the next step and refuses a jump", () => {
    expect(evaluateShipmentStatusChange({ current: "DRAFT", next: "CONFIRMED", activePackages: 0 })).toEqual({ ok: true });
    expect(evaluateShipmentStatusChange({ current: "DRAFT", next: "DELIVERED", activePackages: 0 }))
      .toMatchObject({ ok: false, refusal: { code: "SHIPMENT_STATUS_INVALID" } });
    expect(evaluateShipmentStatusChange({ current: "DELIVERED", next: "CONFIRMED", activePackages: 0 }))
      .toMatchObject({ ok: false, refusal: { code: "SHIPMENT_STATUS_INVALID" } });
    expect(evaluateShipmentStatusChange({ current: "CONFIRMED", next: "CONFIRMED", activePackages: 0 }))
      .toMatchObject({ ok: false, refusal: { code: "SHIPMENT_STATUS_UNCHANGED" } });
  });

  it("refuses a move while packages are on a trip", () => {
    expect(evaluateShipmentStatusChange({ current: "CONFIRMED", next: "CANCELLED", activePackages: 2 }))
      .toMatchObject({ ok: false, refusal: { code: "SHIPMENT_HAS_ACTIVE_PACKAGES" } });
  });
});
