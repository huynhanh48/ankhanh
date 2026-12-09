import { request } from '@umijs/max';

export type Permission = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
};

export type Role = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  permissions?: Permission[];
};

export type CurrentUser = {
  id: string;
  email: string;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DISABLED';
  roles: Role[];
  permissions: Permission[];
};

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  status: CurrentUser['status'];
  roles: Array<{ role: Pick<Role, 'id' | 'code' | 'name'> }>;
  hubAccess: UserHubAccess[];
};

export type UserHubAccess = {
  userId: string;
  hubId: string;
  isActive: boolean;
  grantedAt: string;
  hub: Pick<Hub, 'id' | 'code' | 'name'>;
};

export type CustomerInput = {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  addressLine?: string;
  provinceCode?: string;
  wardCode?: string;
  taxCode?: string;
};

export type Customer = CustomerInput & { id: string; code: string };

export type ShipmentStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CANCELLED';

export type Shipment = {
  id: string;
  trackingNumber: string;
  qrCodeUrl?: string;
  trackingUrl?: string;
  status: string;
  /** Transitions the Backend would accept next; empty once the shipment is final. */
  allowedNextStatuses?: string[];
  originAddress: string;
  destinationAddress: string;
  declaredValue: string;
  notes?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  sender: Customer;
  recipient: Customer;
  packages: Package[];
};

export type ShipmentStatusUpdate = {
  id: string;
  shipmentId: string;
  label: string;
  description?: string | null;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
};

export type PublicShipmentStatusUpdate = Pick<
  ShipmentStatusUpdate,
  'id' | 'label' | 'description' | 'occurredAt'
>;

export type Package = {
  id: string;
  shipmentId: string;
  trackingNumber: string;
  qrCodeUrl?: string;
  trackingUrl?: string;
  status: string;
  weightKg?: string | null;
  lengthCm?: string | null;
  widthCm?: string | null;
  heightCm?: string | null;
  volumeCbm?: string | null;
  effectiveVolumeCbm?: string | null;
  description?: string | null;
  currentHubId?: string | null;
  currentHub?: Hub | null;
  currentTripId?: string | null;
  assignedRouteId?: string | null;
  tripPackages?: Array<{ tripId: string; status: string }>;
  events?: Array<Pick<PackageEvent, 'id' | 'eventType' | 'hubId' | 'tripId'>>;
  expectedHub?: Pick<Hub, 'id' | 'code' | 'name'> | null;
  createdAt: string;
  deletedAt?: string | null;
  shipment?: { id: string; trackingNumber: string };
  locations?: Array<{
    warehouseLocation: { id: string; code: string; name?: string | null };
  }>;
};

export type PackageEvent = {
  id: string;
  eventType: string;
  status: string;
  occurredAt: string;
  hubId?: string | null;
  tripId?: string | null;
  note?: string | null;
};

export type PublicTrackingStatus = {
  type: 'SHIPMENT' | 'PACKAGE';
  trackingNumber: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  packageCount?: number;
  packageStatusCounts?: Record<string, number>;
  inTransitCount?: number;
  atHubCount?: number;
  deliveredCount?: number;
  exceptionCount?: number;
  hasMixedLocations?: boolean;
  hasMultipleTrips?: boolean;
  packages?: PublicTrackedPackage[];
  currentHub?: { code: string; name: string } | null;
  currentTrip?: { tripNumber: string; status: string } | null;
  lastConfirmedLocation?: {
    label: string;
    hub: { code: string; name: string } | null;
    occurredAt: string;
  } | null;
  hasException?: boolean;
  shipment?: {
    trackingNumber: string;
    status: string;
    packageCount?: number;
    inTransitCount?: number;
    atHubCount?: number;
    deliveredCount?: number;
    exceptionCount?: number;
    hasMixedLocations?: boolean;
    hasMultipleTrips?: boolean;
    statusUpdates?: PublicShipmentStatusUpdate[];
  } | null;
  statusUpdates?: PublicShipmentStatusUpdate[];
  timeline?: PublicTrackingEvent[];
};

export type PublicTrackedPackage = {
  trackingNumber: string;
  status: string;
  updatedAt: string;
  currentHub: { code: string; name: string } | null;
  currentTrip: { tripNumber: string; status: string } | null;
  lastConfirmedLocation: {
    label: string;
    hub: { code: string; name: string } | null;
    occurredAt: string;
  } | null;
  hasException: boolean;
  timeline: PublicTrackingEvent[];
};

export type PublicTrackingEvent = {
  eventType: string;
  status: string;
  occurredAt: string;
  hub: { code: string; name: string } | null;
  tripNumber: string | null;
};

export type Hub = {
  id: string;
  code: string;
  name: string;
  address: string;
  province?: string | null;
  /** Decimal coordinates as strings; null means the hub has no map position yet. */
  latitude?: string | null;
  longitude?: string | null;
  isActive: boolean;
};

/** True only when the backend stored both halves of the position. */
export const hubHasCoordinates = (
  hub: Pick<Hub, 'latitude' | 'longitude'>,
): boolean => Boolean(hub.latitude && hub.longitude);

export type WarehouseLocation = {
  id: string;
  hubId: string;
  code: string;
  name?: string | null;
  isActive: boolean;
};

export type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

/** COMPANY = xe công ty, EXTERNAL = xe ngoài (thuê ngoài). */
export type VehicleOwnership = 'COMPANY' | 'EXTERNAL';

export type Vehicle = {
  id: string;
  plateNumber: string;
  type: string;
  ownership: VehicleOwnership;
  maxPayloadKg: string;
  isActive: boolean;
  /** Hub the truck is parked at now; must be an active hub, null when unknown. */
  currentHubId?: string | null;
};

export const VEHICLE_OWNERSHIP_LABEL: Record<VehicleOwnership, string> = {
  COMPANY: 'Xe công ty',
  EXTERNAL: 'Xe ngoài',
};

/** Login account a driver uses on the mobile pages, when one is linked. */
export type DriverAccount = {
  id: string;
  email: string;
  fullName: string;
  status: string;
};

export type Driver = {
  id: string;
  code: string;
  fullName: string;
  phone?: string | null;
  licenseNumber?: string | null;
  userId?: string | null;
  user?: DriverAccount | null;
  isActive: boolean;
};

export type LogisticsRoute = {
  id: string;
  code: string;
  name: string;
  originHubId: string;
  destinationHubId: string;
  distanceKm?: string | null;
  estimatedMinutes?: number | null;
  isActive: boolean;
  originHub: Hub;
  destinationHub: Hub;
  stops: Array<{
    id: string;
    hubId: string;
    sequence: number;
    plannedMinutes?: number | null;
    hub: Hub;
  }>;
  /** Present on list responses: how many trips already use this route. */
  _count?: { trips: number };
};

export type Trip = {
  id: string;
  tripNumber: string;
  routeId: string;
  vehicleId: string;
  driverId: string;
  originHubId: string;
  destinationHubId: string;
  status: string;
  createdAt: string;
  /** Set when the trip was put into the archive; archived trips are hidden from the working list. */
  archivedAt?: string | null;
  departedAt?: string | null;
  arrivedAt?: string | null;
  unloadingStartedAt?: string | null;
  unloadingCompletedAt?: string | null;
  planVersion: number;
  plannedDepartureAt?: string | null;
  /** READY: xe/tài xế đã rảnh cho chuyến này. WAITING: đang chờ chuyến trước của cùng tài nguyên. */
  resourceState: ResourceMode;
  route: LogisticsRoute;
  vehicle: Vehicle;
  driver: Driver;
  originHub: Hub;
  destinationHub: Hub;
  manifests?: Array<{
    id: string;
    manifestNumber: string;
    status: string;
  }>;
  packages: Array<{
    packageId: string;
    status: string;
    loadedAt?: string | null;
    loadedById?: string | null;
    package: Package;
  }>;
};

export type HubTransferTrip = {
  id: string;
  tripNumber: string;
  status: 'PLANNED';
  plannedDepartureAt?: string | null;
  vehicle: { plateNumber: string } | null;
  _count: { packages: number };
};

export type UnloadReconciliation = {
  manifestId: string | null;
  manifestNumber: string | null;
  manifestStatus: string | null;
  expectedCount: number;
  unloadedCount: number;
  remainingCount: number;
  damagedCount: number;
  unexpectedCount: number;
  missingTrackingNumbers: string[];
  damagedTrackingNumbers: string[];
  unexpectedTrackingNumbers: string[];
  hasException: boolean;
  complete: boolean;
};

export type TripLoadingSession = {
  trip: Trip;
  summary: TripLoadSummary;
  reconciliation?: UnloadReconciliation;
};

export type DepartureBlockingIssue = { code: string; message: string };

export type DepartureReadiness = {
  tripId: string;
  tripNumber: string;
  status: string;
  planVersion: number;
  canDepart: boolean;
  blocking: DepartureBlockingIssue[];
  plannedCount: number;
  loadedCount: number;
  missingCount: number;
  loadedWeightKg: string;
  maxPayloadKg: string;
  vehicle: { id: string; plateNumber: string } | null;
  driver: { id: string; fullName: string } | null;
  manifest: { id: string; manifestNumber: string; status: string } | null;
  draftManifest: { id: string; manifestNumber: string; status: string } | null;
  draftManifestCount: number;
  approvalId: string | null;
  approvalStale: boolean;
  fullyLoaded: boolean;
};

