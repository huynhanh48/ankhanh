import type {
  AvailableDriver,
  AvailableVehicle,
  ConflictTrip,
  ResourceAvailabilityState,
  ResourceMode,
} from '@/services/ankhanh/api';

/** Vietnamese wording for the reason codes the Backend returns. */
export const REASON_LABEL: Record<string, string> = {
  VEHICLE_BUSY: 'Xe đang thực hiện chuyến khác',
  DRIVER_BUSY: 'Tài xế đang thực hiện chuyến khác',
  SCHEDULE_CONFLICT: 'Lịch dự kiến chồng lấn với chuyến khác',
  RESOURCE_NOT_READY: 'Chuyến trước của tài nguyên chưa hoàn thành',
  VEHICLE_WRONG_HUB: 'Xe không ở đúng Hub chất hàng',
  VEHICLE_INACTIVE: 'Xe đang ngừng sử dụng hoặc bảo trì',
  DRIVER_INACTIVE: 'Tài xế đang ngừng hoạt động',
};

export const STATE_LABEL: Record<ResourceAvailabilityState, string> = {
  AVAILABLE: 'Khả dụng',
  WAITING: 'Chờ chuyến trước',
  BUSY: 'Đang bận',
  SCHEDULE_CONFLICT: 'Trùng lịch',
  WRONG_HUB: 'Sai Hub',
  INACTIVE: 'Ngừng hoạt động',
};

export const STATE_COLOR: Record<ResourceAvailabilityState, string> = {
  AVAILABLE: 'green',
  WAITING: 'orange',
  BUSY: 'red',
  SCHEDULE_CONFLICT: 'volcano',
  WRONG_HUB: 'gold',
  INACTIVE: 'default',
};

export const MODE_LABEL: Record<ResourceMode, string> = {
  READY: 'Chuyến sẵn sàng',
  WAITING: 'Lập chuyến chờ',
};

export type ResourceAvailability = {
  state: ResourceAvailabilityState;
  reasonCode: string | null;
  blockingTrip: ConflictTrip | null;
  conflicts: ConflictTrip[];
};

/** A resource the operator may pick right now (READY mode) or queue behind another trip. */
export const isSelectable = (availability: ResourceAvailability): boolean =>
  availability.state === 'AVAILABLE' || availability.state === 'WAITING';

/**
 * The resource still has a trip holding it (BUSY now, or WAITING for a queued plan), so a trip
 * created with it will start in the waiting state. Never computed from anything but the Backend state.
 */
export const isWaiting = (availability: ResourceAvailability): boolean =>
  availability.state === 'WAITING' || availability.state === 'BUSY';

const TRIP_STATUS_LABEL: Record<string, string> = {
  PLANNED: 'đã lập kế hoạch',
  LOADING: 'đang xếp hàng',
  DEPARTED: 'đang chạy',
  ARRIVED: 'đã đến, chờ dỡ hàng',
  CLOSED: 'đã đóng',
  CANCELLED: 'đã hủy',
};

export const tripStatusLabel = (status: string): string =>
  TRIP_STATUS_LABEL[status] ?? status;

export const formatDateTime = (value?: string | null): string =>
  value ? new Date(value).toLocaleString('vi-VN') : '—';

/**
 * "Xe đang bận: chuyến C01 (đang chạy) · dự kiến xong 30/10/2026 10:00"
 *
 * A trip that should already be finished says so, because "dự kiến xong <giờ đã qua>" hides the one
 * action that helps: confirm arrival or close that trip.
 */
export const describeConflict = (availability: {
  state: ResourceAvailabilityState;
  reasonCode: string | null;
  blockingTrip: ConflictTrip | null;
}): string | null => {
  const trip = availability.blockingTrip;
  const reason = availability.reasonCode ? REASON_LABEL[availability.reasonCode] : null;
  if (!trip) return reason;
  const head = reason ?? STATE_LABEL[availability.state];
  const when = trip.overdue
    ? `đã quá hạn hoàn thành từ ${formatDateTime(trip.window.to)}`
    : `dự kiến xong ${formatDateTime(trip.window.to)}`;
  return `${head}: chuyến ${trip.tripNumber} (${tripStatusLabel(trip.status)}) · ${when}`;
};

/** What the operator should do about a blocked resource, especially with an overdue trip. */
export const conflictActionHint = (trip?: ConflictTrip | null): string | null => {
  if (!trip) return null;
  if (trip.overdue) {
    return `Chuyến ${trip.tripNumber} đã quá hạn: hãy xác nhận chuyến đã đến kho hoặc đóng chuyến đó, hoặc đổi xe/tài xế cho chuyến này.`;
  }
  if (trip.status === 'PLANNED') {
    return `Chuyến ${trip.tripNumber} đã lập trước chuyến này: hoàn thành (hoặc dời/hủy) chuyến đó trước, hoặc đổi xe/tài xế.`;
  }
  return `Chuyến ${trip.tripNumber} đang chiếm xe/tài xế: chờ chuyến đó xong hoặc đổi xe/tài xế.`;
};

/** Label of one option in the vehicle/driver picker, including why it cannot be used. */
export const resourceOptionLabel = (
  resource: { label: string },
  availability: ResourceAvailability,
): string => {
  const suffix = describeConflict(availability) ?? STATE_LABEL[availability.state];
  if (availability.state === 'AVAILABLE') return `${resource.label} · Khả dụng`;
  return `${resource.label} · ${suffix}`;
};

export const countByState = <T extends ResourceAvailability>(
  items: T[],
): Record<ResourceAvailabilityState, number> => {
  const counts: Record<ResourceAvailabilityState, number> = {
    AVAILABLE: 0,
    WAITING: 0,
    BUSY: 0,
    SCHEDULE_CONFLICT: 0,
    WRONG_HUB: 0,
    INACTIVE: 0,
  };
  for (const item of items) counts[item.state] += 1;
  return counts;
};

export const vehicleLabel = (vehicle: AvailableVehicle): string =>
  `${vehicle.plateNumber} · tải trọng ${vehicle.maxPayloadKg} kg`;

export const driverLabel = (driver: AvailableDriver): string =>
  `${driver.fullName} (${driver.code})`;
