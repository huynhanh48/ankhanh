import { Prisma } from "@prisma/client";
import { packageVolumeCbm } from "../../../shared/utils/package-volume.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { TrackingRepository } from "../repositories/tracking.repository.js";

type TrackedEvent = {
  eventType: string;
  status: string;
  occurredAt: Date;
  hub: { code: string; name: string } | null;
  trip: { tripNumber: string } | null;
  metadata: unknown;
};

type TrackedPackage = {
  trackingNumber: string;
  status: string;
  updatedAt: Date;
  currentHubId: string | null;
  currentHub: { code: string; name: string } | null;
  currentTripId: string | null;
  tripPackages: Array<{
    tripId: string;
    status: string;
    trip: { tripNumber: string; status: string };
  }>;
  events: TrackedEvent[];
};

type ShipmentRecord = {
  trackingNumber: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  statusUpdates: Array<{ id: string; label: string; occurredAt: Date }>;
  packages: TrackedPackage[];
};

const isReceiptReversal = (metadata: unknown): boolean =>
  typeof metadata === "object" &&
  metadata !== null &&
  !Array.isArray(metadata) &&
  "action" in metadata &&
  metadata.action === "PACKAGE_RECEIPT_REVERSED";

const isExceptionStatus = (status: string): boolean =>
  ["LOST", "DAMAGED", "RETURNED"].includes(status);

const trackingStatusOf = (parcel: TrackedPackage): string => {
  const history = [...parcel.events].reverse();
  if (history.some((event) => event.eventType === "DELIVERED")) {
    return "DELIVERED";
  }
  const latest = parcel.events[0];
  if (isExceptionStatus(parcel.status) || (
    latest?.eventType === "EXCEPTION" && !isReceiptReversal(latest.metadata)
  )) {
    return parcel.status === "AT_HUB" || parcel.status === "RECEIVED"
      ? "EXCEPTION"
      : parcel.status;
  }

  if (parcel.currentTripId) {
    const assignment = parcel.tripPackages.find((item) => item.tripId === parcel.currentTripId);
    if (assignment?.status === "LOADED") {
      if (assignment.trip.status === "DEPARTED") return "IN_TRANSIT";
      if (assignment.trip.status === "ARRIVED") return "ARRIVED_AWAITING_UNLOAD";
      return "LOADED";
    }
    if (assignment?.status === "PLANNED") return "PLANNED";
  }
  if (parcel.currentHubId) return "AT_HUB";
  if (parcel.status === "IN_TRANSIT") return "LOCATION_UNCONFIRMED";
  if (parcel.status === "DELIVERED") return "DELIVERY_UNCONFIRMED";
  return parcel.status;
};

const packageIsException = (parcel: TrackedPackage): boolean => {
  const latest = parcel.events[0];
  return isExceptionStatus(parcel.status) ||
    (latest?.eventType === "EXCEPTION" && !isReceiptReversal(latest.metadata));
};

const publicStatusUpdates = (updates: ShipmentRecord["statusUpdates"]) =>
  updates.map(({ id, label, occurredAt }) => ({ id, label, occurredAt }));

const publicPackage = (parcel: TrackedPackage) => {
  const history = [...parcel.events].reverse();
  const status = trackingStatusOf(parcel);
  const deliveryEvent = history.find((event) => event.eventType === "DELIVERED");
  const latestLocationEvent = history.slice().reverse().find((event) => event.hub);
  const currentTripAssignment = parcel.currentTripId
    ? parcel.tripPackages.find((item) => item.tripId === parcel.currentTripId)
    : undefined;
  const isOnCurrentTrip = currentTripAssignment?.status === "LOADED";

  return {
    trackingNumber: parcel.trackingNumber,
    status,
    updatedAt: parcel.updatedAt.toISOString(),
    currentHub: parcel.currentHub,
    currentTrip: isOnCurrentTrip
      ? {
          tripNumber: currentTripAssignment.trip.tripNumber,
          status: currentTripAssignment.trip.status,
        }
      : null,
    lastConfirmedLocation: deliveryEvent
      ? {
          label: "Đã giao cho người nhận",
          hub: null,
          occurredAt: deliveryEvent.occurredAt.toISOString(),
        }
      : latestLocationEvent
        ? {
            label: latestLocationEvent.hub!.name,
            hub: latestLocationEvent.hub,
            occurredAt: latestLocationEvent.occurredAt.toISOString(),
          }
        : parcel.currentHub
          ? {
              label: parcel.currentHub.name,
              hub: parcel.currentHub,
              occurredAt: parcel.updatedAt.toISOString(),
            }
          : null,
    hasException: packageIsException(parcel),
    timeline: history.map((event) => ({
      eventType: event.eventType,
      status: event.status,
      occurredAt: event.occurredAt.toISOString(),
      hub: event.hub,
      tripNumber: event.trip?.tripNumber ?? null,
    })),
  };
};

