import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  evaluatePackagePlanning,
  loadingHubOfTrip,
  PLANNABLE_PACKAGE_STATUSES,
  type PackagePlanningFacts,
} from "../../../src/modules/tms/services/trip-planning.rules.js";

const hubA = "hub-a";
const hubB = "hub-b";
const trip = { routeId: "route-1", originHubId: hubA };

const parcel = (overrides: Partial<PackagePlanningFacts> = {}): PackagePlanningFacts => ({
  id: "package-1",
  trackingNumber: "PKG-1",
  currentHubId: hubA,
  currentTripId: null,
  assignedRouteId: null,
  status: "RECEIVED",
  weightKg: new Prisma.Decimal(5),
  receivedAtLoadingHub: true,
  shipmentStatus: "CONFIRMED",
  otherTripIds: [],
  ...overrides,
});

describe("evaluatePackagePlanning", () => {
  it("accepts a weighed package stored at the trip loading hub", () => {
    expect(evaluatePackagePlanning(parcel(), trip)).toBeNull();
  });

  it("rejects a package that sits at another hub", () => {
    expect(evaluatePackagePlanning(parcel({ currentHubId: hubB }), trip)).toMatchObject({
      packageId: "package-1",
      trackingNumber: "PKG-1",
      code: "PACKAGE_NOT_AT_ORIGIN_HUB",
    });
  });

  it("rejects a package without a hub at all", () => {
    expect(evaluatePackagePlanning(parcel({ currentHubId: null }), trip)).toMatchObject({
      code: "PACKAGE_NOT_AT_ORIGIN_HUB",
    });
  });

  it("rejects a package assigned to a different route", () => {
    expect(evaluatePackagePlanning(parcel({ assignedRouteId: "route-2" }), trip)).toMatchObject({
      code: "PACKAGE_ROUTE_MISMATCH",
    });
  });

  it("accepts a package already assigned to the same route", () => {
    expect(evaluatePackagePlanning(parcel({ assignedRouteId: "route-1" }), trip)).toBeNull();
  });

  it("rejects a package planned on another active trip", () => {
    expect(evaluatePackagePlanning(parcel({ otherTripIds: ["trip-9"] }), trip)).toMatchObject({
      code: "PACKAGE_ALREADY_ASSIGNED",
    });
  });

  it("rejects a package that is already moving on another trip", () => {
    expect(evaluatePackagePlanning(parcel({ currentTripId: "trip-9" }), trip)).toMatchObject({
      code: "PACKAGE_ALREADY_ASSIGNED",
    });
  });

  it("rejects a package whose status does not allow planning", () => {
    for (const status of ["IN_TRANSIT", "DELIVERED", "DAMAGED", "LOST", "CANCELLED"] as const) {
      expect(evaluatePackagePlanning(parcel({ status }), trip)).toMatchObject({
        code: "PACKAGE_NOT_AVAILABLE",
      });
    }
  });

  it.each(["CREATED", "AT_HUB"] as const)(
    "rejects %s packages until warehouse receipt is confirmed",
    (status) => {
      expect(evaluatePackagePlanning(parcel({ status }), trip)).toMatchObject({
        code: "PACKAGE_NOT_RECEIVED",
      });
    },
  );

  it("rejects a package without a receipt event at the loading hub", () => {
    expect(evaluatePackagePlanning(parcel({ receivedAtLoadingHub: false }), trip)).toMatchObject({
      code: "PACKAGE_NOT_RECEIVED",
    });
  });

  it("accepts every plannable status", () => {
    for (const status of PLANNABLE_PACKAGE_STATUSES) {
      expect(evaluatePackagePlanning(parcel({ status }), trip)).toBeNull();
    }
  });

  it("rejects a package without a measured weight", () => {
    expect(evaluatePackagePlanning(parcel({ weightKg: null }), trip)).toMatchObject({
      code: "PACKAGE_WEIGHT_REQUIRED",
    });
  });

  it("rejects a zero weight", () => {
    expect(evaluatePackagePlanning(parcel({ weightKg: new Prisma.Decimal(0) }), trip)).toMatchObject({
      code: "PACKAGE_WEIGHT_REQUIRED",
    });
  });

  it("uses the leg boarding hub, not the first hub of the route", () => {
    const legStartingMidRoute = { routeId: "route-1", originHubId: hubB };
    expect(loadingHubOfTrip(legStartingMidRoute)).toBe(hubB);
    expect(evaluatePackagePlanning(parcel({ currentHubId: hubB }), legStartingMidRoute)).toBeNull();
    expect(evaluatePackagePlanning(parcel({ currentHubId: hubA }), legStartingMidRoute)).toMatchObject({
      code: "PACKAGE_NOT_AT_ORIGIN_HUB",
    });
  });
});
