import { AppError } from "../../shared/errors/app-error.js";

export class TmsDomainError extends Error {
  constructor(
    public readonly domainCode: string,
    message: string,
    /** Extra machine-readable context, e.g. the package ids rejected by a batch plan change. */
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "TmsDomainError";
  }
}

const STATUS: Record<string, { status: number; code: string; message: string }> = {
  ROUTE_NOT_FOUND: { status: 404, code: "NOT_FOUND", message: "Active route not found" },
  ROUTE_EXISTS: { status: 409, code: "ROUTE_EXISTS", message: "Route code already exists" },
  ROUTE_IN_USE: { status: 409, code: "ROUTE_IN_USE", message: "Route stops cannot change after the route is used by a trip" },
  ROUTE_STOP_INVALID: { status: 400, code: "ROUTE_STOP_INVALID", message: "Route stops must start at the origin and end at the destination in increasing order" },
  VEHICLE_NOT_FOUND: { status: 404, code: "VEHICLE_NOT_FOUND", message: "Active vehicle not found" },
  DRIVER_NOT_FOUND: { status: 404, code: "DRIVER_NOT_FOUND", message: "Active driver not found" },
  TRIP_NOT_FOUND: { status: 404, code: "NOT_FOUND", message: "Trip not found" },
  HUB_NOT_FOUND: { status: 404, code: "NOT_FOUND", message: "Active hub not found" },
  TRIP_NOT_EDITABLE: { status: 409, code: "TRIP_NOT_EDITABLE", message: "Trip can only be edited while it is PLANNED" },
  TRIP_PLAN_PERMISSION_REQUIRED: { status: 403, code: "FORBIDDEN", message: "Trip plan permission is required to change its packages" },
  TRIP_NOT_PLANNED: { status: 409, code: "TRIP_NOT_PLANNED", message: "Trip must be PLANNED before loading starts" },
  TRIP_NOT_LOADING: { status: 409, code: "TRIP_NOT_LOADING", message: "Trip must be LOADING to scan packages" },
  TRIP_NOT_DEPARTED: { status: 409, code: "TRIP_NOT_DEPARTED", message: "Trip must be DEPARTED to arrive" },
  TRIP_NOT_ARRIVED: { status: 409, code: "TRIP_NOT_ARRIVED", message: "Trip must be ARRIVED to unload" },
  UNLOADING_NOT_STARTED: { status: 409, code: "UNLOADING_NOT_STARTED", message: "Unloading session has not started" },
  PACKAGE_ALREADY_UNLOADED: { status: 409, code: "PACKAGE_ALREADY_UNLOADED", message: "Package has already been unloaded" },
  PACKAGE_NOT_IN_MANIFEST: { status: 409, code: "PACKAGE_NOT_IN_MANIFEST", message: "Package is not in the trip manifest" },
  MANIFEST_REQUIRED: { status: 409, code: "MANIFEST_REQUIRED", message: "A dispatched manifest is required" },
  PACKAGE_LOCATION_CONFLICT: { status: 409, code: "PACKAGE_LOCATION_CONFLICT", message: "Package location conflicts with the unloading trip" },
  WAREHOUSE_LOCATION_INVALID: { status: 400, code: "WAREHOUSE_LOCATION_INVALID", message: "Warehouse location does not belong to the destination hub" },
  HUB_ACCESS_DENIED: { status: 403, code: "HUB_ACCESS_DENIED", message: "Active hub access is required at the relevant trip hub" },
  PACKAGE_NOT_PLANNED: { status: 409, code: "PACKAGE_NOT_PLANNED", message: "Package is not in this trip plan" },
  PACKAGE_ON_OTHER_TRIP: { status: 409, code: "PACKAGE_ON_OTHER_TRIP", message: "Package is already on another active trip" },
  PACKAGE_NOT_AT_ORIGIN_HUB: { status: 409, code: "PACKAGE_NOT_AT_ORIGIN_HUB", message: "Package is not at the trip loading hub" },
  PACKAGE_NOT_RECEIVED: { status: 409, code: "PACKAGE_NOT_RECEIVED", message: "Package must be received at the trip loading hub before planning or loading" },
  PACKAGE_NOT_AVAILABLE: { status: 409, code: "PACKAGE_NOT_AVAILABLE", message: "Package status does not allow loading" },
  PACKAGE_NOT_FOUND: { status: 404, code: "PACKAGE_NOT_FOUND", message: "One or more packages were not found" },
  PACKAGE_ROUTE_MISMATCH: { status: 409, code: "PACKAGE_ROUTE_MISMATCH", message: "Package is assigned to a different route" },
  PACKAGE_WEIGHT_REQUIRED: { status: 409, code: "PACKAGE_WEIGHT_REQUIRED", message: "Package weight must be measured before trip planning" },
  PACKAGE_ALREADY_ASSIGNED: { status: 409, code: "PACKAGE_ALREADY_ASSIGNED", message: "Package is already planned on an active trip" },
  PACKAGE_NOT_ON_TRIP: { status: 404, code: "PACKAGE_NOT_ON_TRIP", message: "Package is not part of this trip plan" },
  PACKAGE_ALREADY_LOADED: { status: 409, code: "PACKAGE_ALREADY_LOADED", message: "Package has already been loaded" },
  VEHICLE_REQUIRED: { status: 409, code: "VEHICLE_REQUIRED", message: "Trip requires a vehicle before planning packages" },
  VEHICLE_OVERLOAD: { status: 409, code: "VEHICLE_OVERLOAD", message: "Loading this package would exceed the vehicle payload" },
  TRIP_NOT_ACTIVE: { status: 409, code: "TRIP_NOT_ACTIVE", message: "Trip is not active, so it cannot receive positions" },
  POSITION_SHARING_INACTIVE: { status: 409, code: "POSITION_SHARING_INACTIVE", message: "Driver position sharing is not active for this trip" },
  INVALID_COORDINATES: { status: 400, code: "INVALID_COORDINATES", message: "Position coordinates are outside the valid range" },
  INVALID_RECORDED_AT: { status: 400, code: "INVALID_RECORDED_AT", message: "Position timestamp is invalid" },
  POSITION_CLOCK_SKEW: { status: 409, code: "POSITION_CLOCK_SKEW", message: "Position timestamp is ahead of the server clock" },
  POSITION_STALE: { status: 409, code: "POSITION_STALE", message: "Position timestamp is too old to be useful" },
  POSITION_OUT_OF_ORDER: { status: 409, code: "POSITION_OUT_OF_ORDER", message: "Position is older than the last accepted one" },
  DRIVER_NOT_ASSIGNED: { status: 403, code: "DRIVER_NOT_ASSIGNED", message: "Only the assigned driver of this trip can share its position" },
  TRIP_NOT_ARCHIVABLE: { status: 409, code: "TRIP_NOT_ARCHIVABLE", message: "Only finished trips (CLOSED or CANCELLED) can be archived" },
  TRIP_NOT_CANCELLABLE: { status: 409, code: "TRIP_NOT_CANCELLABLE", message: "Trip can only be cancelled before departure" },
  TRIP_HAS_LOADED_PACKAGES: { status: 409, code: "TRIP_HAS_LOADED_PACKAGES", message: "Packages are already loaded: unload or depart the trip instead of cancelling it" },
  TRIP_HAS_CONFIRMED_MANIFEST: { status: 409, code: "TRIP_HAS_CONFIRMED_MANIFEST", message: "A sealed or dispatched manifest blocks cancellation" },
  VEHICLE_BUSY: { status: 409, code: "VEHICLE_BUSY", message: "Vehicle is already committed to another active trip" },
  DRIVER_BUSY: { status: 409, code: "DRIVER_BUSY", message: "Driver is already committed to another active trip" },
  SCHEDULE_CONFLICT: { status: 409, code: "SCHEDULE_CONFLICT", message: "The planned window overlaps another trip of the same vehicle or driver" },
  RESOURCE_NOT_READY: { status: 409, code: "RESOURCE_NOT_READY", message: "The previous trip of this vehicle or driver is not finished" },
  VEHICLE_WRONG_HUB: { status: 409, code: "VEHICLE_WRONG_HUB", message: "Vehicle is not at the loading hub" },
  VEHICLE_INACTIVE: { status: 409, code: "VEHICLE_INACTIVE", message: "Vehicle is inactive and cannot be assigned" },
  DRIVER_INACTIVE: { status: 409, code: "DRIVER_INACTIVE", message: "Driver is inactive and cannot be assigned" },
  ROUTING_UNAVAILABLE: { status: 502, code: "ROUTING_UNAVAILABLE", message: "The road routing service did not return a route for this trip" },
  DRIVER_PROFILE_MISSING: { status: 403, code: "DRIVER_PROFILE_MISSING", message: "This account is not linked to a driver profile" },
};