const summarizePackages = (packages: TrackedPackage[]) => {
  const items = packages.map(publicPackage);
  const packageStatusCounts = items.reduce<Record<string, number>>((counts, parcel) => {
    counts[parcel.status] = (counts[parcel.status] ?? 0) + 1;
    return counts;
  }, {});
  const deliveredCount = items.filter((parcel) => parcel.status === "DELIVERED").length;
  const inTransitCount = items.filter((parcel) => parcel.status === "IN_TRANSIT").length;
  const atHubCount = packages.filter((parcel) =>
    Boolean(parcel.currentHubId) && trackingStatusOf(parcel) !== "DELIVERED",
  ).length;
  const exceptionCount = items.filter((parcel) => parcel.hasException).length;
  const currentHubIds = new Set(
    packages.flatMap((parcel) =>
      parcel.currentHubId && trackingStatusOf(parcel) !== "DELIVERED"
        ? [parcel.currentHubId]
        : [],
    ),
  );
  const currentTripIds = new Set(
    packages.flatMap((parcel) => {
      if (!parcel.currentTripId) return [];
      const assignment = parcel.tripPackages.find((item) => item.tripId === parcel.currentTripId);
      return assignment?.status === "LOADED" ? [parcel.currentTripId] : [];
    }),
  );
  const packageStatuses = new Set(items.map((parcel) => parcel.status));
  const hasMixedLocations =
    currentHubIds.size > 1 ||
    currentTripIds.size > 1 ||
    (currentHubIds.size > 0 && currentTripIds.size > 0) ||
    (inTransitCount > 0 && atHubCount > 0);

  let status = "AWAITING_PACKAGES";
  if (items.length) {
    if (deliveredCount === items.length) status = "DELIVERED";
    else if (deliveredCount > 0) status = "PARTIALLY_DELIVERED";
    else if (packageStatuses.size > 1 || hasMixedLocations) status = "MIXED";
    else if (exceptionCount > 0) status = "EXCEPTION";
    else status = items[0]?.status ?? "AWAITING_PACKAGES";
  }

  return {
    status,
    packageCount: items.length,
    inTransitCount,
    atHubCount,
    deliveredCount,
    exceptionCount,
    hasMixedLocations,
    hasMultipleTrips: currentTripIds.size > 1,
    packageStatusCounts,
    packages: items,
  };
};

export class TrackingService {
  constructor(private readonly repository: TrackingRepository) {}

  async getStatus(trackingNumber: string) {
    const shipment = await this.repository.findShipment(trackingNumber);
    if (shipment) {
      const summary = summarizePackages(shipment.packages);
      return {
        type: "SHIPMENT" as const,
        trackingNumber: shipment.trackingNumber,
        createdAt: shipment.createdAt,
        updatedAt: shipment.updatedAt,
        statusUpdates: publicStatusUpdates(shipment.statusUpdates),
        ...summary,
        cargoDetails: {
          packageCount: shipment.packages.length,
          volumeCbm: shipment.packages.every((item) => packageVolumeCbm(item) !== null)
            ? shipment.packages.reduce((sum, item) => sum.add(packageVolumeCbm(item)!), new Prisma.Decimal(0)).toString() : null,
        },
      };
    }

    const parcel = await this.repository.findPackage(trackingNumber);
    if (parcel) {
      const shipment = await this.repository.findShipment(parcel.shipment.trackingNumber);
      const shipmentSummary = shipment ? summarizePackages(shipment.packages) : null;
      const tracked = publicPackage(parcel);
      return {
        type: "PACKAGE" as const,
        trackingNumber: parcel.trackingNumber,
        status: tracked.status,
        cargoDetails: { packageCount: 1, volumeCbm: packageVolumeCbm(parcel)?.toString() ?? null },
        createdAt: parcel.createdAt,
        updatedAt: parcel.updatedAt,
        currentHub: tracked.currentHub,
        currentTrip: tracked.currentTrip,
        lastConfirmedLocation: tracked.lastConfirmedLocation,
        hasException: tracked.hasException,
        shipment: shipment
          ? {
              trackingNumber: shipment.trackingNumber,
              status: shipmentSummary!.status,
              packageCount: shipmentSummary!.packageCount,
              inTransitCount: shipmentSummary!.inTransitCount,
              atHubCount: shipmentSummary!.atHubCount,
              deliveredCount: shipmentSummary!.deliveredCount,
              exceptionCount: shipmentSummary!.exceptionCount,
              hasMixedLocations: shipmentSummary!.hasMixedLocations,
              hasMultipleTrips: shipmentSummary!.hasMultipleTrips,
              statusUpdates: publicStatusUpdates(shipment.statusUpdates),
            }
          : null,
        timeline: tracked.timeline,
      };
    }

    throw new AppError("Tracking number not found", 404, "TRACKING_NOT_FOUND");
  }

  async ensureExists(trackingNumber: string): Promise<void> {
    const [shipment, parcel] = await Promise.all([
      this.repository.findShipmentByTrackingNumber(trackingNumber),
      this.repository.findPackageByTrackingNumber(trackingNumber),
    ]);
    if (!shipment && !parcel) throw new AppError("Tracking number not found", 404, "TRACKING_NOT_FOUND");
  }

  async shipmentTrackingNumber(id: string): Promise<string> {
    const shipment = await this.repository.findShipmentTrackingNumber(id);
    if (!shipment) throw new AppError("Shipment not found", 404, "NOT_FOUND");
    return shipment.trackingNumber;
  }
  async packageTrackingNumber(id: string): Promise<string> {
    const parcel = await this.repository.findPackageTrackingNumber(id);
    if (!parcel) throw new AppError("Package not found", 404, "NOT_FOUND");
    return parcel.trackingNumber;
  }
}