export type TableQueryParams = {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
};

export type TripLoadSummary = {
  tripId: string;
  status: string;
  planVersion: number;
  vehicleId: string | null;
  maxPayloadKg: string;
  plannedCount: number;
  remainingCount: number;
  totalCount: number;
  loadedCount: number;
  unloadedCount: number;
  plannedWeightKg: string;
  totalWeightKg: string;
  loadedWeightKg: string;
  remainingPayloadKg: string;
};

export type Manifest = {
  id: string;
  tripId: string;
  manifestNumber: string;
  status: string;
  items: Array<{
    packageId: string;
    sequence: number;
    package: Pick<Package, 'id' | 'trackingNumber' | 'status' | 'weightKg'>;
  }>;
  trip?: Pick<Trip, 'id' | 'tripNumber' | 'status' | 'planVersion'>;
  hub?: Pick<Hub, 'id' | 'code' | 'name'>;
  createdAt: string;
  sealedAt?: string | null;
};

export type DepartureApproval = {
  id: string;
  tripId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  planVersion: number;
  plannedCount: number;
  loadedCount: number;
  missingPackageSnapshot?: Array<{
    packageId: string;
    trackingNumber: string;
    weightKg: string | null;
  }> | null;
  reason?: string | null;
  requestedAt: string;
  decidedAt?: string | null;
  comment?: string | null;
  trip: Pick<Trip, 'id' | 'tripNumber' | 'status' | 'planVersion'>;
};

export type FreightPayment = {
  id: string;
  amount: string;
  method: string;
  reference?: string | null;
  paidAt: string;
};

export type FreightCharge = {
  id: string;
  shipmentId: string;
  code: string;
  description?: string | null;
  amount: string;
  currency: string;
  status: string;
  dueAt?: string | null;
  createdAt: string;
  payments: FreightPayment[];
};

export type OperationsSummary = {
  range: { from: string | null; to: string | null };
  shipments: { total: number; byStatus: Record<string, number> };
  packages: { total: number; byStatus: Record<string, number> };
  trips: { total: number; byStatus: Record<string, number> };
  finance: Array<{
    currency: string;
    chargeCount: number;
    paymentCount: number;
    chargedTotal: string;
    paidTotal: string;
    outstandingTotal: string;
  }>;
};

export type AddressProvince = {
  code: string;
  name: string;
  divisionType?: string;
  wardCount: number;
};

export type AddressWard = {
  code: string;
  name: string;
  divisionType?: string;
};

type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

type RequestOptions = {
  method?: string;
  data?: unknown;
  headers?: Record<string, string>;
  skipErrorHandler?: boolean;
  responseType?: 'json' | 'blob' | 'text';
  timeout?: number;
  timeoutErrorMessage?: string;
};

const API_PREFIX = '/api/v1';
const ACCESS_TOKEN_KEY = 'ankhanh.accessToken';
const REFRESH_TOKEN_KEY = 'ankhanh.refreshToken';

const apiErrorTranslations: Record<string, string> = {
  TRACKING_NOT_FOUND: 'Không tìm thấy mã vận đơn. Vui lòng kiểm tra và thử lại.',
  HUB_IN_USE: 'Không thể ngừng hoạt động kho đang được kiện, tuyến hoặc chuyến sử dụng.',
  HUB_ACCESS_DENIED: 'Tài khoản chưa được cấp quyền truy cập kho này.',
  PACKAGE_ON_LOADED_TRIP:
    'Không thể cập nhật cân đo khi kiện đang được xếp trên chuyến.',
  PACKAGE_ON_ACTIVE_TRIP:
    'Không thể lưu trữ kiện đang nằm trong kế hoạch hoặc trên chuyến hoạt động.',
  SHIPMENT_HAS_ACTIVE_PACKAGES:
    'Không thể lưu trữ đơn khi còn kiện trong kế hoạch hoặc trên chuyến hoạt động.',
  WAREHOUSE_LOCATION_INVALID:
    'Vị trí đã chọn không thuộc kho hiện tại hoặc đã ngừng hoạt động.',
  PACKAGE_ALREADY_RECEIVED: 'Kiện đã được xác nhận nhập kho trước đó.',
  PACKAGE_NOT_RECEIVABLE: 'Trạng thái hiện tại không cho phép nhập kiện vào kho.',
  PACKAGE_HANDOVER_REQUIRED:
    'Kiện chưa có bằng chứng dỡ hàng hợp lệ tại kho này; không thể chuyển kho thủ công.',
  CUSTOMER_NOT_FOUND: 'Không tìm thấy khách hàng đã chọn.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.',
  TRIP_NOT_LOADING: 'Chuyến không ở trạng thái LOADING.',
  TRIP_NOT_CANCELLABLE: 'Chỉ hủy được chuyến chưa xuất bến.',
  TRIP_HAS_LOADED_PACKAGES:
    'Kiện đã xếp lên xe, hãy dỡ hàng/xuất chuyến thay vì hủy.',
  TRIP_HAS_CONFIRMED_MANIFEST: 'Manifest đã xác nhận, không hủy được.',
  VEHICLE_HUB_INVALID: 'Hub đã chọn không hoạt động.',
  TRIP_NOT_FOUND: 'Không tìm thấy chuyến.',
  PACKAGE_NOT_FOUND: 'Không tìm thấy kiện hàng theo mã QR.',
  PACKAGE_NOT_PLANNED: 'Kiện không nằm trong kế hoạch của chuyến này.',
  PACKAGE_ALREADY_LOADED: 'Kiện đã được chất lên chuyến này trước đó.',
  PACKAGE_ALREADY_UNLOADED: 'Kiện đã được dỡ khỏi chuyến này trước đó.',
  PACKAGE_ON_OTHER_TRIP: 'Kiện đang nằm trên một chuyến khác.',
  PACKAGE_ROUTE_MISMATCH: 'Kiện thuộc tuyến vận chuyển khác, không được đổi tuyến.',
  PACKAGE_NOT_AT_ORIGIN_HUB: 'Kiện không ở đúng Hub chất hàng của chuyến.',
  PACKAGE_NOT_RECEIVED:
    'Kiện chưa được xác nhận nhập tại Hub chất hàng. Hãy hoàn tất nhập kho trước khi lập/xếp chuyến.',
  PACKAGE_ALREADY_ASSIGNED:
    'Kiện đã nằm trong kế hoạch của một chuyến đang hoạt động. Hãy gỡ khỏi chuyến đó trước.',
  PACKAGE_WEIGHT_REQUIRED: 'Kiện chưa có trọng lượng hợp lệ. Hãy cân đo trước khi chất.',
  TRIP_NOT_EDITABLE: 'Chỉ sửa được kế hoạch kiện khi chuyến còn ở trạng thái PLANNED.',
  VEHICLE_REQUIRED: 'Chuyến chưa gán xe nên chưa thể xếp kiện vào kế hoạch.',
  PACKAGE_NOT_AVAILABLE: 'Trạng thái kiện không cho phép chất lên xe.',
  VEHICLE_OVERLOAD: 'Vượt tải trọng xe. Hệ thống tuyệt đối không cho phép vượt tải, kể cả Admin.',
  IDEMPOTENCY_KEY_REUSED: 'Yêu cầu quét bị trùng khóa với một kiện khác. Hãy quét lại.',
  ROUTE_IN_USE:
    'Tuyến đã được chuyến sử dụng nên không thể đổi điểm dừng. Chỉ sửa được tên, khoảng cách và thời gian.',
  ROUTE_STOP_INVALID:
    'Điểm dừng không hợp lệ: phải bắt đầu ở Hub đi, kết thúc ở Hub đến và không trùng Hub.',
  TRIP_HAS_NO_LOADED_PACKAGES: 'Chuyến chưa có kiện nào được chất lên xe.',
  MANIFEST_NOT_CONFIRMED:
    'Manifest đang ở trạng thái nháp. Hãy xác nhận manifest trước khi xuất chuyến.',
  MISSING_PACKAGES_APPROVAL_REQUIRED:
    'Còn thiếu kiện so với kế hoạch. Cần phê duyệt xuất thiếu hợp lệ.',
  APPROVAL_STALE:
    'Danh sách kiện đã thay đổi sau khi phê duyệt. Cần phê duyệt lại.',
  MANIFEST_PACKAGE_MISMATCH:
    'Manifest không khớp với danh sách kiện đã chất. Hãy tạo lại manifest.',
  LABEL_PACKAGES_REQUIRED: 'Chưa chọn kiện nào để in tem.',
  LABEL_LIMIT_EXCEEDED: 'Mỗi lần chỉ in tối đa 200 tem kiện.',
  PDF_FONT_MISSING:
    'Máy chủ thiếu font tiếng Việt để tạo PDF. Hãy liên hệ quản trị hệ thống.',
  DOCUMENTS_UNAVAILABLE: 'Chức năng in PDF chưa được cấu hình trên máy chủ.',
  IDEMPOTENCY_IN_PROGRESS: 'Yêu cầu trước đang được xử lý. Vui lòng chờ trong giây lát.',
  DRIVER_ACCOUNT_UNAVAILABLE: 'Chỉ có thể liên kết tài khoản đang hoạt động.',
  DRIVER_ACCOUNT_TAKEN: 'Tài khoản này đã được liên kết với một tài xế khác.',
  DRIVER_EXISTS: 'Mã tài xế hoặc số giấy phép lái xe đã được sử dụng.',
  VEHICLE_EXISTS: 'Biển số xe đã được sử dụng.',
  VEHICLE_CAPACITY_IN_USE:
    'Không thể đổi tải trọng khi phương tiện đang có chuyến hoạt động.',
  MANIFEST_OUTDATED:
    'Danh sách kiện đã thay đổi. Hãy tạo manifest mới theo các kiện đã chất.',
};

