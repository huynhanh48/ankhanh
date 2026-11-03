import type { ShipmentStatus } from "@prisma/client";

/**
 * Shipment status rules, shared by the API and the screens.
 *
 * A shipment only moves forward along the delivery flow, and it can be cancelled until it is out for
 * delivery. The same map decides which buttons the screen may offer, so the UI never guesses which
 * transition is legal.
 */
export const SHIPMENT_STATUS_FLOW: Record<ShipmentStatus, ShipmentStatus[]> = {
  DRAFT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const allowedNextStatuses = (status: ShipmentStatus): ShipmentStatus[] =>
  SHIPMENT_STATUS_FLOW[status] ?? [];

export type ShipmentStatusRefusal = { code: string; message: string };

/**
 * Decides whether one shipment may move to the requested status.
 * `activePackages` counts the packages already loaded on a trip that has not been closed: those are
 * physically on a truck, so the shipment cannot be cancelled or delivered from a screen.
 */
export const evaluateShipmentStatusChange = (input: {
  current: ShipmentStatus;
  next: ShipmentStatus;
  activePackages: number;
}): { ok: true } | { ok: false; refusal: ShipmentStatusRefusal } => {
  if (input.current === input.next) {
    return { ok: false, refusal: { code: "SHIPMENT_STATUS_UNCHANGED", message: `Shipment is already ${input.current}` } };
  }
  if (!allowedNextStatuses(input.current).includes(input.next)) {
    const allowed = allowedNextStatuses(input.current);
    return {
      ok: false,
      refusal: {
        code: "SHIPMENT_STATUS_INVALID",
        message: allowed.length
          ? `Shipment cannot move from ${input.current} to ${input.next}`
          : `Shipment is ${input.current} and cannot change any more`,
      },
    };
  }
  if (input.activePackages) {
    return {
      ok: false,
      refusal: {
        code: "SHIPMENT_HAS_ACTIVE_PACKAGES",
        message: `${input.activePackages} package(s) of this shipment are still loaded on a trip`,
      },
    };
  }
  return { ok: true };
};
