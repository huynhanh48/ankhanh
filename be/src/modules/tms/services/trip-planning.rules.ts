import type { PackageStatus, Prisma } from "@prisma/client";

/** A package is plannable only after the current hub has recorded its receipt. */
export const PLANNABLE_PACKAGE_STATUSES: PackageStatus[] = ["RECEIVED"];

/**
 * Hub where a trip collects cargo.
 * A trip runs one leg of its route: the boarding stop can be the route origin or an intermediate
 * stop, and `trip.originHubId` is that stop (createTrip requires it to come before the destination
 * stop). Packages must physically be at this hub, so every planning check uses the leg hub instead
 * of assuming the route's first stop.
 */
export const loadingHubOfTrip = (trip: { originHubId: string }): string => trip.originHubId;

export type PackagePlanningFacts = {
  id: string;
  trackingNumber: string;
  currentHubId: string | null;
  currentTripId: string | null;
  assignedRouteId: string | null;
  status: PackageStatus;
  weightKg: Prisma.Decimal | null;
  receivedAtLoadingHub: boolean;
  shipmentStatus?: string;
  /** Other planned/loaded trips that already reference this package. */
  otherTripIds: string[];
};

export type PackagePlanningIssue = {
  packageId: string;
  trackingNumber: string;
  code: string;
  message: string;
};

/**
 * Single source of truth for "may this package be planned on this trip".
 * Returned issues are reported together so a batch add fails as a whole and names every bad package.
 */
export const evaluatePackagePlanning = (
  parcel: PackagePlanningFacts,
  trip: { routeId: string; originHubId: string },
): PackagePlanningIssue | null => {
  const fail = (code: string, message: string): PackagePlanningIssue => ({
    packageId: parcel.id,
    trackingNumber: parcel.trackingNumber,
    code,
    message,
  });

  if (parcel.assignedRouteId && parcel.assignedRouteId !== trip.routeId) {
    return fail("PACKAGE_ROUTE_MISMATCH", "Package is assigned to a different route");
  }
  if (parcel.otherTripIds.length) {
    return fail("PACKAGE_ALREADY_ASSIGNED", "Package is already assigned to an active trip");
  }
  if (parcel.currentTripId) {
    return fail(
      parcel.status === "IN_TRANSIT" ? "PACKAGE_ALREADY_LOADED" : "PACKAGE_ALREADY_ASSIGNED",
      "Package is already assigned to an active trip",
    );
  }
  if (!parcel.weightKg || !parcel.weightKg.greaterThan(0)) {
    return fail("PACKAGE_WEIGHT_REQUIRED", "Package weight must be measured before trip planning");
  }
  if (parcel.currentHubId !== loadingHubOfTrip(trip)) {
    return fail(
      "PACKAGE_NOT_AT_ORIGIN_HUB",
      parcel.currentHubId
        ? "Package is at another hub than the trip loading hub"
        : "Package is not stored at the trip loading hub",
    );
  }
  if (parcel.status === "CREATED" || parcel.status === "AT_HUB") {
    return fail("PACKAGE_NOT_RECEIVED", "Package must be received at the trip loading hub before planning");
  }
  if (
    !PLANNABLE_PACKAGE_STATUSES.includes(parcel.status) ||
    parcel.shipmentStatus === "DELIVERED" ||
    parcel.shipmentStatus === "CANCELLED"
  ) {
    return fail("PACKAGE_NOT_AVAILABLE", "Package status does not allow trip planning");
  }
  if (!parcel.receivedAtLoadingHub) {
    return fail("PACKAGE_NOT_RECEIVED", "Package must be received at the trip loading hub before planning");
  }
  return null;
};