type RejectedPackage = {
  packageId: string;
  trackingNumber?: string | null;
  code?: string;
  message?: string;
};

/** Batch rejections carry one entry per package so the operator sees every bad package at once. */
const describeRejectedPackages = (details: unknown): string | undefined => {
  if (typeof details !== 'object' || details === null) return undefined;
  if (!('packages' in details)) return undefined;
  const { packages } = details as { packages?: RejectedPackage[] };
  if (!Array.isArray(packages) || packages.length === 0) return undefined;
  const lines = packages.map((parcel) => {
    const label = parcel.trackingNumber ?? parcel.packageId;
    const reason =
      (parcel.code ? apiErrorTranslations[parcel.code] : undefined) ??
      parcel.message ??
      'không hợp lệ';
    return `${label}: ${reason}`;
  });
  return lines.join(' · ');
};

/** Machine-readable code of a rejected request (`error.response.data.error.code`). */
export const getApiErrorCode = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null) return undefined;
  const responseData =
    'response' in error &&
    typeof error.response === 'object' &&
    error.response &&
    'data' in error.response
      ? (error.response as { data?: unknown }).data
      : 'data' in error
        ? (error as { data?: unknown }).data
        : undefined;

  if (typeof responseData === 'object' && responseData !== null && 'error' in responseData) {
    const { error: details } = responseData as { error?: unknown };
    if (typeof details === 'object' && details !== null && 'code' in details) {
      const { code } = details as { code?: unknown };
      if (typeof code === 'string') return code;
    }
  }
  if ('info' in error && typeof (error as any).info === 'object' && (error as any).info?.errorCode) {
    return String((error as any).info.errorCode);
  }
  return undefined;
};

export const getApiErrorMessage = (
  error: unknown,
  fallback: string,
): string => {
  if (typeof error !== 'object' || error === null) return fallback;
  if ('response' in error && typeof error.response === 'object' && error.response) {
    const response = error.response;
    if ('data' in response && typeof response.data === 'object' && response.data) {
      const { data } = response;
      if ('error' in data && typeof data.error === 'object' && data.error) {
        const details = data.error;
        const rejected =
          'details' in details
            ? describeRejectedPackages((details as { details?: unknown }).details)
            : undefined;
        if ('code' in details && typeof details.code === 'string') {
          const translated = apiErrorTranslations[details.code];
          if (translated) return rejected ? `${translated} (${rejected})` : translated;
        }
        if ('message' in details && typeof details.message === 'string') {
          return rejected ? `${details.message} (${rejected})` : details.message;
        }
        if (rejected) return rejected;
      }
    }
  }
  return 'message' in error && typeof error.message === 'string' && error.message
    ? error.message
    : fallback;
};

export const getAccessToken = (): string | null =>
  typeof window === 'undefined'
    ? null
    : window.sessionStorage.getItem(ACCESS_TOKEN_KEY);

const getRefreshToken = (): string | null =>
  typeof window === 'undefined'
    ? null
    : window.sessionStorage.getItem(REFRESH_TOKEN_KEY);

export const saveAuthTokens = (tokens: AuthTokens): void => {
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
};

export const clearAuthTokens = (): void => {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
};

const isUnauthorized = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'response' in error &&
  typeof error.response === 'object' &&
  error.response !== null &&
  'status' in error.response &&
  error.response.status === 401;

let refreshInProgress: Promise<string> | undefined;

const refreshAccessToken = (): Promise<string> => {
  if (refreshInProgress) return refreshInProgress;

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearAuthTokens();
    return Promise.reject(new Error('Phiên đăng nhập đã hết hạn.'));
  }

  refreshInProgress = request<{ tokens: AuthTokens }>(
    `${API_PREFIX}/auth/refresh`,
    {
      method: 'POST',
      data: { refreshToken },
      skipErrorHandler: true,
      timeout: 15_000,
      timeoutErrorMessage: 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.',
    },
  )
    .then(({ tokens }) => {
      saveAuthTokens(tokens);
      return tokens.accessToken;
    })
    .catch((error: unknown) => {
      if (isUnauthorized(error)) clearAuthTokens();
      throw error;
    })
    .finally(() => {
      refreshInProgress = undefined;
    });

  return refreshInProgress;
};

const apiRequest = async <T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => {
  const requestOptions = { ...options, skipErrorHandler: true };
  try {
    return await request<T>(`${API_PREFIX}${path}`, requestOptions);
  } catch (error) {
    if (
      path === '/auth/login' ||
      path === '/auth/refresh' ||
      !isUnauthorized(error)
    ) {
      throw error;
    }

    let accessToken: string;
    try {
      accessToken = await refreshAccessToken();
    } catch (refreshError) {
      throw refreshError;
    }

    try {
      return await request<T>(`${API_PREFIX}${path}`, {
        ...requestOptions,
        headers: {
          ...options.headers,
          Authorization: `Bearer ${accessToken}`,
        },
        skipErrorHandler: true,
      });
    } catch (retryError) {
      if (isUnauthorized(retryError)) clearAuthTokens();
      throw retryError;
    }
  }
};

export const login = async (email: string, password: string) => {
  const result = await apiRequest<{
    user: CurrentUser;
    tokens: AuthTokens;
  }>('/auth/login', {
    method: 'POST',
    data: { email, password },
  });
  saveAuthTokens(result.tokens);
  return result.user;
};

export const getCurrentUser = async (): Promise<CurrentUser> => {
  const response = await apiRequest<{ data: CurrentUser }>('/me');
  return response.data;
};

export const getRoles = async (): Promise<Role[]> => {
  const response = await apiRequest<{ data: Role[] }>('/roles');
  return response.data;
};

export const getPermissions = async (): Promise<Permission[]> => {
  const response = await apiRequest<{ data: Permission[] }>('/permissions');
  return response.data;
};

