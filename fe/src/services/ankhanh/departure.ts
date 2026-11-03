import type { DepartureBlockingIssue } from '@/services/ankhanh/api';

/** Vietnamese wording for every departure blocker the backend can report. */
const BLOCKING_LABELS: Record<string, string> = {
  TRIP_NOT_LOADING: 'Chuyến phải đang ở trạng thái LOADING mới xuất bến được.',
  HUB_ACCESS_DENIED: 'Bạn không có quyền truy cập kho đi của chuyến.',
  VEHICLE_NOT_FOUND: 'Chuyến chưa có phương tiện đang hoạt động.',
  DRIVER_NOT_FOUND: 'Chuyến chưa có tài xế đang hoạt động.',
  TRIP_HAS_NO_LOADED_PACKAGES: 'Chưa có kiện nào được chất lên xe.',
  PACKAGE_WEIGHT_REQUIRED: 'Có kiện đã chất nhưng chưa được cân khối lượng.',
  PACKAGE_LOCATION_CONFLICT: 'Có kiện đang ở sai vị trí so với chuyến.',
  VEHICLE_OVERLOAD: 'Tổng khối lượng đã chất vượt tải trọng của xe.',
  MISSING_PACKAGES_APPROVAL_REQUIRED:
    'Chất thiếu kiện so với kế hoạch: cần phê duyệt xuất thiếu trước khi xuất bến.',
  APPROVAL_STALE:
    'Phê duyệt xuất thiếu không còn đúng với danh sách kiện đã chất hiện tại.',
  MANIFEST_REQUIRED: 'Chưa có manifest đã chốt cho chuyến.',
  MANIFEST_NOT_CONFIRMED: 'Manifest còn ở trạng thái nháp, cần chốt trước khi xuất bến.',
  MANIFEST_PACKAGE_MISMATCH: 'Manifest không khớp với danh sách kiện đã chất.',
};

export const describeDepartureBlocker = (issue: DepartureBlockingIssue): string =>
  BLOCKING_LABELS[issue.code] ?? issue.message;

export const describeDepartureBlockers = (issues: DepartureBlockingIssue[]): string =>
  issues.map(describeDepartureBlocker).join(' · ');
