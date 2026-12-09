import { fetchTripExcel } from '@/services/ankhanh/api';
import { downloadFile } from '@/services/ankhanh/download';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CarOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  FileExcelOutlined,
  InboxOutlined,
  InfoCircleOutlined,
  PlusOutlined,
  PrinterOutlined,
  SyncOutlined,
  TruckOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation, useModel } from '@umijs/max';
import { TripRoutePreview } from '@/components/TripRoutePreview';
import { TripLiveMap } from './components/TripLiveMap';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Descriptions,
  Divider,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Steps,
  Statistic,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { QRCodeSVG } from 'qrcode.react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import dayjs from 'dayjs';
import {
  addTripPackages,
  archiveTrips,
  arriveTrip,
  type AvailableDriver,
  type AvailableVehicle,
  cancelTrip,
  checkTripResources,
  createDriver,
  createRoute,
  createTrip,
  createVehicle,
  type DepartureApproval,
  type DepartureReadiness,
  fetchPackageLabelsPdf,
  getDepartureReadiness,
  updateRoute,
  type Driver,
  decideDepartureApproval,
  departTrip,
  getApiErrorMessage,
  getAvailableDrivers,
  getAvailableVehicles,
  getDepartureApprovals,
  getDrivers,
  getEligiblePackages,
  getTripPlanningCandidates,
  getLinkableDriverUsers,
  getHubs,
  getRoutes,
  getTrip,
  getTripLoadSummary,
  getTrips,
  getVehicles,
  type Hub,
  type LogisticsRoute,
  removeTripPackage,
  requestDepartureApproval,
  type ResourceCheckResult,
  type ResourceMode,
  type Package as ShipmentPackage,
  startTripLoading,
  startTripUnloading,
  type Trip,
  type TripArchiveResult,
  purgeTrips,
  type TripLoadSummary,
  type Vehicle,
  type VehicleOwnership,
  unarchiveTrips,
  updateDriver,
  updateTrip,
  updateVehicle,
  VEHICLE_OWNERSHIP_LABEL,
  type DriverAccount,
} from '@/services/ankhanh/api';
import { describeDepartureBlockers } from '@/services/ankhanh/departure';
import { openDocument } from '@/services/ankhanh/download';
import { sortStateFromAntd } from '@/services/ankhanh/table';
import {
  describeSkippedPurges,
  describeSkippedTrips,
  isTripArchivable,
  TRIP_ARCHIVE_HINT,
  TRIP_PURGE_CONFIRM_WORD,
} from './components/tripArchive';
import {
  describeResourceCheckFailure,
  describeResourceError,
} from './components/tripResourceMessages';
import { TripResourcePanel } from './components/TripResourcePanel';
import { useRoutePreview } from './hooks/useRoutePreview';
import {
  driverLabel,
  isSelectable,
  resourceOptionLabel,
  vehicleLabel,
} from './utils/tripResources';
import { isPackagePlannable } from './utils/planning';
import {
  buildLoadingUrl,
  buildUnloadingUrl,
  getLastLoadingTripId,
} from './loading/utils/tracking';

type VehicleForm = {
  plateNumber: string;
  type: string;
  ownership: VehicleOwnership;
  maxPayloadKg: string;
  /** Hub the truck is parked at; an empty value clears the stored position. */
  currentHubId?: string | null;
};
type DriverForm = {
  code: string;
  fullName: string;
  phone?: string;
  licenseNumber?: string;
  userId?: string;
};
type RouteForm = {
  code: string;
  name: string;
  originHubId: string;
  destinationHubId: string;
  distanceKm?: string;
  estimatedMinutes?: number;
};

type TripSort = { sortBy?: string; sortOrder?: 'asc' | 'desc' };
type TripAdvancedFilters = {
  tripNumber?: string;
  routeId?: string;
  originHubId?: string;
  destinationHubId?: string;
  vehicleId?: string;
  createdRange?: [string, string];
  departureRange?: [string, string];
};
type TripColumnKey =
  | 'tripNumber'
  | 'route'
  | 'vehicle'
  | 'driver'
  | 'packageCount'
  | 'status'
  | 'createdAt'
  | 'plannedDepartureAt'
  | 'originHub'
  | 'destinationHub'
  | 'id';
const DEFAULT_TRIP_COLUMNS: TripColumnKey[] = [
  'tripNumber',
  'route',
  'vehicle',
  'driver',
  'packageCount',
  'status',
];

/** Route stops must be ordered and must keep the chosen origin/destination as the endpoints. */
const buildRouteStops = (
  originHubId: string,
  destinationHubId: string,
  intermediateHubIds: string[],
  plannedMinutes: Record<string, number> = {},
) => {
  const stop = (hubId: string, sequence: number) => ({
    hubId,
    sequence,
    plannedMinutes: plannedMinutes[hubId],
  });
  return [
    stop(originHubId, 1),
    ...intermediateHubIds.map((hubId, index) => stop(hubId, index + 2)),
    stop(destinationHubId, intermediateHubIds.length + 2),
  ];
};
type TripForm = {
  routeId: string;
  vehicleId: string;
  driverId: string;
  originHubId: string;
  destinationHubId: string;
  plannedDepartureAt?: string;
  packageIds?: string[];
  /** READY = the trip needs resources that are free now; WAITING = it queues behind a busy one. */
  resourceMode?: ResourceMode;
};

/** READY only accepts a resource that is free now; WAITING also accepts one that is queued. */
const isResourceSelectable = (
  availability: AvailableVehicle | AvailableDriver,
  mode: ResourceMode,
): boolean =>
  mode === 'READY'
    ? availability.state === 'AVAILABLE'
    : isSelectable(availability);

/** `datetime-local` input value → ISO instant; a half-typed value is not a date yet. */
const isoFromLocalInput = (value?: string): string | undefined => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
};

const localInputFromIso = (value?: string | null): string | undefined =>
  value ? dayjs(value).format('YYYY-MM-DDTHH:mm') : undefined;

const TMS_TAB_BY_TAG: Record<string, string> = {
  'phuong-tien': 'vehicles',
  'tai-xe': 'drivers',
  'tuyen-duong': 'routes',
  'chuyen-xe': 'trips',
};
const TMS_TAG_BY_TAB: Record<string, string> = {
  vehicles: 'phuong-tien',
  drivers: 'tai-xe',
  routes: 'tuyen-duong',
  trips: 'chuyen-xe',
};