export const createRole = async (input: {
  code: string;
  name: string;
  description?: string;
}): Promise<Role> => {
  const response = await apiRequest<{ data: Role }>('/roles', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const createUser = async (input: {
  email: string;
  fullName: string;
  phone?: string;
  password: string;
  roleId: string;
}): Promise<AdminUser> => {
  const response = await apiRequest<{ data: AdminUser }>('/users', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const updateRole = async (
  id: string,
  input: { name?: string; description?: string | null },
): Promise<Role> => {
  const response = await apiRequest<{ data: Role }>(`/roles/${id}`, {
    method: 'PATCH',
    data: input,
  });
  return response.data;
};

export const replaceRolePermissions = async (
  roleId: string,
  permissionIds: string[],
): Promise<Role> => {
  const response = await apiRequest<{ data: Role }>(
    `/roles/${roleId}/permissions`,
    {
      method: 'PUT',
      data: { permissionIds },
    },
  );
  return response.data;
};

export const deleteRole = (id: string): Promise<void> =>
  apiRequest<void>(`/roles/${id}`, { method: 'DELETE' });

export const createShipment = async (input: {
  sender: CustomerInput;
  recipient: CustomerInput;
  originAddress: string;
  destinationAddress: string;
  declaredValue: string;
  notes?: string;
}): Promise<Shipment> => {
  const response = await apiRequest<{ data: Shipment }>('/shipments', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const updateShipment = async (
  id: string,
  input: {
    originAddress?: string;
    destinationAddress?: string;
    declaredValue?: string;
    notes?: string | null;
  },
): Promise<Shipment> => {
  const response = await apiRequest<{ data: Shipment }>(
    `/shipments/${encodeURIComponent(id)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const archiveShipments = async (ids: string[]): Promise<void> => {
  await apiRequest('/shipments/archive', { method: 'POST', data: { ids } });
};

export const restoreShipments = async (ids: string[]): Promise<void> => {
  await apiRequest('/shipments/restore', { method: 'POST', data: { ids } });
};

export const getShipment = async (id: string): Promise<Shipment> => {
  const response = await apiRequest<{ data: Shipment }>(
    `/shipments/${encodeURIComponent(id)}`,
    { timeout: 15_000 },
  );
  return response.data;
};

export const updateShipmentStatus = async (
  id: string,
  input: { status: ShipmentStatus; note?: string },
): Promise<Shipment> => {
  const response = await apiRequest<{ data: Shipment }>(
    `/shipments/${encodeURIComponent(id)}/status`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const getPublicTrackingStatus = async (
  trackingNumber: string,
): Promise<PublicTrackingStatus> => {
  const response = await apiRequest<{ data: PublicTrackingStatus }>(
    `/public/tracking/${encodeURIComponent(trackingNumber)}`,
    { timeout: 15_000 },
  );
  return response.data;
};

export const getShipmentStatusUpdates = async (
  shipmentId: string,
): Promise<ShipmentStatusUpdate[]> => {
  const response = await apiRequest<{ data: ShipmentStatusUpdate[] }>(
    `/shipments/${encodeURIComponent(shipmentId)}/status-updates`,
    { timeout: 15_000 },
  );
  return response.data;
};

export const createShipmentStatusUpdate = async (
  shipmentId: string,
  input: { label: string; description?: string | null; occurredAt?: string },
): Promise<ShipmentStatusUpdate> => {
  const response = await apiRequest<{ data: ShipmentStatusUpdate }>(
    `/shipments/${encodeURIComponent(shipmentId)}/status-updates`,
    { method: 'POST', data: input },
  );
  return response.data;
};

export const updateShipmentStatusUpdate = async (
  shipmentId: string,
  updateId: string,
  input: { label?: string; description?: string | null; occurredAt?: string },
): Promise<ShipmentStatusUpdate> => {
  const response = await apiRequest<{ data: ShipmentStatusUpdate }>(
    `/shipments/${encodeURIComponent(shipmentId)}/status-updates/${encodeURIComponent(updateId)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const deleteShipmentStatusUpdate = async (
  shipmentId: string,
  updateId: string,
): Promise<void> =>
  apiRequest<void>(
    `/shipments/${encodeURIComponent(shipmentId)}/status-updates/${encodeURIComponent(updateId)}`,
    { method: 'DELETE' },
  );

export const getShipments = async (params: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  createdFrom?: string;
  createdTo?: string;
  archived?: boolean;
} = {}): Promise<PageResult<Shipment>> => {
  const query = new URLSearchParams();
  setQuery(query, params);
  const response = await apiRequest<{ data: PageResult<Shipment> }>(
    `/shipments?${query.toString()}`,
    { timeout: 15_000 },
  );
  return response.data;
};

export const createPackage = async (
  shipmentId: string,
  input: {
    description?: string;
    currentHubId?: string;
    warehouseLocationId?: string;
    weightKg?: string;
    lengthCm?: string;
    widthCm?: string;
    heightCm?: string;
    volumeCbm?: string | null;
  },
): Promise<Package> => {
  const response = await apiRequest<{ data: Package }>(
    `/shipments/${encodeURIComponent(shipmentId)}/packages`,
    { method: 'POST', data: input },
  );
  return response.data;
};

export const getPackage = async (id: string): Promise<Package> => {
  const response = await apiRequest<{ data: Package }>(
    `/packages/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const getPackages = async (params: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  currentHubId?: string;
  shipmentId?: string;
  archived?: boolean;
} = {}): Promise<PageResult<Package>> => {
  const query = new URLSearchParams();
  setQuery(query, params);
  const response = await apiRequest<{ data: PageResult<Package> }>(
    `/packages?${query.toString()}`,
  );
  return response.data;
};

export const updatePackage = async (
  id: string,
  input: {
    description?: string | null;
    weightKg?: string;
    lengthCm?: string;
    widthCm?: string;
    heightCm?: string;
    volumeCbm?: string | null;
  },
): Promise<Package> => {
  const response = await apiRequest<{ data: Package }>(
    `/packages/${encodeURIComponent(id)}/measurements`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const archivePackages = async (ids: string[]): Promise<void> => {
  await apiRequest('/packages/archive', { method: 'POST', data: { ids } });
};

export const restorePackages = async (ids: string[]): Promise<void> => {
  await apiRequest('/packages/restore', { method: 'POST', data: { ids } });
};

/**
 * Packages the backend would accept on this trip right now. The same planning rules run on write,
 * so the picker never offers a package that adding or scanning would reject.
 */
export const getEligiblePackages = async (
  tripId: string,
  params: { page?: number; pageSize?: number; search?: string } = {},
): Promise<PageResult<Package>> => {
  const query = new URLSearchParams();
  setQuery(query, params);
  const response = await apiRequest<{ data: PageResult<Package> }>(
    `/trips/${encodeURIComponent(tripId)}/eligible-packages?${query.toString()}`,
  );
  return response.data;
};

export const getTripPlanningCandidates = async (
  input: {
    routeId: string;
    originHubId: string;
    destinationHubId: string;
  },
  params: { page?: number; pageSize?: number; search?: string } = {},
): Promise<PageResult<Package>> => {
  const query = new URLSearchParams();
  setQuery(query, { ...input, ...params });
  const response = await apiRequest<{ data: PageResult<Package> }>(
    `/trips/planning-candidates?${query.toString()}`,
  );
  return response.data;
};

export const getPackageEvents = async (id: string): Promise<PackageEvent[]> => {
  const response = await apiRequest<{ data: PackageEvent[] }>(
    `/packages/${encodeURIComponent(id)}/events`,
  );
  return response.data;
};

export const updatePackageMeasurements = async (
  id: string,
  input: {
    description?: string | null;
    weightKg?: string;
    lengthCm?: string;
    widthCm?: string;
    heightCm?: string;
    volumeCbm?: string | null;
  },
): Promise<Package> => {
  const response = await apiRequest<{ data: Package }>(
    `/packages/${encodeURIComponent(id)}/measurements`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const getHubs = async (
  page = 1,
  pageSize = 100,
  params: TableQueryParams & { search?: string; province?: string } = {},
): Promise<PageResult<Hub>> => {
  const query = new URLSearchParams();
  setQuery(query, { page, pageSize, ...params });
  const response = await apiRequest<{ data: PageResult<Hub> }>(
    `/hubs?${query.toString()}`,
  );
  return response.data;
};

export const getHub = async (id: string): Promise<Hub> => {
  const response = await apiRequest<{ data: Hub }>(
    `/hubs/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const getHubPackages = async (
  hubId: string,
  page = 1,
  pageSize = 25,
): Promise<PageResult<Package> & { hub: Hub }> => {
  const response = await apiRequest<{
    data: PageResult<Package> & { hub: Hub };
  }>(`/hubs/${encodeURIComponent(hubId)}/packages?page=${page}&pageSize=${pageSize}`);
  return response.data;
};

export const getHubReceivablePackages = async (
  hubId: string,
  params: { page?: number; pageSize?: number; search?: string } = {},
): Promise<PageResult<Package> & { hub: Hub }> => {
  const query = new URLSearchParams();
  setQuery(query, params);
  const response = await apiRequest<{
    data: PageResult<Package> & { hub: Hub };
  }>(
    `/hubs/${encodeURIComponent(hubId)}/receivable-packages?${query.toString()}`,
  );
  return response.data;
};

export const receiveHubPackages = async (
  hubId: string,
  input: { packageIds: string[]; warehouseLocationId?: string },
): Promise<Package[]> => {
  const response = await apiRequest<{ data: Package[] }>(
    `/hubs/${encodeURIComponent(hubId)}/packages/receive`,
    { method: 'POST', data: input },
  );
  return response.data;
};

export const undoHubPackageReceipt = async (
  hubId: string,
  packageId: string,
  reason: string,
): Promise<Package> => {
  const response = await apiRequest<{ data: Package }>(
    `/hubs/${encodeURIComponent(hubId)}/packages/${encodeURIComponent(packageId)}/undo-receipt`,
    { method: 'POST', data: { reason } },
  );
  return response.data;
};

export const getHubTransferOptions = async (
  originHubId: string,
  destinationHubId: string,
): Promise<PageResult<HubTransferTrip>> => {
  const query = new URLSearchParams({
    originHubId,
    destinationHubId,
    page: '1',
    pageSize: '100',
  });
  const response = await apiRequest<{ data: PageResult<HubTransferTrip> }>(
    `/trips/transfer-options?${query.toString()}`,
  );
  return response.data;
};

export const getHubLocations = async (
  hubId: string,
  page = 1,
  pageSize = 100,
): Promise<PageResult<WarehouseLocation>> => {
  const response = await apiRequest<{
    data: PageResult<WarehouseLocation>;
  }>(`/hubs/${encodeURIComponent(hubId)}/locations?page=${page}&pageSize=${pageSize}`);
  return response.data;
};

export const createHub = async (input: {
  code: string;
  name: string;
  address: string;
  province?: string;
  latitude?: string | null;
  longitude?: string | null;
}): Promise<Hub> => {
  const response = await apiRequest<{ data: Hub }>('/hubs', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const updateHub = async (
  id: string,
  input: {
    code?: string;
    name?: string;
    address?: string;
    province?: string;
    latitude?: string | null;
    longitude?: string | null;
  },
): Promise<Hub> => {
  const response = await apiRequest<{ data: Hub }>(
    `/hubs/${encodeURIComponent(id)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const deactivateHub = (id: string): Promise<void> =>
  apiRequest<void>(`/hubs/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const createHubLocation = async (
  hubId: string,
  input: { code: string; name?: string },
): Promise<WarehouseLocation> => {
  const response = await apiRequest<{ data: WarehouseLocation }>(
    `/hubs/${encodeURIComponent(hubId)}/locations`,
    { method: 'POST', data: input },
  );
  return response.data;
};

export const getUsers = async (params: {
  page?: number;
  pageSize?: number;
  search?: string;
} = {}): Promise<PageResult<AdminUser>> => {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.search) query.set('search', params.search);
  const response = await apiRequest<{ data: PageResult<AdminUser> }>(
    `/users?${query.toString()}`,
  );
  return response.data;
};

export const addUserRole = async (userId: string, roleId: string): Promise<void> =>
  apiRequest<void>(`/users/${encodeURIComponent(userId)}/roles`, {
    method: 'POST',
    data: { roleId },
  });

export const removeUserRole = async (
  userId: string,
  roleId: string,
): Promise<void> =>
  apiRequest<void>(
    `/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}`,
    { method: 'DELETE' },
  );

export const getUserHubAccess = async (
  userId: string,
): Promise<UserHubAccess[]> => {
  const response = await apiRequest<{ data: UserHubAccess[] }>(
    `/users/${encodeURIComponent(userId)}/hubs`,
  );
  return response.data;
};

export const addUserHubAccess = async (
  userId: string,
  hubId: string,
): Promise<UserHubAccess> => {
  const response = await apiRequest<{ data: UserHubAccess }>(
    `/users/${encodeURIComponent(userId)}/hubs`,
    { method: 'POST', data: { hubId } },
  );
  return response.data;
};

export const removeUserHubAccess = async (
  userId: string,
  hubId: string,
): Promise<void> =>
  apiRequest<void>(
    `/users/${encodeURIComponent(userId)}/hubs/${encodeURIComponent(hubId)}`,
    { method: 'DELETE' },
  );

export type AuditLog = {
  id: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
};

export const getAuditLogs = async (limit = 50): Promise<AuditLog[]> => {
  const response = await apiRequest<{ data: AuditLog[] }>(
    `/audit?limit=${limit}`,
  );
  return response.data;
};

export const getVehicles = async (
  page = 1,
  pageSize = 25,
  params: TableQueryParams & { search?: string } = {},
): Promise<PageResult<Vehicle>> => {
  const query = new URLSearchParams();
  setQuery(query, { page, pageSize, ...params });
  const response = await apiRequest<{ data: PageResult<Vehicle> }>(
    `/vehicles?${query.toString()}`,
  );
  return response.data;
};

export const createVehicle = async (input: {
  plateNumber: string;
  type: string;
  ownership: VehicleOwnership;
  maxPayloadKg: string;
  currentHubId?: string | null;
}): Promise<Vehicle> => {
  const response = await apiRequest<{ data: Vehicle }>('/vehicles', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const updateVehicle = async (
  id: string,
  input: {
    plateNumber?: string;
    type?: string;
    ownership?: VehicleOwnership;
    maxPayloadKg?: string;
    currentHubId?: string | null;
  },
): Promise<Vehicle> => {
  const response = await apiRequest<{ data: Vehicle }>(
    `/vehicles/${encodeURIComponent(id)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const getVehicle = async (id: string): Promise<Vehicle> => {
  const response = await apiRequest<{ data: Vehicle }>(
    `/vehicles/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const getDrivers = async (
  page = 1,
  pageSize = 25,
  params: { search?: string } = {},
): Promise<PageResult<Driver>> => {
  const query = new URLSearchParams();
  setQuery(query, { page, pageSize, search: params.search });
  const response = await apiRequest<{ data: PageResult<Driver> }>(
    `/drivers?${query.toString()}`,
  );
  return response.data;
};

/** Active accounts that no driver profile uses yet: the options of the "Thêm tài xế" picker. */
export const getLinkableDriverUsers = async (
  search?: string,
): Promise<DriverAccount[]> => {
  const query = new URLSearchParams();
  setQuery(query, { search });
  const suffix = query.toString();
  const response = await apiRequest<{ data: DriverAccount[] }>(
    `/drivers/linkable-users${suffix ? `?${suffix}` : ''}`,
  );
  return response.data;
};

export const createDriver = async (input: {
  code: string;
  fullName: string;
  phone?: string;
  licenseNumber?: string;
  userId?: string;
}): Promise<Driver> => {
  const response = await apiRequest<{ data: Driver }>('/drivers', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const updateDriver = async (
  id: string,
  input: {
    code?: string;
    fullName?: string;
    phone?: string | null;
    licenseNumber?: string | null;
    userId?: string | null;
  },
): Promise<Driver> => {
  const response = await apiRequest<{ data: Driver }>(
    `/drivers/${encodeURIComponent(id)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const getDriver = async (id: string): Promise<Driver> => {
  const response = await apiRequest<{ data: Driver }>(
    `/drivers/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const getRoutes = async (
  page = 1,
  pageSize = 25,
): Promise<PageResult<LogisticsRoute>> => {
  const response = await apiRequest<{ data: PageResult<LogisticsRoute> }>(
    `/routes?page=${page}&pageSize=${pageSize}`,
  );
  return response.data;
};

export const updateRoute = async (
  id: string,
  input: {
    name?: string;
    distanceKm?: string;
    estimatedMinutes?: number;
    stops?: Array<{ hubId: string; sequence: number; plannedMinutes?: number }>;
  },
): Promise<LogisticsRoute> => {
  const response = await apiRequest<{ data: LogisticsRoute }>(
    `/routes/${encodeURIComponent(id)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const createRoute = async (input: {
  code: string;
  name: string;
  originHubId: string;
  destinationHubId: string;
  distanceKm?: string;
  estimatedMinutes?: number;
  stops?: Array<{ hubId: string; sequence: number; plannedMinutes?: number }>;
}): Promise<LogisticsRoute> => {
  const response = await apiRequest<{ data: LogisticsRoute }>('/routes', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const getRoute = async (id: string): Promise<LogisticsRoute> => {
  const response = await apiRequest<{ data: LogisticsRoute }>(
    `/routes/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const getTrip = async (id: string): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const getTripLoadingSession = async (
  id: string,
): Promise<TripLoadingSession> => {
  const response = await apiRequest<{ data: TripLoadingSession }>(
    `/trips/${encodeURIComponent(id)}/loading-session`,
  );
  return response.data;
};

export const getTripUnloadingSession = async (
  id: string,
): Promise<TripLoadingSession> => {
  const response = await apiRequest<{ data: TripLoadingSession }>(
    `/trips/${encodeURIComponent(id)}/unloading-session`,
  );
  return response.data;
};

export type TripSharingSession = {
  sessionId: string;
  startedAt: string;
  expiresAt: string;
  trip: {
    id: string;
    status: string;
    originHubId: string;
    destinationHubId: string;
  };
};

export type TripPosition = {
  tripId: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  speedKph: number | null;
  headingDeg: number | null;
  recordedAt: string;
  receivedAt: string;
  /** Server time of the last request from the sharing session (heartbeat included). */
  lastContactAt?: string | null;
  sharedById?: string | null;
};

export type TripPositionFeed = {
  tripId: string;
  tripStatus: string;
  position: TripPosition | null;
  signalLost: boolean;
  signalLostAfterMs: number;
};

/** Driver opts in to share the trip position; the session id gates every later position write. */
export const startTripSharing = async (
  tripId: string,
): Promise<TripSharingSession> => {
  const response = await apiRequest<{ data: TripSharingSession }>(
    `/trips/${encodeURIComponent(tripId)}/position-session`,
    { method: 'POST' },
  );
  return response.data;
};

/** The driver's own stop; the Backend keeps the session STOPPED so nothing resumes silently. */
export const stopTripSharing = async (
  tripId: string,
): Promise<{ stopped: boolean; stoppedAt: string }> => {
  const response = await apiRequest<{
    data: { stopped: boolean; stoppedAt: string };
  }>(`/trips/${encodeURIComponent(tripId)}/position-session`, {
    method: 'DELETE',
  });
  return response.data;
};

export const sendTripPosition = async (
  tripId: string,
  input: {
    sessionId: string;
    latitude: number;
    longitude: number;
    accuracyM?: number;
    speedKph?: number;
    headingDeg?: number;
    recordedAt: string;
  },
): Promise<{
  accepted: boolean;
  reason?: string;
  historyStored?: boolean;
}> => {
  const response = await apiRequest<{
    data: { accepted: boolean; reason?: string; historyStored?: boolean };
  }>(`/trips/${encodeURIComponent(tripId)}/position`, {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const getTripPositionFeed = async (
  tripId: string,
): Promise<TripPositionFeed> => {
  const response = await apiRequest<{ data: TripPositionFeed }>(
    `/trips/${encodeURIComponent(tripId)}/position`,
  );
  return response.data;
};


/** Backend-computed state of one monitored vehicle. */
export type FleetVehicleState =
  | 'NO_POSITION'
  | 'MOVING'
  | 'STOPPED'
  | 'SIGNAL_LOST';

export type FleetPosition = {
  /** Null for a truck of the hub that is not running any trip: it stays in the list. */
  tripId: string | null;
  tripNumber: string | null;
  tripStatus: string | null;
  vehicle: { id: string; plateNumber: string; ownership: VehicleOwnership } | null;
  driver: {
    id: string;
    code: string;
    fullName: string;
    accountEmail: string | null;
  } | null;
  route: { id: string; code: string; name: string } | null;
  originHub: { id: string; code: string; name: string } | null;
  destinationHub: { id: string; code: string; name: string } | null;
  /** Hub the truck is parked at, when it has no running trip. */
  currentHub?: { id: string; code: string; name: string } | null;
  plannedDepartureAt: string | null;
  departedAt: string | null;
  position: TripPosition | null;
  state: FleetVehicleState;
  lastContactAt: string | null;
  signalLostAfterMs: number;
};

/** Trips assigned to the signed-in driver profile. */
export type DriverTrip = {
  tripId: string;
  tripNumber: string;
  tripStatus: string;
  plannedDepartureAt: string | null;
  departedAt: string | null;
  vehicle: { id: string; plateNumber: string; ownership: VehicleOwnership } | null;
  route: { id: string; code: string; name: string } | null;
  originHub: { id: string; code: string; name: string };
  destinationHub: { id: string; code: string; name: string };
  canSharePosition: boolean;
  position: TripPosition | null;
};

/** Fleet monitoring: newest position of every active trip inside the operator hub scope. */
export const getFleetPositions = async (
  params: { search?: string; state?: FleetVehicleState } = {},
): Promise<{ items: FleetPosition[]; total: number; generatedAt: string }> => {
  const query = new URLSearchParams();
  setQuery(query, { search: params.search, state: params.state });
  const suffix = query.toString();
  const response = await apiRequest<{
    data: { items: FleetPosition[]; total: number; generatedAt: string };
  }>(`/positions/fleet${suffix ? `?${suffix}` : ''}`);
  return response.data;
};

/** Trips of the signed-in driver; needs trip.position.share only. */
export const getMyDriverTrips = async (): Promise<{
  driverId: string;
  items: DriverTrip[];
  total: number;
  isAdminViewing?: boolean;
}> => {
  const response = await apiRequest<{
    data: { driverId: string; items: DriverTrip[]; total: number; isAdminViewing?: boolean };
  }>('/driver/trips');
  return response.data;
};

export const getTripPositionHistory = async (
  tripId: string,
  params: { from?: string; to?: string; limit?: number } = {},
): Promise<{ tripId: string; limit: number; items: TripPosition[] }> => {
  const query = new URLSearchParams();
  setQuery(query, {
    from: params.from,
    to: params.to,
    limit: params.limit,
  });
  const suffix = query.toString();
  const response = await apiRequest<{
    data: { tripId: string; limit: number; items: TripPosition[] };
  }>(`/trips/${encodeURIComponent(tripId)}/positions${suffix ? `?${suffix}` : ''}`);
  return response.data;
};

/** One hub of the planned journey, with the coordinates the road route is computed from. */
export type TripRouteStop = {
  hubId: string;
  code: string;
  name: string;
  sequence: number;
  latitude: number;
  longitude: number;
};

/**
 * Road route the trip is planned to drive: origin hub → intermediate stops → destination hub.
 * `geometry` is a GeoJSON LineString the map draws directly; it is null when a hub has no
 * coordinates or the routing provider could not answer, and the screen must then show that
 * reason instead of a straight line.
 */
export type TripRoutePlan = {
  /** Null for the create-form preview, which is not a stored trip yet. */
  tripId: string | null;
  planVersion: number | null;
  provider: string;
  cached: boolean;
  distanceM: number | null;
  durationS: number | null;
  origin: TripRouteStop | null;
  destination: TripRouteStop | null;
  stops: TripRouteStop[];
  geometry: { type: 'LineString'; coordinates: [number, number][] } | null;
  /** Set when the route could not be computed; the map shows this text. */
  unavailableReason?: string;
};

export const getTripRoutePlan = async (tripId: string): Promise<TripRoutePlan> => {
  const response = await apiRequest<{ data: TripRoutePlan }>(
    `/trips/${encodeURIComponent(tripId)}/route-plan`,
  );
  return response.data;
};

export type TripPositionRoute = {
  provider: string;
  distanceM: number | null;
  durationS: number | null;
  geometry: { type: 'LineString'; coordinates: [number, number][] } | null;
  unavailableReason?: string;
};

export type TripPositionRouteStatus =
  | { state: 'READY'; route: TripPositionRoute }
  | { state: 'EMPTY'; message: string };

export const getTripRouteFromPosition = async (
  tripId: string,
  position: { latitude: number; longitude: number },
): Promise<TripPositionRoute> => {
  const query = new URLSearchParams({
    latitude: String(position.latitude),
    longitude: String(position.longitude),
  });
  const response = await apiRequest<{ data: TripPositionRoute }>(
    `/trips/${encodeURIComponent(tripId)}/route-from-position?${query.toString()}`,
  );
  return response.data;
};

export const loadTripRouteFromPosition = async (
  tripId: string,
  position: { latitude: number; longitude: number },
): Promise<TripPositionRouteStatus> => {
  try {
    const route = await getTripRouteFromPosition(tripId, position);
    return route.geometry
      ? { state: 'READY', route }
      : {
          state: 'EMPTY',
          message:
            route.unavailableReason ??
            'Không thể tính đường từ vị trí GPS hiện tại đến kho đích.',
        };
  } catch (error) {
    return {
      state: 'EMPTY',
      message: getApiErrorMessage(error, 'Không tải được đường đến kho đích.'),
    };
  }
};

export type TripRoutePlanStatus =
  | { state: 'READY'; plan: TripRoutePlan }
  | { state: 'EMPTY'; message: string };

/** Never throws for a missing route: the map shows the server reason instead of a fake line. */
export const loadTripRoutePlan = async (
  tripId: string,
): Promise<TripRoutePlanStatus> => {
  try {
    const plan = await getTripRoutePlan(tripId);
    return plan.geometry
      ? { state: 'READY', plan }
      : { state: 'EMPTY', message: plan.unavailableReason ?? 'Chưa có tuyến đường dự kiến.' };
  } catch (error) {
    return {
      state: 'EMPTY',
      message: getApiErrorMessage(error, 'Không tải được tuyến đường dự kiến.'),
    };
  }
};

/** Trip resource availability: how the Backend decides a truck/driver may take a trip. */
export type ResourceMode = 'READY' | 'WAITING';

export type ResourceAvailabilityState =
  | 'AVAILABLE'
  | 'WAITING'
  | 'BUSY'
  | 'SCHEDULE_CONFLICT'
  | 'WRONG_HUB'
  | 'INACTIVE';

/** The trip that owns the resource (BUSY/WAITING) or clashes in the schedule. */
export type ConflictTrip = {
  tripId: string;
  tripNumber: string;
  status: string;
  originHubId: string;
  destinationHubId: string;
  resourceState: string | null;
  window: { from: string; to: string };
  /** Chuyến đã quá hạn hoàn thành: cần xác nhận đến/đóng chuyến, không phải chờ thêm. */
  overdue: boolean;
};

export type ResourceAvailability = {
  state: ResourceAvailabilityState;
  /** VEHICLE_BUSY, DRIVER_BUSY, RESOURCE_NOT_READY, SCHEDULE_CONFLICT, VEHICLE_WRONG_HUB, … */
  reasonCode: string | null;
  blockingTrip: ConflictTrip | null;
  conflicts: ConflictTrip[];
};

export type AvailableVehicle = Vehicle & ResourceAvailability & {
  currentHubId: string | null;
  wrongHub: boolean;
};

export type AvailableDriver = Driver & ResourceAvailability;

export type ResourceListResult<T> = {
  mode: ResourceMode;
  window: { from: string; to: string };
  items: T[];
};

export type ResourceListParams = {
  hubId?: string;
  from?: string;
  estimatedMinutes?: number;
  mode?: ResourceMode;
  search?: string;
};

/** Trucks with the state the Backend computed (never guessed on the client). */
export const getAvailableVehicles = async (
  params: ResourceListParams = {},
): Promise<ResourceListResult<AvailableVehicle>> => {
  const response = await apiRequest<{ data: ResourceListResult<AvailableVehicle> }>(
    `/resources/vehicles?${resourceQuery(params)}`,
  );
  return response.data;
};

export const getAvailableDrivers = async (
  params: ResourceListParams = {},
): Promise<ResourceListResult<AvailableDriver>> => {
  const response = await apiRequest<{ data: ResourceListResult<AvailableDriver> }>(
    `/resources/drivers?${resourceQuery(params)}`,
  );
  return response.data;
};

const resourceQuery = (params: ResourceListParams): string => {
  const query = new URLSearchParams();
  setQuery(query, {
    hubId: params.hubId,
    from: params.from,
    estimatedMinutes: params.estimatedMinutes,
    mode: params.mode,
    search: params.search,
  });
  return query.toString();
};

export type ResourceCheckResult = {
  ok: boolean;
  state: ResourceMode;
  canStartNow: boolean;
  reasonCode: string | null;
  window: { from: string; to: string };
  vehicle: (AvailableVehicle & { window?: unknown }) | null;
  driver: (AvailableDriver & { window?: unknown }) | null;
};

/** Dry run of the create guard, so the form can explain the refusal before saving. */
export const checkTripResources = async (input: {
  vehicleId?: string;
  driverId?: string;
  originHubId: string;
  plannedDepartureAt?: string;
  estimatedMinutes?: number;
  mode?: ResourceMode;
  excludeTripId?: string;
}): Promise<ResourceCheckResult> => {
  const response = await apiRequest<{ data: ResourceCheckResult }>('/resources/check', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export type TripResourceState = {
  tripId: string;
  tripNumber: string;
  status: string;
  /** Trạng thái lưu trong DB: READY hoặc WAITING. */
  resourceState: ResourceMode;
  window: { from: string; to: string };
  state: 'READY' | 'WAITING' | 'BLOCKED';
  resourcesReady: boolean;
  canStartLoading: boolean;
  vehicle: AvailableVehicle | null;
  driver: AvailableDriver | null;
  blockingTrip: ConflictTrip | null;
};

export const getTripResourceAvailability = async (
  tripId: string,
): Promise<TripResourceState> => {
  const response = await apiRequest<{ data: TripResourceState }>(
    `/trips/${encodeURIComponent(tripId)}/resource-availability`,
  );
  return response.data;
};

/** Đổi xe/tài xế của chuyến đang PLANNED; Backend kiểm tra lại toàn bộ xung đột. */
export const assignTripResources = async (
  tripId: string,
  input: { vehicleId?: string; driverId?: string; mode?: ResourceMode },
): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(tripId)}/assignment`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

/** Đường chạy dự kiến của lựa chọn chưa lưu (Route + Hub đi/đến) để xem trước trên bản đồ. */
export const getTripRoutePreview = async (params: {
  routeId: string;
  originHubId: string;
  destinationHubId: string;
}): Promise<TripRoutePlan> => {
  const query = new URLSearchParams(params as unknown as Record<string, string>);
  const response = await apiRequest<{ data: TripRoutePlan }>(
    `/trips/route-preview?${query.toString()}`,
  );
  return response.data;
};

/** Preview never throws: a missing route becomes a message instead of a fake line. */
export const loadTripRoutePreview = async (params: {
  routeId: string;
  originHubId: string;
  destinationHubId: string;
}): Promise<TripRoutePlanStatus> => {
  try {
    const plan = await getTripRoutePreview(params);
    return plan.geometry
      ? { state: 'READY', plan }
      : { state: 'EMPTY', message: plan.unavailableReason ?? 'Chưa có tuyến đường dự kiến.' };
  } catch (error) {
    return {
      state: 'EMPTY',
      message: getApiErrorMessage(error, 'Không tải được tuyến đường dự kiến.'),
    };
  }
};

export type TripListParams = TableQueryParams & {
  page?: number;
  pageSize?: number;
  search?: string;
  tripNumber?: string;
  status?: string;
  routeId?: string;
  originHubId?: string;
  destinationHubId?: string;
  vehicleId?: string;
  createdFrom?: string;
  createdTo?: string;
  departureFrom?: string;
  departureTo?: string;
  /** false (default): only working trips; true: only archived trips. */
  archived?: boolean;
};

const setQuery = (
  query: URLSearchParams,
  params: Record<string, string | number | boolean | undefined>,
) => {
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
};

export const getTrips = async (
  params: TripListParams = {},
): Promise<PageResult<Trip>> => {
  const { archived, ...filters } = params;
  const query = new URLSearchParams();
  setQuery(query, filters);
  // The Backend reads any present `archived` value as true (`z.coerce.boolean()`), so the
  // working list is requested by leaving the parameter out and the archive view by `true`.
  if (archived) query.set('archived', 'true');
  const response = await apiRequest<{ data: PageResult<Trip> }>(
    `/trips?${query.toString()}`,
  );
  return response.data;
};

export type TripArchiveResult = {
  /** Trip numbers archived by this call (empty when restoring). */
  archived: string[];
  /** Trip numbers restored by this call (empty when archiving). */
  restored: string[];
  /** Trips the Backend refused, e.g. TRIP_NOT_ARCHIVABLE for a trip that has not finished. */
  skipped: Array<{ tripNumber: string; code: string; status: string }>;
};

/** Bulk archive/restore of finished trips: the list screen sends the checked rows of a page. */
export const archiveTrips = async (
  tripIds: string[],
): Promise<TripArchiveResult> => {
  const response = await apiRequest<{ data: TripArchiveResult }>(
    '/trips/archive',
    { method: 'POST', data: { tripIds } },
  );
  return response.data;
};

export const unarchiveTrips = async (
  tripIds: string[],
): Promise<TripArchiveResult> => {
  const response = await apiRequest<{ data: TripArchiveResult }>(
    '/trips/unarchive',
    { method: 'POST', data: { tripIds } },
  );
  return response.data;
};

export type TripPurgeResult = {
  /** Trip numbers deleted for good by this call. */
  deleted: string[];
  /** Archived trips the Backend kept, each with the reason code it refused. */
  skipped: Array<{ tripNumber: string; code: string; status: string }>;
};

/** Deletes archived trips for good; the Backend keeps any trip that still has documents, packages or GPS history. */
export const purgeTrips = async (
  tripIds: string[],
): Promise<TripPurgeResult> => {
  const response = await apiRequest<{ data: TripPurgeResult }>('/trips/purge', {
    method: 'POST',
    data: { tripIds },
  });
  return response.data;
};

export const getDepartureReadiness = async (
  tripId: string,
): Promise<DepartureReadiness> => {
  const response = await apiRequest<{ data: DepartureReadiness }>(
    `/trips/${encodeURIComponent(tripId)}/departure-readiness`,
  );
  return response.data;
};

/** Downloads the sticker PDF for one or more packages. */
export const fetchPackageLabelsPdf = async (
  packageIds: string[],
  size: { widthMm?: number; heightMm?: number } = {},
): Promise<Blob> =>
  apiRequest<Blob>('/packages/labels.pdf', {
    method: 'POST',
    data: { packageIds, ...size },
    responseType: 'blob',
  });

export const fetchShipmentDocumentPdf = async (shipmentId: string): Promise<Blob> =>
  apiRequest<Blob>(`/shipments/${encodeURIComponent(shipmentId)}/document.pdf`, {
    responseType: 'blob',
  });

export const createTrip = async (input: {
  routeId: string;
  vehicleId: string;
  driverId: string;
  originHubId?: string;
  destinationHubId?: string;
  plannedDepartureAt?: string;
  packageIds?: string[];
  /** READY = chỉ nhận tài nguyên đang rảnh; WAITING = lập chuyến chờ sau chuyến đang bận. */
  resourceMode?: ResourceMode;
}): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>('/trips', {
    method: 'POST',
    data: input,
  });
  return response.data;
};

export const updateTrip = async (
  id: string,
  input: {
    routeId?: string;
    originHubId?: string;
    destinationHubId?: string;
    packageIds: string[];
    plannedDepartureAt?: string | null;
    resourceMode?: ResourceMode;
  },
): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(id)}`,
    { method: 'PATCH', data: input },
  );
  return response.data;
};

export const addTripPackages = async (
  id: string,
  packageIds: string[],
  reason: string,
): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(id)}/packages`,
    { method: 'POST', data: { packageIds, reason } },
  );
  return response.data;
};

export const removeTripPackage = async (
  id: string,
  packageId: string,
): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(id)}/packages/${encodeURIComponent(packageId)}`,
    { method: 'DELETE' },
  );
  return response.data;
};

/** Cancels a trip that has not left yet; the Backend releases the truck and driver. */
export const cancelTrip = async (id: string, reason: string): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(id)}/cancel`,
    { method: 'POST', data: { reason } },
  );
  return response.data;
};

export const startTripLoading = async (id: string): Promise<Trip> => {
  const response = await apiRequest<{ data: Trip }>(
    `/trips/${encodeURIComponent(id)}/start-loading`,
    { method: 'POST' },
  );
  return response.data;
};

export const getTripLoadSummary = async (
  id: string,
): Promise<TripLoadSummary> => {
  const response = await apiRequest<{ data: TripLoadSummary }>(
    `/trips/${encodeURIComponent(id)}/load-summary`,
  );
  return response.data;
};

const createIdempotencyKey = () => `fe-${globalThis.crypto.randomUUID()}`;

export const scanTripLoad = async (
  id: string,
  trackingNumber: string,
): Promise<{
  trackingNumber: string;
  loadedWeightKg: string;
  remainingPayloadKg: string;
  plannedCount: number;
  loadedCount: number;
}> => {
  const response = await apiRequest<{
    data: {
      trackingNumber: string;
      loadedWeightKg: string;
      remainingPayloadKg: string;
      plannedCount: number;
      loadedCount: number;
    };
  }>(
    `/trips/${encodeURIComponent(id)}/scan-load`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': createIdempotencyKey() },
      data: { trackingNumber },
    },
  );
  return response.data;
};

export const arriveTrip = async (id: string): Promise<unknown> => {
  const response = await apiRequest<{ data: unknown }>(
    `/trips/${encodeURIComponent(id)}/arrive`,
    { method: 'POST' },
  );
  return response.data;
};

export const startTripUnloading = async (id: string): Promise<unknown> => {
  const response = await apiRequest<{ data: unknown }>(
    `/trips/${encodeURIComponent(id)}/unloading-session`,
    { method: 'POST' },
  );
  return response.data;
};

export const scanTripUnload = async (
  id: string,
  input: {
    trackingNumber: string;
    warehouseLocationId?: string;
    condition: 'OK' | 'DAMAGED';
    note?: string;
  },
): Promise<{
  trackingNumber: string;
  remainingCount: number;
  manifestCount: number;
  tripStatus: string;
}> => {
  const response = await apiRequest<{
    data: {
      trackingNumber: string;
      remainingCount: number;
      manifestCount: number;
      tripStatus: string;
    };
  }>(
    `/trips/${encodeURIComponent(id)}/scan-unload`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': createIdempotencyKey() },
      data: input,
    },
  );
  return response.data;
};

export const createManifest = async (
  tripId: string,
  packageIds?: string[],
): Promise<Manifest> => {
  const response = await apiRequest<{ data: Manifest }>('/manifests', {
    method: 'POST',
    data: { tripId, ...(packageIds ? { packageIds } : {}) },
  });
  return response.data;
};

export const getManifest = async (id: string): Promise<Manifest> => {
  const response = await apiRequest<{ data: Manifest }>(
    `/manifests/${encodeURIComponent(id)}`,
  );
  return response.data;
};

export const confirmManifest = async (id: string): Promise<Manifest> => {
  const response = await apiRequest<{ data: Manifest }>(
    `/manifests/${encodeURIComponent(id)}/confirm`,
    { method: 'POST' },
  );
  return response.data;
};

export const requestDepartureApproval = async (
  tripId: string,
  reason: string,
): Promise<DepartureApproval> => {
  const response = await apiRequest<{ data: DepartureApproval }>(
    `/trips/${encodeURIComponent(tripId)}/departure-approvals`,
    { method: 'POST', data: { reason } },
  );
  return response.data;
};

export const getDepartureApprovals = async (
  params: { page?: number; pageSize?: number; status?: string } = {},
): Promise<PageResult<DepartureApproval>> => {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.status) query.set('status', params.status);
  const response = await apiRequest<{ data: PageResult<DepartureApproval> }>(
    `/departure-approvals?${query.toString()}`,
  );
  return response.data;
};

export const decideDepartureApproval = async (
  id: string,
  decision: 'approve' | 'reject',
  comment?: string,
): Promise<DepartureApproval> => {
  const response = await apiRequest<{ data: DepartureApproval }>(
    `/departure-approvals/${encodeURIComponent(id)}/${decision}`,
    { method: 'POST', data: comment ? { comment } : {} },
  );
  return response.data;
};

export const departTrip = async (id: string): Promise<{
  tripId: string;
  status: string;
  manifestId: string;
  loadedCount: number;
  plannedCount: number;
}> => {
  const response = await apiRequest<{
    data: {
      tripId: string;
      status: string;
      manifestId: string;
      loadedCount: number;
      plannedCount: number;
    };
  }>(
    `/trips/${encodeURIComponent(id)}/depart`,
    { method: 'POST' },
  );
  return response.data;
};

export const getOperationsSummary = async (params: {
  from?: string;
  to?: string;
} = {}): Promise<OperationsSummary> => {
  const query = new URLSearchParams();
  if (params.from) query.set('from', `${params.from}T00:00:00.000Z`);
  if (params.to) query.set('to', `${params.to}T23:59:59.999Z`);
  const response = await apiRequest<{ data: OperationsSummary }>(
    `/reports/summary?${query.toString()}`,
  );
  return response.data;
};

export const getShipmentCharges = async (shipmentId: string): Promise<FreightCharge[]> => {
  const response = await apiRequest<{ data: FreightCharge[] }>(
    `/shipments/${encodeURIComponent(shipmentId)}/freight-charges`,
  );
  return response.data;
};

export const createShipmentCharge = async (
  shipmentId: string,
  input: {
    code: string;
    description?: string;
    amount: string;
    currency: string;
    dueAt?: string;
  },
): Promise<FreightCharge> => {
  const response = await apiRequest<{ data: FreightCharge }>(
    `/shipments/${encodeURIComponent(shipmentId)}/freight-charges`,
    { method: 'POST', data: input },
  );
  return response.data;
};

export const recordChargePayment = async (
  chargeId: string,
  input: { amount: string; method: string; reference?: string },
): Promise<FreightCharge> => {
  const response = await apiRequest<{ data: FreightCharge }>(
    `/freight-charges/${encodeURIComponent(chargeId)}/payments`,
    { method: 'POST', data: input },
  );
  return response.data;
};

export const getAddressProvinces = async (): Promise<{
  items: AddressProvince[];
  generatedAt: string;
  source: string;
}> => {
  const response = await apiRequest<{
    data: { items: AddressProvince[]; generatedAt: string; source: string };
  }>('/locations/provinces');
  return response.data;
};

export const getAddressWards = async (
  provinceCode: string,
  params: { page?: number; pageSize?: number; search?: string } = {},
): Promise<PageResult<AddressWard> & { province: { code: string; name: string } }> => {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.search) query.set('search', params.search);
  const response = await apiRequest<{
    data: PageResult<AddressWard> & { province: { code: string; name: string } };
  }>(`/locations/provinces/${encodeURIComponent(provinceCode)}/wards?${query}`);
  return response.data;
};

export const resolveAddress = async (
  provinceCode: string,
  wardCode: string,
): Promise<{
  province: { code: string; name: string };
  ward: AddressWard;
  fullAddress: string;
}> => {
  const query = new URLSearchParams({ provinceCode, wardCode });
  const response = await apiRequest<{
    data: {
      province: { code: string; name: string };
      ward: AddressWard;
      fullAddress: string;
    };
  }>(`/locations/resolve?${query}`);
  return response.data;
};

export const getAddressWard = async (
  provinceCode: string,
  wardCode: string,
): Promise<{
  province: { code: string; name: string };
  ward: AddressWard;
  fullAddress: string;
}> => {
  const response = await apiRequest<{
    data: {
      province: { code: string; name: string };
      ward: AddressWard;
      fullAddress: string;
    };
  }>(
    `/locations/provinces/${encodeURIComponent(provinceCode)}/wards/${encodeURIComponent(wardCode)}`,
  );
  return response.data;
};

export const refreshAddressData = async () => {
  const response = await apiRequest<{ data: Awaited<ReturnType<typeof getAddressProvinces>> }>(
    '/locations/refresh',
    { method: 'POST' },
  );
  return response.data;
};

export type PlacePrediction = {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
};

export type PlaceDetail = {
  placeId: string;
  name: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  province?: string;
};

export type ReverseGeocodeResult = {
  formattedAddress: string;
  latitude: number;
  longitude: number;
  name?: string;
  province?: string;
};

export const searchPlaces = async (input: string): Promise<PlacePrediction[]> => {
  const query = new URLSearchParams({ input: input.trim() });
  const response = await apiRequest<{ data: PlacePrediction[] }>(
    `/locations/places/autocomplete?${query.toString()}`,
  );
  return response.data;
};

export const getPlaceDetail = async (placeId: string): Promise<PlaceDetail> => {
  const query = new URLSearchParams({ placeId: placeId.trim() });
  const response = await apiRequest<{ data: PlaceDetail }>(
    `/locations/places/detail?${query.toString()}`,
  );
  return response.data;
};

export const reverseGeocodePlace = async (
  lat: number,
  lng: number,
): Promise<ReverseGeocodeResult> => {
  const query = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  const response = await apiRequest<{ data: ReverseGeocodeResult }>(
    `/locations/places/reverse?${query.toString()}`,
  );
  return response.data;
};

export const logout = async (): Promise<void> => {
  const refreshToken = getRefreshToken();
  try {
    if (refreshToken) {
      await apiRequest<void>('/auth/logout', {
        method: 'POST',
        data: { refreshToken },
      });
    }
  } finally {
    clearAuthTokens();
  }
};

export type PublicInquiryItem = {
  id: string;
  type: 'QUOTE' | 'CONSULTATION' | 'CONTACT';
  contactName: string;
  phone: string;
  email?: string | null;
  companyName?: string | null;
  serviceType?: string | null;
  origin?: string | null;
  destination?: string | null;
  weightKg?: string | null;
  notes?: string | null;
  createdAt: string;
};

export type ListInquiriesParams = {
  page?: number;
  pageSize?: number;
  type?: 'QUOTE' | 'CONSULTATION' | 'CONTACT';
  search?: string;
};

export const getPublicInquiries = async (
  params?: ListInquiriesParams,
): Promise<{
  items: PublicInquiryItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}> => {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.pageSize) query.set('pageSize', String(params.pageSize));
  if (params?.type) query.set('type', params.type);
  if (params?.search) query.set('search', params.search);

  const qs = query.toString();
  const response = await apiRequest<{
    data: {
      items: PublicInquiryItem[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    };
  }>(`/inquiries${qs ? `?${qs}` : ''}`);
  return response.data;
};

/** Exports every matching package, not just the current page. */
export const fetchPackagesExcel = (params: Record<string, string | number | undefined> = {}, ids?: string[]): Promise<Blob> => {
  const query = new URLSearchParams();
  setQuery(query, params);
  return apiRequest<Blob>(`/reports/packages.xlsx?${query.toString()}`, { responseType: 'blob', ...(ids?.length ? { method: 'POST', data: { ids } } : {}) });
};
export const fetchTripExcel = (id: string): Promise<Blob> =>
  apiRequest<Blob>(`/reports/trips/${encodeURIComponent(id)}.xlsx`, { responseType: 'blob' });

export type PublicInquiryInput = {
  type: PublicInquiryItem['type']; contactName: string; phone: string; email?: string;
  companyName?: string; serviceType?: string; origin?: string; destination?: string;
  weightKg?: string; volumeCbm?: string; packageCount?: number; notes?: string;
};
export const getPublicInquiry = async (id: string): Promise<PublicInquiryItem> =>
  (await apiRequest<{ data: PublicInquiryItem }>(`/inquiries/${encodeURIComponent(id)}`)).data;
export const createAdminInquiry = async (data: PublicInquiryInput): Promise<{ requestId: string }> =>
  (await apiRequest<{ data: { requestId: string } }>('/admin/inquiries', { method: 'POST', data })).data;
export const updatePublicInquiry = async (id: string, data: PublicInquiryInput): Promise<PublicInquiryItem> =>
  (await apiRequest<{ data: PublicInquiryItem }>(`/inquiries/${encodeURIComponent(id)}`, { method: 'PUT', data })).data;
export const deletePublicInquiry = async (id: string): Promise<void> => {
  await apiRequest(`/inquiries/${encodeURIComponent(id)}`, { method: 'DELETE' });
};