const RESOURCE_LABEL: Record<string, string> = {
  VEHICLE_BUSY: "Xe đang thực hiện chuyến khác",
  DRIVER_BUSY: "Tài xế đang thực hiện chuyến khác",
  SCHEDULE_CONFLICT: "Lịch dự kiến chồng lấn với chuyến khác",
  RESOURCE_NOT_READY: "Chuyến trước của tài nguyên chưa hoàn thành",
  VEHICLE_WRONG_HUB: "Xe không ở đúng Hub chất hàng",
  VEHICLE_INACTIVE: "Xe đang ngừng sử dụng hoặc bảo trì",
  DRIVER_INACTIVE: "Tài xế đang ngừng hoạt động",
};

/**
 * Refusal of an assignment, carrying the trip that owns the resource.
 * The conflict summary is part of the error because every caller of these endpoints already holds
 * trip.read/trip.plan; it is what lets the dispatcher see "Xe đang chạy C01" instead of a bare code.
 */
export const resourceRefusal = (
  code: string | null,
  vehicle: { state: string; blockingTrip: unknown; conflicts: unknown; currentHubId: string | null },
  driver: { state: string; blockingTrip: unknown; conflicts: unknown },
  plateNumber: string,
  driverName: string,
): TmsDomainError => {
  const resolved = code ?? "RESOURCE_NOT_READY";
  const blockingTrip = (resolved.startsWith("DRIVER") ? driver.blockingTrip : vehicle.blockingTrip) as
    | { tripNumber?: string }
    | null;
  const tripNumber = blockingTrip?.tripNumber ? ` (chuyến ${blockingTrip.tripNumber})` : "";
  const subject = resolved.startsWith("DRIVER") ? `Tài xế ${driverName}` : `Xe ${plateNumber}`;
  const message = `${RESOURCE_LABEL[resolved] ?? "Tài nguyên không khả dụng"}: ${subject}${tripNumber}`;
  return new TmsDomainError(resolved, message, {
    resource: resolved.startsWith("DRIVER") ? "DRIVER" : "VEHICLE",
    conflictTrip: blockingTrip,
    conflicts: resolved.startsWith("DRIVER") ? driver.conflicts : vehicle.conflicts,
    currentHubId: vehicle.currentHubId,
  });
};

export const tmsError = (domainCode: string, details?: unknown): AppError => {
  const mapped = STATUS[domainCode] ?? { status: 500, code: "INTERNAL_ERROR", message: "Trip planning failed" };
  return new AppError(mapped.message, mapped.status, mapped.code, details);
};

export const mapTmsError = (error: unknown): never => {
  if (error instanceof TmsDomainError) throw tmsError(error.domainCode, error.details);
  throw error;
};