const TmsPage: React.FC = () => {
  const location = useLocation();
  const { initialState } = useModel('@@initialState');
  const { message } = App.useApp();
  const [vehicleForm] = Form.useForm<VehicleForm>();
  const [driverForm] = Form.useForm<DriverForm>();
  const [routeForm] = Form.useForm<RouteForm>();
  const [tripForm] = Form.useForm<TripForm>();
  const [cancelForm] = Form.useForm<{ reason: string }>();
  const [purgeForm] = Form.useForm<{ confirm: string }>();
  const purgeConfirmInput = Form.useWatch('confirm', purgeForm);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [routes, setRoutes] = useState<LogisticsRoute[]>([]);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [vehiclePage, setVehiclePage] = useState(1);
  const [vehicleTotal, setVehicleTotal] = useState(0);
  const [driverPage, setDriverPage] = useState(1);
  const [driverTotal, setDriverTotal] = useState(0);
  const [routePage, setRoutePage] = useState(1);
  const [routeTotal, setRouteTotal] = useState(0);
  const [trip, setTrip] = useState<Trip>();
  const [editingTrip, setEditingTrip] = useState<Trip>();
  const [tripSearchId, setTripSearchId] = useState('');
  const [tripList, setTripList] = useState<Trip[]>([]);
  const [tripPage, setTripPage] = useState(1);
  const [tripTotal, setTripTotal] = useState(0);
  const [tripListSearch, setTripListSearch] = useState('');
  const [tripSearchDraft, setTripSearchDraft] = useState('');
  const [tripListStatus, setTripListStatus] = useState<string>();
  const [tripArchivedView, setTripArchivedView] = useState(false);
  const [tripSelectedKeys, setTripSelectedKeys] = useState<React.Key[]>([]);
  const [tripArchiving, setTripArchiving] = useState(false);
  const [tripPurgeOpen, setTripPurgeOpen] = useState(false);
  const [tripPurging, setTripPurging] = useState(false);
  const [tripAdvancedFilters, setTripAdvancedFilters] =
    useState<TripAdvancedFilters>({});
  const [tripFilterDraft, setTripFilterDraft] =
    useState<TripAdvancedFilters>({});
  const [tripSettingsOpen, setTripSettingsOpen] = useState(false);
  const [tripVisibleColumns, setTripVisibleColumns] =
    useState<TripColumnKey[]>([]);
  const [tripVisibleColumnsDraft, setTripVisibleColumnsDraft] = useState<
    TripColumnKey[]
  >([]);
  const [tripSort, setTripSort] = useState<TripSort>({
    sortBy: 'createdAt',
    sortOrder: 'desc',
  });
  const [readiness, setReadiness] = useState<DepartureReadiness>();
  const [vehicleSort, setVehicleSort] = useState<TripSort>({
    sortBy: 'plateNumber',
    sortOrder: 'asc',
  });
  const [routeStops, setRouteStops] = useState<string[]>([]);
  const [routeStopMinutes, setRouteStopMinutes] = useState<
    Record<string, number>
  >({});
  const [editingRoute, setEditingRoute] = useState<LogisticsRoute>();
  // A route with trips keeps its frozen stop plan; the form only allows metadata edits.
  const routeInUse = editingRoute?._count?.trips ?? 0;
  const selectedRouteOriginHubId = Form.useWatch('originHubId', routeForm);
  const selectedRouteDestinationHubId =
    Form.useWatch('destinationHubId', routeForm);
  const routeHubOptions = useMemo(
    () =>
      hubs.map((hub) => ({ value: hub.id, label: `${hub.name} (${hub.code})` })),
    [hubs],
  );
  /** Only active hubs may be stored as a truck position; the Backend rejects the rest. */
  const activeHubOptions = useMemo(
    () =>
      hubs
        .filter((hub) => hub.isActive)
        .map((hub) => ({ value: hub.id, label: `${hub.name} (${hub.code})` })),
    [hubs],
  );
  const routeDestinationOptions = useMemo(
    () =>
      routeHubOptions.filter(
        (option) => option.value !== selectedRouteOriginHubId,
      ),
    [routeHubOptions, selectedRouteOriginHubId],
  );
  const [scrollToTripDetails, setScrollToTripDetails] = useState(false);
  const [approvals, setApprovals] = useState<DepartureApproval[]>([]);
  const [approvalPage, setApprovalPage] = useState(1);
  const [approvalTotal, setApprovalTotal] = useState(0);
  const [approvalReason, setApprovalReason] = useState('');
  const [approvalComment, setApprovalComment] = useState('');
  const [loadSummary, setLoadSummary] = useState<TripLoadSummary>();
  const [addPackageId, setAddPackageId] = useState('');
  const [addPackageReason, setAddPackageReason] = useState('');
  const [eligiblePackages, setEligiblePackages] = useState<ShipmentPackage[]>(
    [],
  );
  const [packageChoices, setPackageChoices] = useState<ShipmentPackage[]>([]);
  const [packageChoicesPage, setPackageChoicesPage] = useState(0);
  const [packageChoicesTotal, setPackageChoicesTotal] = useState(0);
  const [packageChoicesSearch, setPackageChoicesSearch] = useState('');
  const [packageCache, setPackageCache] = useState<
    Record<string, ShipmentPackage>
  >({});
  const [packageChoicesLoading, setPackageChoicesLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exportingTripId, setExportingTripId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle>();
  const [driverOpen, setDriverOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver>();
  const [linkableAccounts, setLinkableAccounts] = useState<DriverAccount[]>([]);
  const [linkableAccountsLoading, setLinkableAccountsLoading] =
    useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [tripOpen, setTripOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [availableVehicles, setAvailableVehicles] = useState<
    AvailableVehicle[]
  >([]);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>(
    [],
  );
  const [resourceLoading, setResourceLoading] = useState(false);
  const [_resourceWindow, setResourceWindow] = useState<{
    from: string;
    to: string;
  }>();
  const [resourceCheck, setResourceCheck] = useState<ResourceCheckResult>();
  const packageSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const packageSearchRequest = useRef(0);
  const packageContext = useRef<string | undefined>(undefined);
  const eligibleSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const eligibleSearchRequest = useRef(0);
  const resourceSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const resourceRequest = useRef(0);
  const tripDetailsRef = useRef<HTMLDivElement>(null);

  const permissions = useMemo(
    () =>
      new Set(initialState?.currentUser?.permissions.map(({ code }) => code)),
    [initialState?.currentUser?.permissions],
  );
  const canReadVehicles = permissions.has('fleet.vehicle.read');
  const canCreateVehicle = permissions.has('fleet.vehicle.create');
  const canUpdateVehicle =
    permissions.has('fleet.vehicle.update') ||
    permissions.has('fleet.vehicle.create') ||
    permissions.has('tms:manage');
  const canReadDrivers = permissions.has('fleet.driver.read');
  const canCreateDriver = permissions.has('fleet.driver.create');
  const canUpdateDriver = permissions.has('fleet.driver.update');
  const canReadRoutes = permissions.has('route.read');
  const canCreateRoute = permissions.has('route.create');
  const canUpdateRoute = permissions.has('route.update');
  const canReadTrips = permissions.has('trip.read');
  const canReadPackages = permissions.has('package.read');
  const canExportTrip = canReadTrips && canReadPackages;
  const canCreateTrip = permissions.has('trip.create');
  const canUpdateTrip = permissions.has('trip.update');
  const canPlanTrip = permissions.has('trip.plan');
  const canEditTripPackages = canReadPackages && canPlanTrip;
  const canStartLoading = permissions.has('trip.start-loading');
  const canArriveTrip = permissions.has('trip.arrive');
  const canUnloadTrip = permissions.has('trip.unload');
  const canReadTripPosition = permissions.has('trip.position.read');
  const canRequestDeparture = permissions.has('trip.departure.request');
  const canApproveDeparture = permissions.has('trip.departure.approve');
  const canDepartTrip = permissions.has('trip.depart');
  const canCancelTrip =
    permissions.has('trip.cancel') || permissions.has('tms:manage');
  const canArchiveTrip =
    permissions.has('trip.archive') || permissions.has('tms:manage');
  const canPurgeTrip =
    permissions.has('trip.purge') || permissions.has('tms:manage');
  const availableTmsTabs = [
    ...(canReadVehicles || canCreateVehicle || canUpdateVehicle ? ['vehicles'] : []),
    ...(canReadDrivers || canCreateDriver || canUpdateDriver ? ['drivers'] : []),
    ...(canReadRoutes || canCreateRoute ? ['routes'] : []),
    ...(canReadTrips || canCreateTrip ? ['trips'] : []),
  ];
  const requestedTab =
    TMS_TAB_BY_TAG[new URLSearchParams(location.search).get('tag') ?? ''];
  const activeTmsTab = availableTmsTabs.includes(requestedTab)
    ? requestedTab
    : availableTmsTabs.includes('trips')
      ? 'trips'
      : availableTmsTabs[0];
  useEffect(() => {
    if (!activeTmsTab) return;
    const params = new URLSearchParams(location.search);
    const tag = TMS_TAG_BY_TAB[activeTmsTab];
    if (params.get('tag') === tag) return;
    params.set('tag', tag);
    history.replace(
      `${location.pathname}?${params.toString()}${location.hash}`,
    );
  }, [activeTmsTab, location.hash, location.pathname, location.search]);
  const selectedRouteId = Form.useWatch('routeId', tripForm);
  const selectedOriginHubId = Form.useWatch('originHubId', tripForm);
  const selectedDestinationHubId = Form.useWatch('destinationHubId', tripForm);
  const selectedDepartureAt: string | undefined = Form.useWatch(
    'plannedDepartureAt',
    tripForm,
  );
  const selectedResourceMode: ResourceMode =
    Form.useWatch('resourceMode', tripForm) ?? 'READY';
  const _selectedResourceVehicleId: string | undefined = Form.useWatch(
    'vehicleId',
    tripForm,
  );
  const _selectedResourceDriverId: string | undefined = Form.useWatch(
    'driverId',
    tripForm,
  );
  const selectedRoute = useMemo(
    () => routes.find((route) => route.id === selectedRouteId),
    [routes, selectedRouteId],
  );
  const routeStopOptions = useMemo(
    () =>
      [...(selectedRoute?.stops ?? [])].sort(
        (left, right) => left.sequence - right.sequence,
      ),
    [selectedRoute],
  );
  const destinationStopOptions = useMemo(() => {
    const origin = routeStopOptions.find(
      (stop) => stop.hubId === selectedOriginHubId,
    );
    return origin
      ? routeStopOptions.filter((stop) => stop.sequence > origin.sequence)
      : routeStopOptions;
  }, [routeStopOptions, selectedOriginHubId]);
  // The preview loads only while the trip is being composed, once Route + Hub đi + Hub đến are set.
  const routePreview = useRoutePreview(
    {
      routeId: selectedRouteId,
      originHubId: selectedOriginHubId,
      destinationHubId: selectedDestinationHubId,
    },
    tripOpen,
  );
  const loadingUrl = trip ? buildLoadingUrl(trip.id) : '';
  const unloadingUrl = trip ? buildUnloadingUrl(trip.id) : '';
  const lastLoadingTripId = getLastLoadingTripId();
  const handleRouteChange = (routeId: string) => {
    const route = routes.find((candidate) => candidate.id === routeId);
    if (route) {
      tripForm.setFieldsValue({
        originHubId: route.originHubId,
        destinationHubId: route.destinationHubId,
      });
    }
  };
  const handleOriginHubChange = (hubId: string) => {
    const origin = routeStopOptions.find((stop) => stop.hubId === hubId);
    const nextStop = routeStopOptions.find(
      (stop) => !origin || stop.sequence > origin.sequence,
    );
    tripForm.setFieldsValue({ destinationHubId: nextStop?.hubId });
  };

  /**
   * Trucks and drivers with the state the Backend computed for this trip's own window
   * (Hub đi + giờ khởi hành + thời gian dự kiến của tuyến). Never guessed on the client.
   */
  const loadResourceAvailability = useCallback(
    async (input: {
      hubId: string;
      from?: string;
      estimatedMinutes?: number;
      mode: ResourceMode;
    }) => {
      const requestId = ++resourceRequest.current;
      setResourceLoading(true);
      try {
        const [vehicleResult, driverResult] = await Promise.all([
          getAvailableVehicles(input),
          getAvailableDrivers(input),
        ]);
        if (requestId !== resourceRequest.current) return;
        setAvailableVehicles(vehicleResult.items);
        setAvailableDrivers(driverResult.items);
        setResourceWindow(vehicleResult.window);
      } catch (error) {
        if (requestId === resourceRequest.current) {
          setAvailableVehicles([]);
          setAvailableDrivers([]);
          setResourceWindow(undefined);
          message.error(
            getApiErrorMessage(error, 'Không thể tải tình trạng xe và tài xế.'),
          );
        }
      } finally {
        if (requestId === resourceRequest.current) setResourceLoading(false);
      }
    },
    [message],
  );

  // Route/Hub/departure time move the window, so availability is re-read after typing stops.
  useEffect(() => {
    if (!tripOpen || !selectedOriginHubId || editingTrip) {
      setAvailableVehicles([]);
      setAvailableDrivers([]);
      setResourceWindow(undefined);
      setResourceCheck(undefined);
      return;
    }
    if (resourceSearchTimer.current) clearTimeout(resourceSearchTimer.current);
    const from = isoFromLocalInput(selectedDepartureAt);
    const estimatedMinutes = selectedRoute?.estimatedMinutes ?? undefined;
    resourceSearchTimer.current = setTimeout(() => {
      setResourceCheck(undefined);
      void loadResourceAvailability({
        hubId: selectedOriginHubId,
        from,
        estimatedMinutes,
        mode: selectedResourceMode,
      });
    }, 400);
    return () => {
      if (resourceSearchTimer.current) {
        clearTimeout(resourceSearchTimer.current);
      }
    };
  }, [
    loadResourceAvailability,
    selectedDepartureAt,
    selectedDestinationHubId,
    selectedOriginHubId,
    selectedResourceMode,
    selectedRoute?.estimatedMinutes,
    editingTrip,
    tripOpen,
  ]);

  // A resource that is no longer selectable in the current window leaves the form.
  useEffect(() => {
    if (!tripOpen || resourceLoading || editingTrip) return;
    const vehicleId = tripForm.getFieldValue('vehicleId') as string | undefined;
    const vehicleValid =
      !vehicleId ||
      !availableVehicles.length ||
      availableVehicles.some(
        (vehicle) =>
          vehicle.id === vehicleId &&
          isResourceSelectable(vehicle, selectedResourceMode),
      );
    if (!vehicleValid) tripForm.setFieldValue('vehicleId', undefined);
    const driverId = tripForm.getFieldValue('driverId') as string | undefined;
    const driverValid =
      !driverId ||
      !availableDrivers.length ||
      availableDrivers.some(
        (driver) =>
          driver.id === driverId &&
          isResourceSelectable(driver, selectedResourceMode),
      );
    if (!driverValid) tripForm.setFieldValue('driverId', undefined);
  }, [
    availableDrivers,
    availableVehicles,
    resourceLoading,
    selectedResourceMode,
    tripForm,
    tripOpen,
    editingTrip,
  ]);

  const loadTrips = useCallback(
    async (
      page = 1,
      overrides: {
        search?: string;
        status?: string | null;
        sortBy?: string;
        sortOrder?: 'asc' | 'desc';
        filters?: TripAdvancedFilters;
      } = {},
    ) => {
      if (!canReadTrips) return;
      const search = overrides.search ?? tripListSearch;
      const status =
        overrides.status !== undefined
          ? overrides.status || undefined
          : tripListStatus;
      const sortBy = overrides.sortBy ?? tripSort.sortBy;
      const sortOrder = overrides.sortOrder ?? tripSort.sortOrder;
      const filters = overrides.filters ?? tripAdvancedFilters;
      setLoading(true);
      try {
        const result = await getTrips({
          page,
          pageSize: 10,
          search: search.trim() || undefined,
          status,
          tripNumber: filters.tripNumber?.trim() || undefined,
          routeId: filters.routeId,
          originHubId: filters.originHubId,
          destinationHubId: filters.destinationHubId,
          vehicleId: filters.vehicleId,
          createdFrom: filters.createdRange?.[0],
          createdTo: filters.createdRange?.[1],
          departureFrom: filters.departureRange?.[0],
          departureTo: filters.departureRange?.[1],
          sortBy,
          sortOrder,
          archived: tripArchivedView,
        });
        setTripList(result.items);
        setTripTotal(result.total);
        setTripPage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách chuyến.'),
        );
      } finally {
        setLoading(false);
      }
    },
    [
      canReadTrips,
      message,
      tripAdvancedFilters,
      tripSort.sortBy,
      tripSort.sortOrder,
      tripArchivedView,
      tripListSearch,
      tripListStatus,
    ],
  );

  const loadApprovals = useCallback(
    async (page = 1) => {
      if (!canApproveDeparture) return;
      try {
        const result = await getDepartureApprovals({
          page,
          pageSize: 20,
          status: 'PENDING',
        });
        setApprovals(result.items);
        setApprovalPage(result.page);
        setApprovalTotal(result.total);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải yêu cầu duyệt xuất chuyến.'),
        );
      }
    },
    [canApproveDeparture, message],
  );

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

  useEffect(() => {
    void loadApprovals();
  }, [loadApprovals]);

  const loadVehiclePage = useCallback(
    async (
      page: number,
      sort: { sortBy?: string; sortOrder?: 'asc' | 'desc' } = vehicleSort,
    ) => {
      try {
        const result = await getVehicles(page, 25, {
          sortBy: sort.sortBy,
          sortOrder: sort.sortOrder,
        });
        setVehicles(result.items);
        setVehicleTotal(result.total);
        setVehiclePage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách phương tiện.'),
        );
      }
    },
    [message],
  );

  const loadDriverPage = useCallback(
    async (page: number) => {
      try {
        const result = await getDrivers(page, 25);
        setDrivers(result.items);
        setDriverTotal(result.total);
        setDriverPage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách tài xế.'),
        );
      }
    },
    [message],
  );

  const loadRoutePage = useCallback(
    async (page: number) => {
      try {
        const result = await getRoutes(page, 25);
        setRoutes(result.items);
        setRouteTotal(result.total);
        setRoutePage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách tuyến.'),
        );
      }
    },
    [message],
  );

  const loadPackageChoices = useCallback(
    async (
      search = '',
      page = 1,
      append = false,
      requestId?: number,
    ) => {
      const activeRequestId = requestId ?? ++packageSearchRequest.current;
      if (!canReadPackages) return;
      if (!selectedRouteId || !selectedOriginHubId || !selectedDestinationHubId) {
        setPackageChoices([]);
        setPackageChoicesLoading(false);
        return;
      }
      setPackageChoicesLoading(true);
      try {
        const result = await getTripPlanningCandidates({
          routeId: selectedRouteId,
          originHubId: selectedOriginHubId,
          destinationHubId: selectedDestinationHubId,
        }, {
          page,
          pageSize: 50,
          search: search.trim() || undefined,
        });
        if (activeRequestId !== packageSearchRequest.current) return;
        setPackageChoices((current) => {
          if (!append) return result.items;
          const next = new Map(current.map((parcel) => [parcel.id, parcel]));
          for (const parcel of result.items) {
            next.set(parcel.id, parcel);
          }
          return [...next.values()];
        });
        setPackageChoicesPage(result.page);
        setPackageChoicesTotal(result.total);
        setPackageCache((current) => ({
          ...current,
          ...Object.fromEntries(
            result.items.map((parcel) => [parcel.id, parcel]),
          ),
        }));
      } catch (error) {
        if (activeRequestId === packageSearchRequest.current) {
          message.error(
            getApiErrorMessage(error, 'Không thể tải danh sách kiện hàng.'),
          );
        }
      } finally {
        if (activeRequestId === packageSearchRequest.current) {
          setPackageChoicesLoading(false);
        }
      }
    },
    [
      canReadPackages,
      message,
      selectedDestinationHubId,
      selectedOriginHubId,
      selectedRouteId,
    ],
  );

  const searchPackageChoices = useCallback(
    (search: string) => {
      if (packageSearchTimer.current) clearTimeout(packageSearchTimer.current);
      setPackageChoicesSearch(search);
      setPackageChoicesPage(0);
      setPackageChoices([]);
      setPackageChoicesTotal(0);
      const requestId = ++packageSearchRequest.current;
      setPackageChoicesLoading(true);
      packageSearchTimer.current = setTimeout(() => {
        packageSearchTimer.current = undefined;
        void loadPackageChoices(search, 1, false, requestId);
      }, 300);
    },
    [loadPackageChoices],
  );

  const loadMorePackageChoices = useCallback(() => {
    if (
      packageChoicesLoading ||
      packageChoicesPage * 50 >= packageChoicesTotal ||
      packageChoicesPage === 0
    ) {
      return;
    }
    void loadPackageChoices(
      packageChoicesSearch,
      packageChoicesPage + 1,
      true,
    );
  }, [
    loadPackageChoices,
    packageChoicesLoading,
    packageChoicesPage,
    packageChoicesSearch,
    packageChoicesTotal,
  ]);

  useEffect(() => {
    const context = [
      selectedRouteId ?? '',
      selectedOriginHubId ?? '',
      selectedDestinationHubId ?? '',
    ].join(':');
    if (packageContext.current && packageContext.current !== context) {
      const selectedIds: string[] = tripForm.getFieldValue('packageIds') ?? [];
      const validIds = selectedIds.filter((id) => {
        const parcel = packageCache[id];
        return (
          parcel &&
          isPackagePlannable(parcel, {
            routeId: selectedRouteId,
            loadingHubId: selectedOriginHubId,
          })
        );
      });
      tripForm.setFieldValue('packageIds', validIds);
    }
    packageContext.current = context;
  }, [
    packageCache,
    selectedDestinationHubId,
    selectedOriginHubId,
    selectedRouteId,
    tripForm,
  ]);

  useEffect(() => {
    if (packageSearchTimer.current) {
      clearTimeout(packageSearchTimer.current);
      packageSearchTimer.current = undefined;
    }
    const requestId = ++packageSearchRequest.current;
    setPackageChoices([]);
    setPackageChoicesPage(0);
    setPackageChoicesTotal(0);
    setPackageChoicesSearch('');
    if (
      tripOpen &&
      canEditTripPackages &&
      selectedRouteId &&
      selectedOriginHubId &&
      selectedDestinationHubId
    ) {
      void loadPackageChoices('', 1, false, requestId);
    } else {
      setPackageChoicesLoading(false);
    }
  }, [
    canEditTripPackages,
    loadPackageChoices,
    selectedDestinationHubId,
    selectedOriginHubId,
    selectedRouteId,
    tripOpen,
    editingTrip,
  ]);

  /**
   * Packages the backend would accept on the open trip right now, so the "add package" picker
   * cannot offer a package that the plan step would reject.
   */
  const loadEligiblePackages = useCallback(
    async (tripId: string, search = '') => {
      if (!canReadPackages) return;
      const requestId = ++eligibleSearchRequest.current;
      setPackageChoicesLoading(true);
      try {
        const result = await getEligiblePackages(tripId, {
          page: 1,
          pageSize: 50,
          search: search.trim() || undefined,
        });
        if (requestId !== eligibleSearchRequest.current) return;
        setEligiblePackages(result.items);
        setPackageCache((current) => ({
          ...current,
          ...Object.fromEntries(
            result.items.map((parcel) => [parcel.id, parcel]),
          ),
        }));
      } catch (error) {
        if (requestId === eligibleSearchRequest.current) {
          message.error(
            getApiErrorMessage(
              error,
              'Không thể tải danh sách kiện đủ điều kiện.',
            ),
          );
        }
      } finally {
        if (requestId === eligibleSearchRequest.current) {
          setPackageChoicesLoading(false);
        }
      }
    },
    [canReadPackages, message],
  );

  const searchEligiblePackages = (search: string) => {
    if (!trip) return;
    if (eligibleSearchTimer.current) clearTimeout(eligibleSearchTimer.current);
    eligibleSearchTimer.current = setTimeout(() => {
      void loadEligiblePackages(trip.id, search);
    }, 300);
  };

  useEffect(() => {
    if (trip && trip.status === 'PLANNED' && canReadPackages) {
      void loadEligiblePackages(trip.id);
    }
  }, [canReadPackages, loadEligiblePackages, trip]);

  useEffect(
    () => () => {
      if (eligibleSearchTimer.current) clearTimeout(eligibleSearchTimer.current);
      eligibleSearchRequest.current += 1;
    },
    [],
  );

  useEffect(
    () => () => {
      if (packageSearchTimer.current) clearTimeout(packageSearchTimer.current);
      packageSearchRequest.current += 1;
    },
    [],
  );

  useEffect(
    () => () => {
      if (resourceSearchTimer.current)
        clearTimeout(resourceSearchTimer.current);
      resourceRequest.current += 1;
    },
    [],
  );

  const loadCatalog = useCallback(async () => {
    const jobs: Promise<void>[] = [];
    if (canReadVehicles) {
      jobs.push(loadVehiclePage(vehiclePage));
    }
    if (canReadDrivers) {
      jobs.push(loadDriverPage(driverPage));
    }
    if (canReadRoutes) {
      jobs.push(loadRoutePage(routePage));
    }
    if (permissions.has('wms.hub.read')) {
      jobs.push(getHubs().then(({ items }) => setHubs(items)));
    }
    try {
      await Promise.all(jobs);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể tải dữ liệu vận tải.'),
      );
    }
  }, [
    canReadDrivers,
    canReadRoutes,
    canReadVehicles,
    driverPage,
    loadDriverPage,
    loadRoutePage,
    loadVehiclePage,
    message,
    permissions,
    routePage,
    vehiclePage,
  ]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const runMutation = async <T,>(
    operation: () => Promise<T>,
    successText: string,
    refresh = true,
  ): Promise<T | undefined> => {
    setSaving(true);
    try {
      const result = await operation();
      message.success(successText);
      if (refresh) await loadCatalog();
      return result;
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Thao tác không thành công.'));
      return undefined;
    } finally {
      setSaving(false);
    }
  };

  const openVehicleModal = (vehicle?: Vehicle) => {
    setEditingVehicle(vehicle);
    if (vehicle) {
      vehicleForm.setFieldsValue({
        plateNumber: vehicle.plateNumber,
        type: vehicle.type,
        ownership: vehicle.ownership,
        maxPayloadKg: vehicle.maxPayloadKg,
        currentHubId: vehicle.currentHubId ?? undefined,
      });
    } else {
      vehicleForm.resetFields();
    }
    setVehicleOpen(true);
  };

  const saveVehicle = async (values: VehicleForm) => {
    // An empty hub selector means "position unknown", which the API expects as null.
    const input = { ...values, currentHubId: values.currentHubId ?? null };
    const result = await runMutation(
      () => editingVehicle
        ? updateVehicle(editingVehicle.id, input)
        : createVehicle(input),
      editingVehicle ? 'Đã cập nhật phương tiện.' : 'Đã thêm phương tiện.',
    );
    if (result) {
      setVehicleOpen(false);
      setEditingVehicle(undefined);
      vehicleForm.resetFields();
    }
  };

  /** Accounts offered when linking the driver to the login used on the mobile pages. */
  const loadLinkableAccounts = useCallback(async (
    search = '',
    currentAccount?: DriverAccount | null,
  ) => {
    setLinkableAccountsLoading(true);
    try {
      const accounts = await getLinkableDriverUsers(search.trim() || undefined);
      setLinkableAccounts(
        currentAccount && !accounts.some((account) => account.id === currentAccount.id)
          ? [currentAccount, ...accounts]
          : accounts,
      );
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không tải được danh sách tài khoản có thể liên kết tài xế.',
        ),
      );
    } finally {
      setLinkableAccountsLoading(false);
    }
  }, [message]);

  const openDriverModal = (driver?: Driver) => {
    setEditingDriver(driver);
    if (driver) {
      driverForm.setFieldsValue({
        code: driver.code,
        fullName: driver.fullName,
        phone: driver.phone ?? undefined,
        licenseNumber: driver.licenseNumber ?? undefined,
        userId: driver.userId ?? undefined,
      });
    } else {
      driverForm.resetFields();
    }
    setDriverOpen(true);
    void loadLinkableAccounts('', driver?.user);
  };

  const saveDriver = async (values: DriverForm) => {
    const result = await runMutation(
      () => editingDriver
        ? updateDriver(editingDriver.id, {
            ...values,
            phone: values.phone || null,
            licenseNumber: values.licenseNumber || null,
            userId: values.userId ?? null,
          })
        : createDriver(values),
      editingDriver ? 'Đã cập nhật tài xế và tài khoản liên kết.' : 'Đã thêm tài xế.',
    );
    if (result) {
      setDriverOpen(false);
      setEditingDriver(undefined);
      driverForm.resetFields();
    }
  };

  const saveRoute = async (values: RouteForm) => {
    const stops = buildRouteStops(
      values.originHubId,
      values.destinationHubId,
      routeStops,
      routeStopMinutes,
    );
    const result = await runMutation(
      () =>
        editingRoute
          ? updateRoute(editingRoute.id, {
              name: values.name,
              distanceKm: values.distanceKm || undefined,
              estimatedMinutes: values.estimatedMinutes,
              stops,
            })
          : createRoute({ ...values, stops }),
      editingRoute ? 'Đã cập nhật tuyến vận chuyển.' : 'Đã tạo tuyến vận chuyển.',
    );
    if (result) {
      setRouteOpen(false);
      setEditingRoute(undefined);
      setRouteStops([]);
      routeForm.resetFields();
    }
  };

  const openRouteEditor = (route?: LogisticsRoute) => {
    setEditingRoute(route);
    setRouteOpen(true);
    if (route) {
      routeForm.setFieldsValue({
        code: route.code,
        name: route.name,
        originHubId: route.originHubId,
        destinationHubId: route.destinationHubId,
        distanceKm: route.distanceKm ?? undefined,
        estimatedMinutes: route.estimatedMinutes ?? undefined,
      });
      setRouteStops(
        [...route.stops]
          .sort((left, right) => left.sequence - right.sequence)
          .filter(
            (stop) =>
              stop.hubId !== route.originHubId &&
              stop.hubId !== route.destinationHubId,
          )
          .map((stop) => stop.hubId),
      );
      setRouteStopMinutes(
        Object.fromEntries(
          route.stops
            .filter((stop) => typeof stop.plannedMinutes === 'number')
            .map((stop) => [stop.hubId, stop.plannedMinutes as number]),
        ),
      );
    } else {
      routeForm.resetFields();
      setRouteStops([]);
      setRouteStopMinutes({});
    }
  };

  const moveRouteStop = (index: number, offset: number) => {
    setRouteStops((current) => {
      const next = [...current];
      const target = index + offset;
      if (target < 0 || target >= next.length) return current;
      const moved = next[index];
      const swapped = next[target];
      if (!moved || !swapped) return current;
      next[index] = swapped;
      next[target] = moved;
      return next;
    });
  };

  /** One shared API call for both departure buttons (desktop detail and mobile QR session). */
  const confirmDeparture = async () => {
    if (!trip) return;
    const result = await runMutation(
      () => departTrip(trip.id),
      'Chuyến đã xuất bến.',
      false,
    );
    if (result) {
      await loadTripDetails(trip.id);
      setReadiness(undefined);
      void loadTrips();
    }
  };

  const printPackageLabels = async (packageIds: string[]) => {
    if (!packageIds.length) return;
    setSaving(true);
    await openDocument(() => fetchPackageLabelsPdf(packageIds), {
      filename: `tem-kien-${packageIds.length}.pdf`,
      onError: (error) =>
        message.error(getApiErrorMessage(error, 'Không thể tạo tem kiện PDF.')),
    });
    setSaving(false);
  };

  const saveTrip = async (values: TripForm) => {
    const resourceMode: ResourceMode = values.resourceMode ?? 'READY';
    const plannedDepartureAt = isoFromLocalInput(values.plannedDepartureAt);
    setResourceCheck(undefined);
    setSaving(true);
    try {
      if (editingTrip) {
        const updated = await updateTrip(editingTrip.id, {
          routeId: values.routeId,
          originHubId: values.originHubId,
          destinationHubId: values.destinationHubId,
          packageIds:
            values.packageIds ??
            editingTrip.packages
              .filter((item) => item.status === 'PLANNED')
              .map((item) => item.packageId),
          plannedDepartureAt: plannedDepartureAt ?? null,
          resourceMode,
        });
        message.success('Đã cập nhật chuyến.');
        setTrip(updated);
        setTripSearchId(updated.id);
        setTripOpen(false);
        setEditingTrip(undefined);
        tripForm.resetFields();
        await loadTrips(1);
        await loadTripDetails(updated.id);
        return;
      }

      // The same dry run the Backend applies on write, so a refusal is explained in the form.
      const check = await checkTripResources({
        vehicleId: values.vehicleId,
        driverId: values.driverId,
        originHubId: values.originHubId,
        plannedDepartureAt,
        estimatedMinutes: selectedRoute?.estimatedMinutes ?? undefined,
        mode: resourceMode,
      });
      setResourceCheck(check);
      if (!check.ok) return;
      const created = await createTrip({
        routeId: values.routeId,
        vehicleId: values.vehicleId,
        driverId: values.driverId,
        originHubId: values.originHubId,
        destinationHubId: values.destinationHubId,
        plannedDepartureAt,
        packageIds: values.packageIds,
        resourceMode,
      });
      if (created.resourceState === 'WAITING') {
        message.warning(
          'Đã tạo chuyến đang chờ tài nguyên: chuyến chỉ bắt đầu xếp hàng khi xe và tài xế rảnh.',
        );
      } else {
        message.success('Đã tạo chuyến.');
      }
      setTrip(created);
      setTripSearchId(created.id);
      setLoadSummary(undefined);
      setTripOpen(false);
      setEditingTrip(undefined);
      tripForm.resetFields();
      void loadCatalog();
      void loadTrips();
    } catch (error) {
      message.error(
        describeResourceError(
          error,
          editingTrip ? 'Không thể cập nhật chuyến.' : 'Không thể tạo chuyến.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const openTripEditor = (row: Trip) => {
    setEditingTrip(row);
    setPackageCache((current) => ({
      ...current,
      ...Object.fromEntries(
        row.packages.map((item) => [item.packageId, item.package]),
      ),
    }));
    tripForm.resetFields();
    tripForm.setFieldsValue({
      routeId: row.routeId,
      originHubId: row.originHubId,
      destinationHubId: row.destinationHubId,
      packageIds: row.packages
        .filter((item) => item.status === 'PLANNED')
        .map((item) => item.packageId),
      plannedDepartureAt: localInputFromIso(row.plannedDepartureAt),
      resourceMode: row.resourceState,
    });
    setTripOpen(true);
  };

  const openTripCreator = () => {
    setEditingTrip(undefined);
    tripForm.resetFields();
    setTripOpen(true);
  };

  const loadTripDetails = async (
    id = tripSearchId,
    scrollToDetails = false,
  ) => {
    if (!id.trim()) {
      message.warning('Nhập mã định danh chuyến.');
      return;
    }
    setLoading(true);
    try {
      const result = await getTrip(id.trim());
      setTrip(result);
      setScrollToTripDetails(scrollToDetails);
      setTripSearchId(result.id);
      setLoadSummary(undefined);
      setReadiness(undefined);
      if (canDepartTrip && result.status === 'LOADING') {
        // Same backend rule set the "Xác nhận xuất chuyến" button is guarded by.
        void getDepartureReadiness(result.id)
          .then(setReadiness)
          .catch(() => setReadiness(undefined));
      }
    } catch (error) {
      setTrip(undefined);
      setLoadSummary(undefined);
      setReadiness(undefined);
      message.error(getApiErrorMessage(error, 'Không tìm thấy chuyến.'));
    } finally {
      setLoading(false);
    }
  };

  const openLastLoadingSession = async () => {
    if (!lastLoadingTripId) return;
    setSaving(true);
    try {
      const lastTrip = await getTrip(lastLoadingTripId);
      if (lastTrip.status !== 'LOADING') {
        message.info(
          `Phiên Loading gần nhất đã kết thúc (trạng thái ${lastTrip.status}). Hãy dùng QR của chuyến đang Loading.`,
        );
        return;
      }
      history.push(`/dieu-phoi/loading/${lastLoadingTripId}`);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể xác thực phiên Loading gần nhất.'),
      );
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!scrollToTripDetails || !trip) return;
    const frame = requestAnimationFrame(() => {
      tripDetailsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      setScrollToTripDetails(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollToTripDetails, trip]);

  const requestApproval = async () => {
    if (!trip || !approvalReason.trim()) {
      message.warning('Vui lòng nhập lý do xin duyệt xuất chuyến.');
      return;
    }
    const result = await runMutation(
      () => requestDepartureApproval(trip.id, approvalReason.trim()),
      'Đã gửi yêu cầu duyệt xuất chuyến.',
      false,
    );
    if (result) {
      setApprovalReason('');
      void loadApprovals();
    }
  };

  const arrive = async () => {
    if (!trip) return;
    const result = await runMutation(
      () => arriveTrip(trip.id),
      'Đã ghi nhận chuyến đến kho đích.',
      false,
    );
    if (result) {
      await loadTripDetails(trip.id);
      void loadTrips();
    }
  };

  const startUnloading = async () => {
    if (!trip) return;
    const result = await runMutation(
      () => startTripUnloading(trip.id),
      'Đã bắt đầu tiếp nhận và dỡ kiện.',
      false,
    );
    if (result) await loadTripDetails(trip.id);
  };

  const decideApproval = async (
    approval: DepartureApproval,
    decision: 'approve' | 'reject',
  ) => {
    const result = await runMutation(
      () =>
        decideDepartureApproval(
          approval.id,
          decision,
          approvalComment.trim() || undefined,
        ),
      decision === 'approve'
        ? 'Đã duyệt yêu cầu xuất chuyến.'
        : 'Đã từ chối yêu cầu xuất chuyến.',
      false,
    );
    if (result) {
      setApprovalComment('');
      await loadApprovals();
      if (trip?.id === approval.tripId) await loadTripDetails(trip.id);
    }
  };

  const refreshLoadSummary = async () => {
    if (!trip) return;
    const result = await runMutation(
      () => getTripLoadSummary(trip.id),
      'Đã cập nhật đối soát tải trọng.',
      false,
    );
    if (result) setLoadSummary(result);
  };

  const addPackage = async () => {
    if (!trip || !addPackageId || addPackageReason.trim().length < 3) return;
    const result = await runMutation(
      () => addTripPackages(trip.id, [addPackageId], addPackageReason.trim()),
      'Đã thêm kiện vào kế hoạch chuyến.',
      false,
    );
    if (result) {
      setTrip(result);
      setAddPackageId('');
      setAddPackageReason('');
      setLoadSummary(undefined);
    }
  };

  const removePackage = async (packageId: string) => {
    if (!trip) return;
    const result = await runMutation(
      () => removeTripPackage(trip.id, packageId),
      'Đã gỡ kiện khỏi kế hoạch chuyến.',
      false,
    );
    if (result) {
      setTrip(result);
      setLoadSummary(undefined);
    }
  };

  const startLoading = async () => {
    if (!trip) return;
    const result = await runMutation(
      () => startTripLoading(trip.id),
      'Đã bắt đầu xếp hàng lên xe.',
      false,
    );
    if (result) {
      setTrip(result);
      setLoadSummary(undefined);
    }
  };

  const cancelCurrentTrip = async (values: { reason: string }) => {
    if (!trip) return;
    const result = await runMutation(
      () => cancelTrip(trip.id, values.reason.trim()),
      'Đã hủy chuyến.',
      false,
    );
    if (!result) return;
    setCancelOpen(false);
    cancelForm.resetFields();
    await loadTripDetails(trip.id);
    void loadTrips();
  };

  const loadVehicleColumns = [
    { title: 'Biển số', dataIndex: 'plateNumber', key: 'plateNumber', sorter: true, defaultSortOrder: 'ascend' as const },
    {
      title: 'Nguồn xe',
      dataIndex: 'ownership',
      key: 'ownership',
      render: (ownership: VehicleOwnership) =>
        VEHICLE_OWNERSHIP_LABEL[ownership] ?? ownership ?? '—',
    },
    { title: 'Loại xe', dataIndex: 'type', key: 'type', sorter: true },
    {
      title: 'Hub hiện tại',
      dataIndex: 'currentHubId',
      key: 'currentHubId',
      render: (hubId?: string | null) =>
        hubs.find((hub) => hub.id === hubId)?.name ?? 'Chưa xác định',
    },
    {
      title: 'Tải trọng tối đa',
      dataIndex: 'maxPayloadKg',
      key: 'maxPayloadKg',
      sorter: true,
      render: (value: string) => `${value} kg`,
    },
    {
      title: 'ID',
      dataIndex: 'id',
      render: (id: string) => <Typography.Text copyable>{id}</Typography.Text>,
    },
    ...(canUpdateVehicle
      ? [{
          title: 'Thao tác',
          key: 'actions',
          width: 90,
          render: (_: unknown, vehicle: Vehicle) => (
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openVehicleModal(vehicle)}
            >
              Sửa
            </Button>
          ),
        }]
      : []),
  ];
  const driverColumns = [
    { title: 'Mã tài xế', dataIndex: 'code' },
    { title: 'Họ tên', dataIndex: 'fullName' },
    {
      title: 'Tài khoản',
      dataIndex: 'user',
      render: (account: DriverAccount | null) =>
        account ? (
          <Typography.Text>{account.email}</Typography.Text>
        ) : (
          <Typography.Text type="secondary">Chưa liên kết</Typography.Text>
        ),
    },
    {
      title: 'Điện thoại',
      dataIndex: 'phone',
      render: (phone: string | null) => phone || '—',
    },
    {
      title: 'GPLX',
      dataIndex: 'licenseNumber',
      render: (value: string | null) => value || '—',
    },
    {
      title: 'ID',
      dataIndex: 'id',
      render: (id: string) => <Typography.Text copyable>{id}</Typography.Text>,
    },
    ...(canUpdateDriver
      ? [{
          title: 'Thao tác',
          key: 'actions',
          render: (_: unknown, driver: Driver) => (
            <Button
              type="link"
              icon={<EditOutlined />}
              onClick={() => openDriverModal(driver)}
            >
              Sửa
            </Button>
          ),
        }]
      : []),
  ];
  const routeColumns = [
    { title: 'Mã tuyến', dataIndex: 'code' },
    { title: 'Tên tuyến', dataIndex: 'name' },
    {
      title: 'Hành trình',
      render: (_: unknown, route: LogisticsRoute) =>
        `${route.originHub.name} → ${route.destinationHub.name}`,
    },
    {
      title: 'Thứ tự điểm dừng',
      dataIndex: 'stops',
      render: (stops: LogisticsRoute['stops']) => (
        <Space size={4} wrap>
          {[...stops]
            .sort((left, right) => left.sequence - right.sequence)
            .map((stop) => (
              <Tag key={stop.id}>
                {stop.sequence}. {stop.hub.name}
              </Tag>
            ))}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      render: (_: unknown, route: LogisticsRoute) =>
        canUpdateRoute ? (
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => openRouteEditor(route)}
          >
            Sửa tuyến
          </Button>
        ) : null,
    },
    {
      title: 'ID',
      dataIndex: 'id',
      render: (id: string) => <Typography.Text copyable>{id}</Typography.Text>,
    },
  ];

  const exportTripWorkbook = async (selectedTrip: Trip) => {
    setExportingTripId(selectedTrip.id);
    try {
      await downloadFile(() => fetchTripExcel(selectedTrip.id), `bang-ke-${selectedTrip.tripNumber}.xlsx`);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể xuất bảng kê chuyến.'));
    } finally {
      setExportingTripId(null);
    }
  };

  const tripColumns = [
    {
      title: 'Mã kiện',
      render: (_: unknown, row: Trip['packages'][number]) =>
        row.package.trackingNumber,
    },
    {
      title: 'Trạng thái kế hoạch',
      dataIndex: 'status',
      render: (value: string) => <Tag>{value}</Tag>,
    },
    {
      title: 'Thao tác',
      render: (_: unknown, row: Trip['packages'][number]) => (
        <Space size={4}>
          <Button
            type="link"
            icon={<PrinterOutlined />}
            loading={saving}
            onClick={() => void printPackageLabels([row.packageId])}
          >
            In tem
          </Button>
          {canPlanTrip && trip?.status === 'PLANNED' ? (
            <Popconfirm
              title="Gỡ kiện khỏi kế hoạch chuyến?"
              okText="Gỡ"
              cancelText="Hủy"
              onConfirm={() => void removePackage(row.packageId)}
            >
              <Button danger type="link" icon={<DeleteOutlined />} loading={saving}>
                Gỡ
              </Button>
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];

  const packageLabel = (parcel: ShipmentPackage) => {
    const hub = parcel.currentHub?.name;
    const weight = parcel.weightKg ? `${parcel.weightKg} kg` : 'chưa cân';
    return `${parcel.trackingNumber} · ${parcel.shipment?.trackingNumber ?? '—'} · ${weight} · ${hub ?? 'Không rõ kho'}`;
  };
  const selectedTripPackageIds: string[] =
    Form.useWatch('packageIds', tripForm) ?? [];
  const tripPackageChoices = new Map(
    [
      ...packageChoices,
      ...selectedTripPackageIds
        .map((id: string) => packageCache[id])
        .filter(
          (parcel: ShipmentPackage | undefined): parcel is ShipmentPackage =>
            Boolean(parcel),
        ),
    ].map((parcel) => [parcel.id, parcel]),
  );
  // The picker only offers packages that are still eligible for this route leg.
  const tripPackagePlanningContext = {
    routeId: selectedRouteId,
    loadingHubId: selectedOriginHubId,
  };
  const eligibleTripPackages = [...tripPackageChoices.values()].filter(
    (parcel) => isPackagePlannable(parcel, tripPackagePlanningContext),
  );
  const tripPackageOptions = [
    ...eligibleTripPackages.map((parcel) => ({
      value: parcel.id,
      label: packageLabel(parcel),
    })),
  ];
  const resourceVehicleOptions = availableVehicles.map((vehicle) => ({
    value: vehicle.id,
    label: resourceOptionLabel({ label: vehicleLabel(vehicle) }, vehicle),
    disabled: !isResourceSelectable(vehicle, selectedResourceMode),
  }));
  const resourceDriverOptions = availableDrivers.map((driver) => ({
    value: driver.id,
    label: resourceOptionLabel({ label: driverLabel(driver) }, driver),
    disabled: !isResourceSelectable(driver, selectedResourceMode),
  }));

  const tripListColumnDefinitions = [
    {
      title: 'Mã chuyến',
      dataIndex: 'tripNumber',
      key: 'tripNumber',
      sorter: true,
      render: (tripNumber: string, row: Trip) => {
        const isOperating = ['LOADING', 'DEPARTED'].includes(row.status);
        const isPast = ['CLOSED', 'CANCELLED'].includes(row.status);
        return (
          <Space size={6}>
            <Typography.Text
              strong={isOperating}
              type={isPast ? 'secondary' : undefined}
              style={{
                color: isOperating ? '#1677ff' : undefined,
              }}
            >
              {tripNumber}
            </Typography.Text>
            {isOperating && (
              <span
                style={{
                  display: 'inline-block',
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: row.status === 'DEPARTED' ? '#52c41a' : '#1677ff',
                }}
              />
            )}
          </Space>
        );
      },
    },
    {
      title: 'Tuyến',
      key: 'route',
      render: (_: unknown, row: Trip) =>
        `${row.originHub.name} → ${row.destinationHub.name}`,
    },
    {
      title: 'Xe',
      key: 'vehicle',
      render: (_: unknown, row: Trip) => row.vehicle.plateNumber,
    },
    {
      title: 'Tài xế',
      key: 'driver',
      render: (_: unknown, row: Trip) => row.driver.fullName,
    },
    {
      title: 'Số kiện',
      key: 'packageCount',
      render: (_: unknown, row: Trip) => row.packages.length,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      sorter: true,
      render: (status: string) => {
        const config: Record<
          string,
          { label: string; color: string; icon?: React.ReactNode }
        > = {
          LOADING: {
            label: 'Đang xếp hàng',
            color: 'gold',
            icon: <SyncOutlined spin />,
          },
          DEPARTED: {
            label: 'Đang vận chuyển',
            color: 'blue',
            icon: <CarOutlined />,
          },
          PLANNED: {
            label: 'Kế hoạch',
            color: 'warning',
          },
          ARRIVED: {
            label: 'Đã đến đích',
            color: 'cyan',
            icon: <CheckCircleOutlined />,
          },
          CLOSED: {
            label: 'Đã hoàn tất',
            color: 'default',
          },
          CANCELLED: {
            label: 'Đã hủy',
            color: 'error',
          },
          DRAFT: {
            label: 'Bản nháp',
            color: 'default',
          },
        };
        const item = config[status] ?? { label: status, color: 'default' };
        return (
          <Tag
            color={item.color}
            icon={item.icon}
            style={
              status === 'CLOSED'
                ? { opacity: 0.65, color: '#595959' }
                : undefined
            }
          >
            {item.label}
          </Tag>
        );
      },
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      sorter: true,
      render: (value: string) =>
        value ? dayjs(value).format('DD/MM/YYYY HH:mm') : '—',
    },
    {
      title: 'Khởi hành dự kiến',
      dataIndex: 'plannedDepartureAt',
      key: 'plannedDepartureAt',
      sorter: true,
      render: (value: string | null) =>
        value ? dayjs(value).format('DD/MM/YYYY HH:mm') : '—',
    },
    {
      title: 'Hub đi',
      key: 'originHub',
      render: (_: unknown, row: Trip) => row.originHub.name,
    },
    {
      title: 'Hub đến',
      key: 'destinationHub',
      render: (_: unknown, row: Trip) => row.destinationHub.name,
    },
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      render: (id: string) => <Typography.Text copyable>{id}</Typography.Text>,
    },
  ];
  const baseTripListColumns = tripListColumnDefinitions.filter((column) =>
    [...DEFAULT_TRIP_COLUMNS, ...tripVisibleColumns].includes(
      column.key as TripColumnKey,
    ),
  );
  const tripActionsColumn =
    canExportTrip || canUpdateTrip || canCancelTrip
      ? {
          title: 'Thao tác',
          key: 'actions',
          width: 128,
          render: (_: unknown, row: Trip) => (
            <Space size={2}>
              {canExportTrip ? (
                <Tooltip title="Xuất bảng kê Excel">
                  <Button
                    type="text"
                    aria-label={`Xuất Excel chuyến ${row.tripNumber}`}
                    icon={<FileExcelOutlined aria-hidden />}
                    style={{ color: '#107c41' }}
                    loading={exportingTripId === row.id}
                    disabled={exportingTripId !== null && exportingTripId !== row.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      void exportTripWorkbook(row);
                    }}
                  />
                </Tooltip>
              ) : null}
              {canUpdateTrip && row.status === 'PLANNED' ? (
                <Tooltip title="Sửa chuyến">
                  <Button
                    type="text"
                    aria-label={`Sửa chuyến ${row.tripNumber}`}
                    icon={<EditOutlined />}
                    onClick={(event) => {
                      event.stopPropagation();
                      openTripEditor(row);
                    }}
                  />
                </Tooltip>
              ) : null}
              {canCancelTrip &&
              ['DRAFT', 'PLANNED', 'LOADING'].includes(row.status) ? (
                <Tooltip title="Hủy chuyến">
                  <Button
                    type="text"
                    danger
                    aria-label={`Hủy chuyến ${row.tripNumber}`}
                    icon={<DeleteOutlined />}
                    onClick={(event) => {
                      event.stopPropagation();
                      setTrip(row);
                      cancelForm.resetFields();
                      setCancelOpen(true);
                    }}
                  />
                </Tooltip>
              ) : null}
            </Space>
          ),
        }
      : undefined;
  const archivedTripColumn = {
    title: 'Lưu trữ',
    key: 'archivedAt',
    width: 170,
    render: (_: unknown, row: Trip) =>
      row.archivedAt ? (
        <Space size={6}>
          <Tag color="blue">Đã lưu trữ</Tag>
          <Typography.Text type="secondary">
            {dayjs(row.archivedAt).format('DD/MM/YYYY HH:mm')}
          </Typography.Text>
        </Space>
      ) : (
        <Typography.Text type="secondary">—</Typography.Text>
      ),
  };
  // The archived view is the only place the archive label and date matter, so the column is
  // injected after the trip number instead of adding another toggle to "Bộ lọc & cột".
  const tripListDataColumns = tripArchivedView
    ? baseTripListColumns.flatMap((column) =>
        column.key === 'tripNumber' ? [column, archivedTripColumn] : [column],
      )
    : baseTripListColumns;
  const visibleTripListColumns = tripActionsColumn
    ? [...tripListDataColumns, tripActionsColumn]
    : tripListDataColumns;
  const openTripSettings = () => {
    setTripFilterDraft({ ...tripAdvancedFilters });
    setTripVisibleColumnsDraft([...tripVisibleColumns]);
    setTripSettingsOpen(true);
  };
  const applyTripSettings = () => {
    setTripAdvancedFilters(tripFilterDraft);
    setTripVisibleColumns(tripVisibleColumnsDraft);
    setTripSettingsOpen(false);
  };

  /** Archives the checked trips, or restores them when the archived view is open. */
  const submitTripArchive = async () => {
    const tripIds = tripSelectedKeys.map((key) => String(key));
    if (!tripIds.length) return;
    setTripArchiving(true);
    try {
      const result: TripArchiveResult = tripArchivedView
        ? await unarchiveTrips(tripIds)
        : await archiveTrips(tripIds);
      const affected = tripArchivedView ? result.restored : result.archived;
      const skipped = result.skipped.length
        ? ` Bỏ qua ${result.skipped.length}: ${describeSkippedTrips(result.skipped)}.`
        : '';
      message.success(
        `Đã ${tripArchivedView ? 'bỏ lưu trữ' : 'lưu trữ'} ${affected.length} chuyến.${skipped}`,
      );
      setTripSelectedKeys([]);
      await loadTrips(1);
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          tripArchivedView
            ? 'Không thể bỏ lưu trữ chuyến.'
            : 'Không thể lưu trữ chuyến.',
        ),
      );
    } finally {
      setTripArchiving(false);
    }
  };

  /** Deletes the checked archived trips for good; the Backend keeps any trip it still needs. */
  const submitTripPurge = async () => {
    const tripIds = tripSelectedKeys.map((key) => String(key));
    if (!tripIds.length) return;
    setTripPurging(true);
    try {
      const result = await purgeTrips(tripIds);
      const skipped = result.skipped.length
        ? ` Bỏ qua ${result.skipped.length}: ${describeSkippedPurges(result.skipped)}.`
        : '';
      message.success(
        `Đã xoá vĩnh viễn ${result.deleted.length} chuyến.${skipped}`,
      );
      setTripPurgeOpen(false);
      purgeForm.resetFields();
      setTripSelectedKeys([]);
      await loadTrips(1);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể xoá hoàn toàn chuyến.'));
    } finally {
      setTripPurging(false);
    }
  };

  const switchTripArchiveView = (archived: boolean) => {
    setTripArchivedView(archived);
    setTripSelectedKeys([]);
    setTripPurgeOpen(false);
  };

  // Checkboxes exist only where a bulk action can use them: archiving in both views,
  // permanent deletion in the archived view only.
  const canSelectTrips = tripArchivedView
    ? canArchiveTrip || canPurgeTrip
    : canArchiveTrip;
  const tripSelection = canSelectTrips
    ? {
        selectedRowKeys: tripSelectedKeys,
        preserveSelectedRowKeys: true,
        onChange: (keys: React.Key[]) => setTripSelectedKeys(keys),
        getCheckboxProps: (row: Trip) => ({
          disabled: !isTripArchivable(row),
        }),
        renderCell: (
          _checked: boolean,
          row: Trip,
          _index: number,
          node: React.ReactNode,
        ) =>
          isTripArchivable(row) ? (
            node
          ) : (
            <Tooltip title={TRIP_ARCHIVE_HINT}>
              <span style={{ display: 'inline-block' }}>{node}</span>
            </Tooltip>
          ),
      }
    : undefined;

  const tripTab = (
    <Space direction="vertical" size={16} style={{ display: 'flex' }}>
      {!hubs.length || !routes.length ? (
        <Alert
          type="warning"
          showIcon
          message="Chưa đủ dữ liệu để tạo chuyến"
          description="Cần có kho và tuyến vận chuyển thật từ Backend. Hãy tạo kho, vị trí kho và tuyến trước; hệ thống không tự sinh dữ liệu mẫu."
          action={
            <Space>
              <Button onClick={() => history.push('/kho')}>Tạo kho</Button>
              {canCreateRoute ? (
                <Button type="primary" onClick={() => setRouteOpen(true)}>
                  Tạo tuyến
                </Button>
              ) : null}
            </Space>
          }
        />
      ) : null}
      <Card
        title="Danh sách chuyến"
        extra={
          canCreateTrip ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openTripCreator}
            >
              Tạo chuyến
            </Button>
          ) : null
        }
      >
        <Flex
          gap={12}
          wrap="wrap"
          align="center"
          justify="space-between"
          style={{ marginBottom: 16 }}
        >
          <Flex gap={12} wrap="wrap" align="center">
            <Segmented
              value={tripListStatus || 'ALL'}
              onChange={(val) => {
                const nextStatus = val === 'ALL' ? undefined : (val as string);
                setTripListStatus(nextStatus);
                void loadTrips(1, { status: nextStatus });
              }}
              options={[
                { label: 'Tất cả', value: 'ALL' },
                { label: 'Đang xếp hàng', value: 'LOADING' },
                { label: 'Đang vận chuyển', value: 'DEPARTED' },
                { label: 'Kế hoạch', value: 'PLANNED' },
                { label: 'Đã hoàn tất', value: 'CLOSED' },
                { label: 'Đã hủy', value: 'CANCELLED' },
              ]}
            />
          </Flex>
          <Flex gap={8} wrap="wrap" align="center">
            <Segmented
              size="middle"
              value={tripArchivedView ? 'ARCHIVED' : 'ACTIVE'}
              onChange={(val) => switchTripArchiveView(val === 'ARCHIVED')}
              options={[
                { label: 'Đang hoạt động', value: 'ACTIVE' },
                { label: 'Đã lưu trữ', value: 'ARCHIVED' },
              ]}
            />
            {canArchiveTrip && !tripArchivedView && tripSelectedKeys.length ? (
              <Popconfirm
                title={`Đưa ${tripSelectedKeys.length} chuyến đã kết thúc vào lưu trữ?`}
                description="Chuyến đang chạy sẽ bị bỏ qua."
                okText="Lưu trữ"
                cancelText="Hủy"
                onConfirm={() => void submitTripArchive()}
              >
                <Button icon={<InboxOutlined />} loading={tripArchiving}>
                  Lưu trữ ({tripSelectedKeys.length})
                </Button>
              </Popconfirm>
            ) : null}
            {canArchiveTrip && tripArchivedView ? (
              <Popconfirm
                title={`Khôi phục ${tripSelectedKeys.length} chuyến khỏi lưu trữ?`}
                okText="Bỏ lưu trữ"
                cancelText="Hủy"
                disabled={!tripSelectedKeys.length}
                onConfirm={() => void submitTripArchive()}
              >
                <Button
                  icon={<UndoOutlined />}
                  loading={tripArchiving}
                  disabled={!tripSelectedKeys.length}
                >
                  Bỏ lưu trữ ({tripSelectedKeys.length})
                </Button>
              </Popconfirm>
            ) : null}
            {canPurgeTrip && tripArchivedView && tripSelectedKeys.length ? (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={tripPurging}
                onClick={() => setTripPurgeOpen(true)}
              >
                Xoá hoàn toàn ({tripSelectedKeys.length})
              </Button>
            ) : null}
            <Input.Search
              allowClear
              value={tripSearchDraft}
              onChange={(event) => setTripSearchDraft(event.target.value)}
              onSearch={(val) => setTripListSearch(val)}
              placeholder="Tìm mã chuyến, xe hoặc tài xế..."
              style={{ width: 250 }}
              loading={loading}
            />
            <Button icon={<FilterOutlined />} onClick={openTripSettings}>
              Bộ lọc & cột
            </Button>
          </Flex>
        </Flex>
        {canReadTrips ? (
          <Table<Trip>
            rowKey="id"
            size="small"
            dataSource={tripList}
            loading={loading}
            rowSelection={tripSelection}
            onRow={(row) => ({
              onClick: () => void loadTripDetails(row.id, true),
              style: { cursor: 'pointer' },
            })}
            onChange={(pagination, _filters, sorter, extra) => {
              const nextSort = sortStateFromAntd(sorter, extra, {
                sortBy: 'createdAt',
                sortOrder: 'desc',
              });
              if (nextSort) {
                setTripSort(nextSort);
                void loadTrips(1, nextSort);
                return;
              }
              if (extra.action === 'paginate') {
                void loadTrips(pagination.current ?? 1);
              }
            }}
            columns={visibleTripListColumns}
            pagination={{
              current: tripPage,
              pageSize: 10,
              total: tripTotal,
              showSizeChanger: false,
            }}
            locale={{
              emptyText: <Empty description="Chưa có chuyến phù hợp." />,
            }}
          />
        ) : null}
        {!canReadTrips ? (
          <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>
            Tài khoản hiện chưa có quyền đọc chi tiết chuyến.
          </Typography.Paragraph>
        ) : null}
      </Card>
      <Modal
        title="Tùy chỉnh bộ lọc và cột"
        open={tripSettingsOpen}
        width={760}
        onCancel={() => setTripSettingsOpen(false)}
        onOk={applyTripSettings}
        okText="Áp dụng"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Typography.Text strong>Bộ lọc nâng cao</Typography.Text>
          <Input
            allowClear
            value={tripFilterDraft.tripNumber}
            onChange={(event) =>
              setTripFilterDraft((current) => ({
                ...current,
                tripNumber: event.target.value || undefined,
              }))
            }
            placeholder="Mã chuyến"
          />
          <Row gutter={[12, 12]}>
            <Col xs={24} md={8}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={tripFilterDraft.routeId}
                onChange={(value) =>
                  setTripFilterDraft((current) => ({
                    ...current,
                    routeId: value,
                  }))
                }
                placeholder="Tuyến"
                style={{ width: '100%' }}
                options={routes.map((route) => ({
                  value: route.id,
                  label: `${route.code} · ${route.name}`,
                }))}
              />
            </Col>
            <Col xs={24} md={8}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={tripFilterDraft.originHubId}
                onChange={(value) =>
                  setTripFilterDraft((current) => ({
                    ...current,
                    originHubId: value,
                  }))
                }
                placeholder="Hub đi"
                style={{ width: '100%' }}
                options={hubs.map((hub) => ({
                  value: hub.id,
                  label: hub.name,
                }))}
              />
            </Col>
            <Col xs={24} md={8}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={tripFilterDraft.destinationHubId}
                onChange={(value) =>
                  setTripFilterDraft((current) => ({
                    ...current,
                    destinationHubId: value,
                  }))
                }
                placeholder="Hub đến"
                style={{ width: '100%' }}
                options={hubs.map((hub) => ({
                  value: hub.id,
                  label: hub.name,
                }))}
              />
            </Col>
            <Col span={24}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                value={tripFilterDraft.vehicleId}
                onChange={(value) =>
                  setTripFilterDraft((current) => ({
                    ...current,
                    vehicleId: value,
                  }))
                }
                placeholder="Xe"
                style={{ width: '100%' }}
                options={vehicles.map((vehicle) => ({
                  value: vehicle.id,
                  label: vehicle.plateNumber,
                }))}
              />
            </Col>
          </Row>
          <DatePicker.RangePicker
            style={{ width: '100%' }}
            value={
              tripFilterDraft.createdRange
                ? [
                    dayjs(tripFilterDraft.createdRange[0]),
                    dayjs(tripFilterDraft.createdRange[1]),
                  ]
                : null
            }
            onChange={(range) =>
              setTripFilterDraft((current) => ({
                ...current,
                createdRange:
                  range?.[0] && range[1]
                    ? [
                        range[0].startOf('day').toISOString(),
                        range[1].endOf('day').toISOString(),
                      ]
                    : undefined,
              }))
            }
            placeholder={['Ngày tạo từ', 'đến']}
          />
          <DatePicker.RangePicker
            style={{ width: '100%' }}
            value={
              tripFilterDraft.departureRange
                ? [
                    dayjs(tripFilterDraft.departureRange[0]),
                    dayjs(tripFilterDraft.departureRange[1]),
                  ]
                : null
            }
            onChange={(range) =>
              setTripFilterDraft((current) => ({
                ...current,
                departureRange:
                  range?.[0] && range[1]
                    ? [
                        range[0].startOf('day').toISOString(),
                        range[1].endOf('day').toISOString(),
                      ]
                    : undefined,
              }))
            }
            placeholder={['Khởi hành từ', 'đến']}
          />
          <Divider style={{ margin: '8px 0' }} />
          <Typography.Text strong>Cột bổ sung</Typography.Text>
          <Typography.Text type="secondary">
            Các cột mặc định luôn hiển thị. Chọn thêm cột nếu cần.
          </Typography.Text>
          <Checkbox.Group<TripColumnKey>
            value={tripVisibleColumnsDraft}
            onChange={(values) => setTripVisibleColumnsDraft(values)}
            options={[
              { label: 'Ngày tạo', value: 'createdAt' },
              { label: 'Khởi hành dự kiến', value: 'plannedDepartureAt' },
              { label: 'Hub đi', value: 'originHub' },
              { label: 'Hub đến', value: 'destinationHub' },
              { label: 'ID', value: 'id' },
            ]}
          />
        </Space>
      </Modal>
      {canApproveDeparture ? (
        <Card title="Duyệt yêu cầu xuất chuyến" style={{ marginTop: 16 }}>
          <Input
            value={approvalComment}
            onChange={(event) => setApprovalComment(event.target.value)}
            placeholder="Ghi chú khi duyệt hoặc từ chối (không bắt buộc)"
            style={{ maxWidth: 520, marginBottom: 12 }}
          />
          <Table<DepartureApproval>
            rowKey="id"
            size="small"
            dataSource={approvals}
            pagination={{
              current: approvalPage,
              pageSize: 20,
              total: approvalTotal,
              showSizeChanger: false,
              onChange: (page) => void loadApprovals(page),
            }}
            columns={[
              {
                title: 'Chuyến',
                render: (_: unknown, row) => row.trip.tripNumber,
              },
              {
                title: 'Đã xếp / kế hoạch',
                render: (_: unknown, row) =>
                  `${row.loadedCount} / ${row.plannedCount}`,
              },
              { title: 'Lý do', dataIndex: 'reason' },
              {
                title: 'Thiếu kiện',
                render: (_: unknown, row) => (
                  <Space wrap>
                    {(row.missingPackageSnapshot ?? []).map((item) => (
                      <Tag key={item.packageId}>{item.trackingNumber}</Tag>
                    ))}
                  </Space>
                ),
              },
              {
                title: 'Thao tác',
                render: (_: unknown, row) => (
                  <Space>
                    <Button
                      type="primary"
                      size="small"
                      onClick={() => void decideApproval(row, 'approve')}
                    >
                      Duyệt
                    </Button>
                    <Button
                      danger
                      size="small"
                      onClick={() => void decideApproval(row, 'reject')}
                    >
                      Từ chối
                    </Button>
                  </Space>
                ),
              },
            ]}
            locale={{
              emptyText: (
                <Empty description="Không có yêu cầu đang chờ duyệt." />
              ),
            }}
          />
        </Card>
      ) : null}
      {trip ? (
        <Card
          ref={tripDetailsRef}
          title={
            <Space>
              <span>{trip.tripNumber}</span>
              <Tag
                color={
                  trip.status === 'LOADING'
                    ? 'processing'
                    : trip.status === 'CLOSED'
                      ? 'success'
                      : trip.status === 'CANCELLED'
                        ? 'error'
                        : 'blue'
                }
              >
                {trip.status}
              </Tag>
            </Space>
          }
          extra={
            <Space wrap size={8}>
              {canExportTrip ? (
                <Button
                  icon={<FileExcelOutlined aria-hidden />}
                  loading={exportingTripId === trip.id}
                  disabled={exportingTripId !== null && exportingTripId !== trip.id}
                  onClick={() => void exportTripWorkbook(trip)}
                >Xuất bảng kê Excel</Button>
              ) : null}
              {canReadTrips ? (
                <Button onClick={() => void refreshLoadSummary()}>
                  Đối soát tải trọng
                </Button>
              ) : null}
              <Button
                icon={<PrinterOutlined />}
                loading={saving}
                disabled={!trip.packages.length}
                onClick={() =>
                  void printPackageLabels(
                    trip.packages.map((row) => row.packageId),
                  )
                }
              >
                In tem toàn bộ
              </Button>
              {canCancelTrip &&
              (trip.status === 'PLANNED' || trip.status === 'LOADING') ? (
                <Button danger onClick={() => setCancelOpen(true)}>
                  Hủy chuyến
                </Button>
              ) : null}
              {canArriveTrip && trip.status === 'DEPARTED' ? (
                <Button
                  type="primary"
                  loading={saving}
                  onClick={() => void arrive()}
                >
                  Đã đến kho
                </Button>
              ) : null}
              {canUnloadTrip &&
              trip.status === 'ARRIVED' &&
              !trip.unloadingStartedAt ? (
                <Button
                  type="primary"
                  loading={saving}
                  onClick={() => void startUnloading()}
                >
                  Bắt đầu dỡ kiện
                </Button>
              ) : null}
            </Space>
          }
        >
          <Descriptions size="small" column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="Tuyến">
              {trip.route.name} ({trip.route.code})
            </Descriptions.Item>
            <Descriptions.Item label="Xe">
              {trip.vehicle.plateNumber}
            </Descriptions.Item>
            <Descriptions.Item label="Tài xế">
              {trip.driver.fullName}
            </Descriptions.Item>
            <Descriptions.Item label="Mã chuyến">{trip.id}</Descriptions.Item>
            <Descriptions.Item label="Lộ trình">
              {trip.originHub.name} → {trip.destinationHub.name}
            </Descriptions.Item>
            <Descriptions.Item label="Phiên kế hoạch">
              {trip.planVersion}
            </Descriptions.Item>
          </Descriptions>
          <TripResourcePanel
            trip={trip}
            canPlan={canPlanTrip}
            onChanged={() => void loadTripDetails(trip.id)}
          />
          <Card
            size="small"
            title="Tiến trình chuyến"
            style={{ margin: '12px 0 16px' }}
          >
            <Steps
              current={
                trip.status === 'LOADING'
                  ? 1
                  : trip.status === 'DEPARTED'
                    ? 2
                    : trip.status === 'ARRIVED'
                      ? 3
                      : trip.status === 'CLOSED'
                        ? 4
                        : 0
              }
              status={
                trip.status === 'CANCELLED'
                  ? 'error'
                  : trip.status === 'CLOSED'
                    ? 'finish'
                    : 'process'
              }
              items={[
                {
                  title: 'Kế hoạch',
                  description: dayjs(trip.createdAt).format(
                    'DD/MM/YYYY HH:mm',
                  ),
                },
                {
                  title: 'Xếp hàng lên xe',
                  description: `${trip.packages.filter((row) => row.status === 'LOADED' || row.status === 'UNLOADED').length}/${trip.packages.length} kiện`,
                },
                {
                  title: 'Xuất bến',
                  description: trip.departedAt
                    ? dayjs(trip.departedAt).format('DD/MM/YYYY HH:mm')
                    : trip.plannedDepartureAt
                      ? `Dự kiến ${dayjs(trip.plannedDepartureAt).format('DD/MM/YYYY HH:mm')}`
                      : undefined,
                },
                {
                  title: 'Đến kho đích',
                  description: trip.arrivedAt
                    ? dayjs(trip.arrivedAt).format('DD/MM/YYYY HH:mm')
                    : undefined,
                },
                {
                  title: 'Hoàn tất dỡ kiện',
                  description: trip.unloadingCompletedAt
                    ? dayjs(trip.unloadingCompletedAt).format(
                        'DD/MM/YYYY HH:mm',
                      )
                    : undefined,
                },
              ]}
            />
            {trip.status === 'CANCELLED' ? (
              <Alert
                type="error"
                showIcon
                message="Chuyến đã bị hủy"
                style={{ marginTop: 16 }}
              />
            ) : null}
          </Card>
          {trip.status === 'PLANNED' || trip.status === 'LOADING' ? (
            <Card
              size="small"
              title="Phiên Loading và thao tác chuyến"
              style={{ margin: '12px 0' }}
            >
              {trip.status === 'LOADING' && readiness ? (
                <Alert
                  type={
                    readiness.canDepart
                      ? 'success'
                      : readiness.fullyLoaded
                        ? 'warning'
                        : 'info'
                  }
                  showIcon
                  style={{ marginBottom: 12 }}
                  message={
                    <Tooltip
                      title={
                        readiness.blocking.length
                          ? describeDepartureBlockers(readiness.blocking)
                          : undefined
                      }
                    >
                      <span
                        style={{
                          cursor: readiness.blocking.length
                            ? 'help'
                            : 'default',
                        }}
                      >
                        {readiness.canDepart
                          ? 'Đã đủ kiện — Sẵn sàng xuất chuyến'
                          : readiness.fullyLoaded
                            ? 'Đã đủ kiện — còn bước chặn xuất chuyến'
                            : `Chưa đủ kiện (${readiness.loadedCount}/${readiness.plannedCount})`}
                        {readiness.blocking.length ? (
                          <InfoCircleOutlined
                            style={{ marginLeft: 8, color: '#8c8c8c' }}
                          />
                        ) : null}
                      </span>
                    </Tooltip>
                  }
                  description={
                    readiness.canDepart ? (
                      <>
                        Đã chất {readiness.loadedCount}/
                        {readiness.plannedCount} kiện ·{' '}
                        {readiness.loadedWeightKg}/
                        {readiness.maxPayloadKg} kg. Hệ thống chỉ đánh dấu
                        DEPARTED khi bạn bấm “Xác nhận xuất chuyến”.
                      </>
                    ) : null
                  }
                />
              ) : null}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 16,
                }}
              >
                {trip.status === 'LOADING' ? (
                  <QRCodeSVG value={loadingUrl} size={168} />
                ) : null}
                <Space
                  direction="vertical"
                  size={12}
                  style={{
                    flex: 1,
                    minWidth: 280,
                    alignItems: 'stretch',
                    justifyContent: 'center',
                  }}
                >
                  <Space
                    wrap
                    size={16}
                    style={{
                      justifyContent: 'flex-end',
                      width: '100%',
                      marginLeft: 'auto',
                    }}
                  >
                    {trip.status === 'LOADING' ? (
                      <Button
                        type="primary"
                        onClick={() =>
                          history.push(`/dieu-phoi/loading/${trip.id}`)
                        }
                      >
                        Mở trang Loading
                      </Button>
                    ) : null}
                    {lastLoadingTripId && lastLoadingTripId !== trip.id ? (
                      <Tooltip title="Mở chuyến Loading gần nhất được lưu trên thiết bị này. Nếu chuyến đã kết thúc, ứng dụng sẽ báo và không mở phiên cũ.">
                        <Button
                          loading={saving}
                          onClick={() => void openLastLoadingSession()}
                        >
                          Mở phiên gần nhất
                        </Button>
                      </Tooltip>
                    ) : null}
                  </Space>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: 8,
                      width: '100%',
                      flexWrap: 'wrap',
                      marginTop: 16,
                    }}
                  >
                    {canStartLoading && trip.status === 'PLANNED' ? (
                      <Button
                        type="primary"
                        icon={<TruckOutlined />}
                        loading={saving}
                        onClick={() => void startLoading()}
                      >
                        Bắt đầu xếp hàng
                      </Button>
                    ) : null}
                    {canRequestDeparture &&
                    trip.status === 'LOADING' &&
                    trip.packages.some((row) => row.status === 'PLANNED') ? (
                      <Space.Compact
                        style={{
                          flex: '1 1 420px',
                          width: 640,
                          maxWidth: 640,
                          minWidth: 260,
                        }}
                      >
                        <Input
                          style={{ flex: 1, minWidth: 0 }}
                          value={approvalReason}
                          onChange={(event) =>
                            setApprovalReason(event.target.value)
                          }
                          placeholder="Lý do xin duyệt"
                        />
                        <Button
                          loading={saving}
                          style={{ width: 120 }}
                          onClick={() => void requestApproval()}
                        >
                          Xin duyệt
                        </Button>
                      </Space.Compact>
                    ) : null}
                    {canDepartTrip && trip.status === 'LOADING' ? (
                      <Tooltip
                        title={
                          readiness && !readiness.canDepart
                            ? describeDepartureBlockers(readiness.blocking)
                            : undefined
                        }
                      >
                        <Button
                          type="primary"
                          loading={saving}
                          disabled={!readiness?.canDepart}
                          onClick={() => void confirmDeparture()}
                        >
                          Xác nhận xuất chuyến
                        </Button>
                      </Tooltip>
                    ) : null}
                  </div>
                </Space>
              </div>
            </Card>
          ) : null}
          {canReadTripPosition && trip ? (
            <div style={{ margin: '8px 0 16px' }}>
              <TripLiveMap
                tripId={trip.id}
                tripNumber={trip.tripNumber}
                planVersion={trip.planVersion}
                routeFromCurrentPosition
                enabled={trip.status !== 'CANCELLED'}
              />
            </div>
          ) : null}
          {loadSummary ? (
            <Space wrap style={{ margin: '8px 0 16px' }}>
              <Statistic
                title="Tải trọng tối đa"
                value={loadSummary.maxPayloadKg}
                suffix="kg"
              />
              <Statistic
                title="Tải đã xếp"
                value={loadSummary.loadedWeightKg}
                suffix="kg"
              />
              <Statistic
                title="Còn lại"
                value={loadSummary.remainingPayloadKg}
                suffix="kg"
              />
              <Statistic title="Kiện đã xếp" value={loadSummary.loadedCount} />
            </Space>
          ) : null}
          {canPlanTrip && trip.status === 'PLANNED' ? (
            <Space
              direction="vertical"
              style={{ width: '100%', maxWidth: 700, margin: '8px 0 16px' }}
            >
              {canEditTripPackages ? (
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Space.Compact block>
                    <Select
                      showSearch
                      allowClear
                      filterOption={false}
                      loading={packageChoicesLoading}
                      value={addPackageId || undefined}
                      onChange={(value?: string) => setAddPackageId(value ?? '')}
                      onSearch={searchEligiblePackages}
                      placeholder="Tìm kiện đủ điều kiện xếp lên chuyến"
                      style={{ flex: 1 }}
                      options={eligiblePackages.map((parcel) => ({
                        value: parcel.id,
                        label: packageLabel(parcel),
                      }))}
                      notFoundContent={
                        packageChoicesLoading
                          ? 'Đang tìm kiện...'
                          : 'Không có kiện phù hợp. Hãy nhập kiện tại đúng Hub, xác nhận nhận kho và cân khối lượng.'
                      }
                    />
                    <Button
                      icon={<PlusOutlined />}
                      loading={saving}
                      disabled={!addPackageId || addPackageReason.trim().length < 3}
                      onClick={() => void addPackage()}
                    >
                      Thêm kiện
                    </Button>
                  </Space.Compact>
                  <Input
                    maxLength={500}
                    value={addPackageReason}
                    onChange={(event) => setAddPackageReason(event.target.value)}
                    placeholder="Lý do bổ sung kiện vào kế hoạch (bắt buộc)"
                  />
                </Space>
              ) : (
                <Typography.Text type="secondary">
                  Cần quyền đọc kiện hàng để tìm kiếm và thêm kiện vào kế hoạch.
                </Typography.Text>
              )}
            </Space>
          ) : null}
          {trip.status === 'ARRIVED' &&
          trip.unloadingStartedAt &&
          canUnloadTrip ? (
            <Card
              size="small"
              title="Dỡ kiện tại kho đích"
              style={{ margin: '12px 0' }}
            >
              <Flex align="center" gap={16} wrap style={{ marginBottom: 16 }}>
                <QRCodeSVG value={unloadingUrl} size={168} />
                <Space direction="vertical" size={8}>
                  <Button
                    type="primary"
                    onClick={() =>
                      history.push(`/dieu-phoi/loading/${trip.id}?mode=unload`)
                    }
                  >
                    Mở phiên dỡ trên điện thoại
                  </Button>
                  <Typography.Text type="secondary">
                    Quét QR để mở camera và xác nhận từng kiện dỡ xuống tại kho
                    đích.
                  </Typography.Text>
                </Space>
              </Flex>
              <Alert
                type="info"
                showIcon
                message="Dỡ kiện bằng camera QR"
                description="Màn hình này không nhập mã kiện thủ công. Nhân viên quét QR từng kiện bằng điện thoại; Backend ghi nhận kiện đã dỡ tại kho đích và tự đối soát. Kiện hư hỏng được đánh dấu ngay trên phiên quét."
              />
            </Card>
          ) : null}
          <Table<Trip['packages'][number]>
            rowKey="packageId"
            size="small"
            columns={tripColumns}
            dataSource={trip.packages}
            pagination={false}
            locale={{
              emptyText: <Empty description="Chuyến chưa có kiện trong kế hoạch." />,
            }}
          />
        </Card>
      ) : null}
    </Space>
  );

  return (
    <PageContainer
      title="Vận tải và điều phối"
    
    >
      <Tabs
        activeKey={activeTmsTab}
        onChange={(key) => {
          const params = new URLSearchParams(location.search);
          params.set('tag', TMS_TAG_BY_TAB[key] ?? 'chuyen-xe');
          history.replace(
            `${location.pathname}?${params.toString()}${location.hash}`,
          );
        }}
        items={[
          ...(canReadVehicles || canCreateVehicle || canUpdateVehicle
            ? [
                {
                  key: 'vehicles',
                  label: 'Phương tiện',
                  children: (
                    <Card
                      title="Phương tiện"
                      extra={
                        canCreateVehicle ? (
                          <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={() => openVehicleModal()}
                          >
                            Thêm phương tiện
                          </Button>
                        ) : null
                      }
                    >
                      <Table<Vehicle>
                        rowKey="id"
                        size="small"
                        columns={loadVehicleColumns}
                        dataSource={vehicles}
                        onChange={(pagination, _filters, sorter, extra) => {
                          const nextSort = sortStateFromAntd(sorter, extra, {
                            sortBy: 'plateNumber',
                            sortOrder: 'asc',
                          });
                          if (nextSort) {
                            setVehicleSort(nextSort);
                            void loadVehiclePage(1, nextSort);
                            return;
                          }
                          if (extra.action === 'paginate') {
                            void loadVehiclePage(pagination.current ?? 1);
                          }
                        }}
                        pagination={{
                          current: vehiclePage,
                          pageSize: 25,
                          total: vehicleTotal,
                          showSizeChanger: false,
                        }}
                        locale={{ emptyText: 'Chưa có phương tiện.' }}
                      />
                    </Card>
                  ),
                },
              ]
            : []),
          ...(canReadDrivers || canCreateDriver || canUpdateDriver
            ? [
                {
                  key: 'drivers',
                  label: 'Tài xế',
                  children: (
                    <Card
                      title="Tài xế"
                      extra={
                        canCreateDriver ? (
                          <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={() => openDriverModal()}
                          >
                            Thêm tài xế
                          </Button>
                        ) : null
                      }
                    >
                      <Table<Driver>
                        rowKey="id"
                        size="small"
                        columns={driverColumns}
                        dataSource={drivers}
                        pagination={{
                          current: driverPage,
                          pageSize: 25,
                          total: driverTotal,
                          showSizeChanger: false,
                          onChange: (page) => void loadDriverPage(page),
                        }}
                        locale={{ emptyText: 'Chưa có tài xế.' }}
                      />
                    </Card>
                  ),
                },
              ]
            : []),
          ...(canReadRoutes || canCreateRoute
            ? [
                {
                  key: 'routes',
                  label: 'Tuyến đường',
                  children: (
                    <Card
                      title="Tuyến đường"
                      extra={
                        canCreateRoute || canUpdateRoute ? (
                          <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={() => openRouteEditor()}
                          >
                            Tạo tuyến
                          </Button>
                        ) : null
                      }
                    >
                      <Table<LogisticsRoute>
                        rowKey="id"
                        size="small"
                        columns={routeColumns}
                        dataSource={routes}
                        pagination={{
                          current: routePage,
                          pageSize: 25,
                          total: routeTotal,
                          showSizeChanger: false,
                          onChange: (page) => void loadRoutePage(page),
                        }}
                        locale={{ emptyText: 'Chưa có tuyến đường.' }}
                      />
                    </Card>
                  ),
                },
              ]
            : []),
          ...(canReadTrips || canCreateTrip
            ? [{ key: 'trips', label: 'Chuyến xe', children: tripTab }]
            : []),
        ]}
      />

      <Modal
        title={editingVehicle ? 'Cập nhật phương tiện' : 'Thêm phương tiện'}
        open={vehicleOpen}
        onCancel={() => {
          setVehicleOpen(false);
          setEditingVehicle(undefined);
          vehicleForm.resetFields();
        }}
        onOk={() => vehicleForm.submit()}
        confirmLoading={saving}
        okText="Lưu"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<VehicleForm>
          form={vehicleForm}
          layout="vertical"
          onFinish={saveVehicle}
        >
          <Form.Item
            label="Biển số xe"
            name="plateNumber"
            rules={[{ required: true }]}
          >
            <Input maxLength={32} />
          </Form.Item>
          <Form.Item label="Loại xe" name="type" rules={[{ required: true }]}>
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            label="Nguồn xe"
            name="ownership"
            initialValue="COMPANY"
            rules={[{ required: true }]}
          >
            <Select<VehicleOwnership>
              options={(['COMPANY', 'EXTERNAL'] as VehicleOwnership[]).map(
                (value) => ({ value, label: VEHICLE_OWNERSHIP_LABEL[value] }),
              )}
            />
          </Form.Item>
          <Form.Item
            label="Hub hiện tại"
            name="currentHubId"
            extra="Để trống nếu chưa xác định vị trí xe."
          >
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Chưa xác định"
              options={activeHubOptions}
            />
          </Form.Item>
          <Form.Item
            label="Tải trọng tối đa (kg)"
            name="maxPayloadKg"
            extra="Không thể đổi tải trọng khi xe đang có chuyến hoạt động."
            rules={[
              { required: true },
              {
                pattern: /^(?=.*[1-9])\d+(?:\.\d{1,3})?$/,
                message: 'Nhập tải trọng dương tối đa 3 chữ số thập phân.',
              },
            ]}
          >
            <Input inputMode="decimal" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editingDriver ? 'Cập nhật tài xế' : 'Thêm tài xế'}
        open={driverOpen}
        onCancel={() => {
          setDriverOpen(false);
          setEditingDriver(undefined);
          driverForm.resetFields();
        }}
        onOk={() => driverForm.submit()}
        confirmLoading={saving}
        okText="Lưu"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<DriverForm>
          form={driverForm}
          layout="vertical"
          onFinish={saveDriver}
        >
          <Form.Item label="Mã tài xế" name="code" rules={[{ required: true }]}>
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            label="Họ tên"
            name="fullName"
            rules={[{ required: true }]}
          >
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item label="Số điện thoại" name="phone">
            <Input maxLength={32} />
          </Form.Item>
          <Form.Item label="Số giấy phép lái xe" name="licenseNumber">
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            label="Tài khoản đăng nhập của tài xế"
            name="userId"
            extra="Tài khoản này dùng để mở trang xếp/dỡ kiện và chia sẻ GPS. Có thể bỏ trống để gỡ liên kết."
          >
            <Select
              allowClear
              showSearch
              filterOption={false}
              loading={linkableAccountsLoading}
              onSearch={(value) => void loadLinkableAccounts(value, editingDriver?.user)}
              onFocus={() => {
                if (!linkableAccounts.length) {
                  void loadLinkableAccounts('', editingDriver?.user);
                }
              }}
              placeholder="Chọn tài khoản đăng nhập (có thể để trống)"
              options={linkableAccounts.map((account) => ({
                value: account.id,
                label: `${account.fullName} (${account.email})`,
              }))}
              notFoundContent={
                linkableAccountsLoading
                  ? 'Đang tải tài khoản...'
                  : 'Không còn tài khoản nào để liên kết.'
              }
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editingRoute ? 'Sửa tuyến vận chuyển' : 'Tạo tuyến vận chuyển'}
        open={routeOpen}
        onCancel={() => {
          setRouteOpen(false);
          setEditingRoute(undefined);
          setRouteStops([]);
          routeForm.resetFields();
        }}
        onOk={() => routeForm.submit()}
        confirmLoading={saving}
        okText={editingRoute ? 'Lưu tuyến' : 'Tạo tuyến'}
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<RouteForm>
          form={routeForm}
          layout="vertical"
          onFinish={saveRoute}
        >
          <Form.Item label="Mã tuyến" name="code" rules={[{ required: true }]}>
            <Input maxLength={64} disabled={Boolean(editingRoute)} />
          </Form.Item>
          <Form.Item label="Tên tuyến" name="name" rules={[{ required: true }]}>
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item
            label="Kho đi"
            name="originHubId"
            rules={[{ required: true }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              disabled={Boolean(editingRoute)}
              options={routeHubOptions}
            />
          </Form.Item>
          <Form.Item
            label="Kho đến"
            name="destinationHubId"
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator: (_rule, value?: string) =>
                  value && value === getFieldValue('originHubId')
                    ? Promise.reject(
                        new Error('Kho đến phải khác kho đi của tuyến.'),
                      )
                    : Promise.resolve(),
              }),
            ]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              disabled={Boolean(editingRoute)}
              options={routeDestinationOptions}
            />
          </Form.Item>
          <Form.Item label="Khoảng cách (km)" name="distanceKm">
            <Input inputMode="decimal" />
          </Form.Item>
          <Form.Item label="Thời gian dự kiến (phút)" name="estimatedMinutes">
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            label={
              <span>
                Hub dừng trung gian (không bắt buộc)
                {routeInUse ? (
                  <Tooltip title={`Tuyến đã dùng cho ${routeInUse} chuyến — có thể sửa điểm dừng, lộ trình chuyến xe mới sẽ áp dụng thay đổi này.`}>
                    <InfoCircleOutlined style={{ color: '#faad14', marginLeft: 6, cursor: 'pointer' }} />
                  </Tooltip>
                ) : null}
              </span>
            }
          >
            <Space direction="vertical" style={{ width: '100%' }}>
              <Select
                showSearch
                allowClear
                value={undefined}
                optionFilterProp="label"
                placeholder="Chọn Hub trung gian để thêm vào tuyến"
                onChange={(value?: string) => {
                  if (value && !routeStops.includes(value)) {
                    setRouteStops((current) => [...current, value]);
                  }
                }}
                options={hubs
                  .filter(
                    (hub) =>
                      !routeStops.includes(hub.id) &&
                      hub.id !== selectedRouteOriginHubId &&
                      hub.id !== selectedRouteDestinationHubId,
                  )
                  .map((hub) => ({
                    value: hub.id,
                    label: `${hub.name} (${hub.code})`,
                  }))}
              />
              <Space direction="vertical" style={{ width: '100%' }}>
                {routeStops.map((hubId, index) => (
                  <Space key={hubId} style={{ width: '100%' }}>
                    <Tag color="blue">Bước {index + 2}</Tag>
                    <Typography.Text>
                      {hubs.find((hub) => hub.id === hubId)?.name ?? hubId}
                    </Typography.Text>
                    <Button
                      size="small"
                      icon={<ArrowUpOutlined />}
                      disabled={index === 0}
                      onClick={() => moveRouteStop(index, -1)}
                    />
                    <Button
                      size="small"
                      icon={<ArrowDownOutlined />}
                      disabled={index === routeStops.length - 1}
                      onClick={() => moveRouteStop(index, 1)}
                    />
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() =>
                        setRouteStops((current) =>
                          current.filter((id) => id !== hubId),
                        )
                      }
                    />
                  </Space>
                ))}
              </Space>
            </Space>
          </Form.Item>
    
        </Form>
      </Modal>

      <Modal
        title={editingTrip ? `Sửa chuyến ${editingTrip.tripNumber}` : 'Tạo chuyến xe'}
        open={tripOpen}
        width={720}
        onCancel={() => {
          setTripOpen(false);
          setEditingTrip(undefined);
          tripForm.resetFields();
        }}
        onOk={() => tripForm.submit()}
        confirmLoading={saving}
        okText={editingTrip ? 'Lưu thay đổi' : 'Tạo chuyến'}
        cancelText="Hủy"
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'calc(85vh - 120px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '16px 24px',
          },
        }}
      >
        <Form<TripForm> form={tripForm} layout="vertical" onFinish={saveTrip}>
          <Form.Item name="resourceMode" initialValue="READY" hidden>
            <Input />
          </Form.Item>

          <Row gutter={[16, 0]}>
            <Col xs={24} sm={12}>
              <Form.Item
                label="Tuyến"
                name="routeId"
                rules={[{ required: true, message: 'Vui lòng chọn tuyến.' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  onChange={handleRouteChange}
                  placeholder="Chọn tuyến vận chuyển"
                  options={routes.map((route) => ({
                    value: route.id,
                    label: `${route.name} · ${route.originHub.name} → ${route.destinationHub.name}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Giờ khởi hành dự kiến" name="plannedDepartureAt">
                <Input type="datetime-local" />
              </Form.Item>
            </Col>

            <Col xs={24} sm={12}>
              <Form.Item
                label="Hub xuất phát"
                name="originHubId"
                rules={[
                  {
                    required: true,
                    message: 'Chọn Hub đi từ các điểm dừng của tuyến.',
                  },
                ]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  disabled={!selectedRoute}
                  onChange={handleOriginHubChange}
                  placeholder={
                    selectedRoute ? 'Chọn điểm dừng xuất phát' : 'Chọn tuyến trước'
                  }
                  options={routeStopOptions.map((stop) => ({
                    value: stop.hubId,
                    label: `${stop.sequence}. ${stop.hub.name} (${stop.hub.code})`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                label="Hub đích"
                name="destinationHubId"
                rules={[
                  {
                    required: true,
                    message: 'Chọn Hub đến hợp lệ theo thứ tự điểm dừng.',
                  },
                ]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  disabled={!selectedRoute || !selectedOriginHubId}
                  placeholder={
                    selectedOriginHubId ? 'Chọn điểm dừng đến' : 'Chọn Hub đi trước'
                  }
                  options={destinationStopOptions.map((stop) => ({
                    value: stop.hubId,
                    label: `${stop.sequence}. ${stop.hub.name} (${stop.hub.code})`,
                  }))}
                />
              </Form.Item>
            </Col>

            {!editingTrip ? <Col xs={24} sm={12}>
              <Form.Item
                label="Phương tiện"
                name="vehicleId"
                rules={[{ required: true, message: 'Chọn xe cho chuyến.' }]}
              >
                <Select
                  showSearch={{ optionFilterProp: 'label' }}
                  loading={resourceLoading}
                  disabled={!selectedOriginHubId}
                  placeholder={
                    selectedOriginHubId
                      ? 'Tìm theo biển số hoặc loại xe'
                      : 'Chọn Hub đi trước'
                  }
                  options={resourceVehicleOptions}
                  notFoundContent={
                    resourceLoading
                      ? 'Đang tải xe...'
                      : 'Không có xe nào phù hợp.'
                  }
                />
              </Form.Item>
            </Col> : null}
            {!editingTrip ? <Col xs={24} sm={12}>
              <Form.Item
                label="Tài xế"
                name="driverId"
                rules={[{ required: true, message: 'Chọn tài xế cho chuyến.' }]}
              >
                <Select
                  showSearch={{ optionFilterProp: 'label' }}
                  loading={resourceLoading}
                  disabled={!selectedOriginHubId}
                  placeholder={
                    selectedOriginHubId
                      ? 'Tìm theo tên, mã hoặc SĐT'
                      : 'Chọn Hub đi trước'
                  }
                  options={resourceDriverOptions}
                  notFoundContent={
                    resourceLoading
                      ? 'Đang tải tài xế...'
                      : 'Không có tài xế nào phù hợp.'
                  }
                />
              </Form.Item>
            </Col> : null}

            {selectedRouteId &&
            selectedOriginHubId &&
            selectedDestinationHubId ? (
              <Col span={24}>
                <div style={{ marginBottom: 16 }}>
                  <TripRoutePreview
                    status={routePreview.status}
                    loading={routePreview.loading}
                    height={180}
                    title="Đường chạy dự kiến của chuyến"
                  />
                </div>
              </Col>
            ) : null}

            {resourceCheck && !resourceCheck.ok ? (
              <Col span={24}>
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 16 }}
                  title="Không thể tạo chuyến với tài nguyên đã chọn"
                  description={describeResourceCheckFailure(resourceCheck)}
                />
              </Col>
            ) : null}

            {canEditTripPackages ? (
              <Col span={24}>
                <Form.Item
                  label="Kiện hàng đưa vào kế hoạch"
                  name="packageIds"
                  style={{ marginBottom: 8 }}
                >
                  <Select
                    mode="multiple"
                    showSearch
                    allowClear
                    filterOption={false}
                    loading={packageChoicesLoading}
                    disabled={
                      !selectedRouteId ||
                      !selectedOriginHubId ||
                      !selectedDestinationHubId
                    }
                    onSearch={searchPackageChoices}
                    onPopupScroll={(event) => {
                      const { scrollTop, scrollHeight, clientHeight } =
                        event.currentTarget;
                      if (scrollTop + clientHeight >= scrollHeight - 24) {
                        loadMorePackageChoices();
                      }
                    }}
                    placeholder="Tìm mã kiện, chọn một hoặc nhiều kiện"
                    options={tripPackageOptions}
                    notFoundContent={
                      packageChoicesLoading
                        ? 'Đang tìm kiện...'
                        : selectedRouteId &&
                            selectedOriginHubId &&
                            selectedDestinationHubId
                          ? 'Không có kiện phù hợp. Hãy nhập kiện tại đúng Hub, xác nhận nhận kho và cân khối lượng.'
                          : 'Chọn Route, Hub đi và Hub đến trước để tìm kiện phù hợp.'
                    }
                  />
                </Form.Item>
              </Col>
            ) : (
              <Col span={24}>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Chưa thể cập nhật kế hoạch kiện: tài khoản cần quyền xem và lập kế hoạch kiện. Các kiện hiện tại sẽ được giữ nguyên.
                </Typography.Text>
              </Col>
            )}
          </Row>
        </Form>
      </Modal>

      <Modal
        title="Hủy chuyến"
        open={cancelOpen}
        onCancel={() => {
          setCancelOpen(false);
          cancelForm.resetFields();
        }}
        onOk={() => cancelForm.submit()}
        confirmLoading={saving}
        okText="Hủy chuyến"
        okButtonProps={{ danger: true }}
        cancelText="Đóng"
        destroyOnHidden
      >
        <Form form={cancelForm} layout="vertical" onFinish={cancelCurrentTrip}>
          <Form.Item
            label="Lý do hủy"
            name="reason"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Nhập lý do hủy chuyến.',
              },
              {
                // The Backend trims the reason before checking 3..500 characters.
                validator: (_, value?: string) => {
                  const length = (value ?? '').trim().length;
                  return !length || (length >= 3 && length <= 500)
                    ? Promise.resolve()
                    : Promise.reject(new Error('Lý do phải từ 3 đến 500 ký tự.'));
                },
              },
            ]}
          >
            <Input.TextArea
              rows={3}
              maxLength={500}
              showCount
              placeholder="Ví dụ: xe hỏng, đổi kế hoạch điều phối"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Xoá hoàn toàn chuyến đã lưu trữ"
        open={tripPurgeOpen}
        onCancel={() => {
          setTripPurgeOpen(false);
          purgeForm.resetFields();
        }}
        onOk={() => purgeForm.submit()}
        confirmLoading={tripPurging}
        okText="Xoá vĩnh viễn"
        okButtonProps={{
          danger: true,
          disabled: (purgeConfirmInput ?? '').trim() !== TRIP_PURGE_CONFIRM_WORD,
        }}
        cancelText="Hủy"
        destroyOnHidden
      >
        <Typography.Paragraph>
          Xoá vĩnh viễn {tripSelectedKeys.length} chuyến đã lưu trữ? Hành
          động này KHÔNG thể hoàn tác.
        </Typography.Paragraph>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
          Chỉ xoá được chuyến không còn chứng từ (manifest/phiếu xuất
          chuyến), kiện đã xếp/dỡ hoặc lịch sử GPS. Chuyến còn dữ liệu liên
          quan vẫn được giữ lại và báo lý do.
        </Typography.Paragraph>
        <Form
          form={purgeForm}
          layout="vertical"
          onFinish={() => void submitTripPurge()}
        >
          <Form.Item
            label={`Gõ ${TRIP_PURGE_CONFIRM_WORD} để xác nhận`}
            name="confirm"
            rules={[
              {
                validator: (_, value?: string) =>
                  (value ?? '').trim() === TRIP_PURGE_CONFIRM_WORD
                    ? Promise.resolve()
                    : Promise.reject(
                        new Error(
                          `Gõ đúng ${TRIP_PURGE_CONFIRM_WORD} (viết hoa) để xác nhận.`,
                        ),
                      ),
              },
            ]}
          >
            <Input autoComplete="off" placeholder={TRIP_PURGE_CONFIRM_WORD} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default TmsPage;
