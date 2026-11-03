import type { Package as ShipmentPackage } from '@/services/ankhanh/api';

/** Mirrors the backend planning rule: only packages received at the loading hub may be planned. */
export const PLANNABLE_PACKAGE_STATUSES = ['RECEIVED'];

export type PackagePlanningContext = {
  routeId?: string;
  /** Hub where the trip collects cargo: the boarding stop of its leg. */
  loadingHubId?: string;
};

/**
 * Why a package cannot be planned on a trip, or null when it can.
 * This is only a UI filter so the picker stays clean; the backend repeats every rule on write and
 * is the one that decides.
 */
export const packagePlanningIssue = (
  parcel: ShipmentPackage,
  trip: PackagePlanningContext,
): string | null => {
  if (parcel.currentTripId) return 'Đang nằm trên chuyến khác';
  if (
    trip.routeId &&
    parcel.assignedRouteId &&
    parcel.assignedRouteId !== trip.routeId
  ) {
    return 'Đã gán tuyến khác';
  }
  if (!PLANNABLE_PACKAGE_STATUSES.includes(parcel.status)) {
    return parcel.status === 'CREATED' || parcel.status === 'AT_HUB'
      ? 'Chưa xác nhận nhập kho'
      : 'Trạng thái không cho xếp chuyến';
  }
  if (!parcel.weightKg || Number(parcel.weightKg) <= 0) {
    return 'Chưa cân khối lượng';
  }
  if (trip.loadingHubId && parcel.currentHubId !== trip.loadingHubId) {
    return 'Không ở kho chất hàng của chuyến';
  }
  return null;
};

export const isPackagePlannable = (
  parcel: ShipmentPackage,
  trip: PackagePlanningContext,
): boolean => packagePlanningIssue(parcel, trip) === null;
