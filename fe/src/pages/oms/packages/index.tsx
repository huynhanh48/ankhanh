import { fetchPackagesExcel } from '@/services/ankhanh/api';
import { downloadFile } from '@/services/ankhanh/download';
import {
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  FileExcelOutlined,
  PlusOutlined,
  PrinterOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import {
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Descriptions,
  Divider,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  QRCode,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  archivePackages,
  createPackage,
  fetchPackageLabelsPdf,
  fetchShipmentDocumentPdf,
  getApiErrorMessage,
  getHubLocations,
  getHubs,
  getPackage,
  getPackageEvents,
  getPackages,
  getShipment,
  getShipments,
  type Hub,
  type PackageEvent,
  restorePackages,
  type Package as ShipmentPackage,
  type Shipment,
  updatePackage,
  type WarehouseLocation,
} from '@/services/ankhanh/api';
import { openDocument } from '@/services/ankhanh/download';
import { sortStateFromAntd } from '@/services/ankhanh/table';

type PackageForm = {
  shipmentId: string;
  description?: string;
  currentHubId?: string;
  warehouseLocationId?: string;
  weightKg?: string;
  lengthCm?: string;
  widthCm?: string;
  heightCm?: string;
  volumeCbm?: string | null;
};

type MeasurementsForm = {
  description?: string | null;
  weightKg?: string;
  lengthCm?: string;
  widthCm?: string;
  heightCm?: string;
  volumeCbm?: string | null;
};

type PackageAdvancedFilters = {
  status?: string;
  currentHubId?: string;
};

type PackageColumnKey =
  | 'trackingNumber'
  | 'shipmentNumber'
  | 'currentHub'
  | 'status'
  | 'weightKg'
  | 'dimensions'
  | 'volumeCbm'
  | 'print'
  | 'actions';

const DEFAULT_PACKAGE_COLUMNS: PackageColumnKey[] = [
  'trackingNumber',
  'shipmentNumber',
  'currentHub',
  'status',
  'print',
  'actions',
];

const eventLabels: Record<string, string> = {
  CREATED: 'Tạo kiện',
  MEASURED: 'Cập nhật cân đo',
  PICKED_UP: 'Đã lấy hàng',
  HUB_RECEIVED: 'Nhập kho',
  HUB_DISPATCHED: 'Rời kho',
  SCANNED: 'Đã quét mã',
  DEPARTED: 'Rời điểm trung chuyển',
  ARRIVED: 'Đến điểm trung chuyển',
  LOADED: 'Đã xếp lên xe',
  UNLOADED: 'Đã dỡ khỏi xe',
  DELIVERED: 'Giao hàng thành công',
  EXCEPTION: 'Phát sinh ngoại lệ',
};

const statusLabels: Record<string, { label: string; color: string }> = {
  CREATED: { label: 'Mới tạo', color: 'blue' },
  RECEIVED: { label: 'Đã tiếp nhận', color: 'cyan' },
  AT_HUB: { label: 'Tại kho', color: 'cyan' },
  IN_TRANSIT: { label: 'Đang vận chuyển', color: 'processing' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', color: 'processing' },
  DELIVERED: { label: 'Đã giao', color: 'green' },
  RETURNED: { label: 'Đã hoàn', color: 'orange' },
  LOST: { label: 'Thất lạc', color: 'red' },
  DAMAGED: { label: 'Hư hỏng', color: 'red' },
  CANCELLED: { label: 'Đã hủy', color: 'default' },
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));

const measurementRule = (scale: number) => ({
  pattern: new RegExp(`^(?=.*[1-9])\\d+(?:\\.\\d{1,${scale}})?$`),
  message: `Nhập số dương, tối đa ${scale} chữ số thập phân.`,
});

const PackagesPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const { message } = App.useApp();
  const [createForm] = Form.useForm<PackageForm>();
  const [measurementsForm] = Form.useForm<MeasurementsForm>();
  const [shipmentOptions, setShipmentOptions] = useState<Shipment[]>([]);
  const [shipmentOptionsLoading, setShipmentOptionsLoading] = useState(false);
  const [printingShipmentDocument, setPrintingShipmentDocument] =
    useState(false);
  const shipmentOptionsRequest = useRef(0);
  const shipmentSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [packageId, setPackageId] = useState('');
  const [shipmentPackage, setShipmentPackage] = useState<ShipmentPackage>();
  const [packages, setPackages] = useState<ShipmentPackage[]>([]);
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);
  const packageSelectionScope = useRef('');
  const [archivedPackages, setArchivedPackages] = useState<ShipmentPackage[]>(
    [],
  );
  const [selectedArchivedPackageIds, setSelectedArchivedPackageIds] = useState<
    string[]
  >([]);
  const [archivedPackagesOpen, setArchivedPackagesOpen] = useState(false);
  const [archivedPackagesLoading, setArchivedPackagesLoading] = useState(false);
  const [archiveSaving, setArchiveSaving] = useState(false);
  const [listSearch, setListSearch] = useState('');
  const [shipmentFilterId, setShipmentFilterId] = useState(
    () => new URLSearchParams(window.location.search).get('shipmentId') ?? '',
  );
  const [shipmentFilterNumber, setShipmentFilterNumber] = useState('');
  const [listPage, setListPage] = useState(1);
  const [listTotal, setListTotal] = useState(0);
  const [events, setEvents] = useState<PackageEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [printingLabel, setPrintingLabel] = useState(false);
  const [sortState, setSortState] = useState<{
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }>({ sortBy: 'createdAt', sortOrder: 'desc' });
  const [labelWidthMm, setLabelWidthMm] = useState(70);
  const [labelHeightMm, setLabelHeightMm] = useState(50);
  const [labelWidthDraft, setLabelWidthDraft] = useState(70);
  const [labelHeightDraft, setLabelHeightDraft] = useState(50);
  const [packageAdvancedFilters, setPackageAdvancedFilters] =
    useState<PackageAdvancedFilters>({});
  const [packageFilterDraft, setPackageFilterDraft] =
    useState<PackageAdvancedFilters>({});
  const [packageVisibleColumns, setPackageVisibleColumns] = useState<
    PackageColumnKey[]
  >([]);
  const [packageVisibleColumnsDraft, setPackageVisibleColumnsDraft] = useState<
    PackageColumnKey[]
  >([]);
  const [packageSettingsOpen, setPackageSettingsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [measurementsOpen, setMeasurementsOpen] = useState(false);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [locations, setLocations] = useState<WarehouseLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const permissions = useMemo(
    () =>
      new Set(initialState?.currentUser?.permissions.map(({ code }) => code)),
    [initialState?.currentUser?.permissions],
  );
  const canCreate = permissions.has('package.create');
  const canRead = permissions.has('package.read');
  const canUpdateMeasurements = permissions.has('package.measurements.update');
  const canUpdatePackage =
    permissions.has('package.update') || permissions.has('oms:manage');
  const canArchivePackages =
    permissions.has('package.archive') || permissions.has('oms:manage');
  const canEditPackage = canUpdatePackage || canUpdateMeasurements;
  const canReadHubs = permissions.has('wms.hub.read');

  const loadPackages = useCallback(
    async (
      page = 1,
      search = '',
      sort: { sortBy?: string; sortOrder?: 'asc' | 'desc' } = sortState,
      filters: PackageAdvancedFilters = packageAdvancedFilters,
      selectedShipmentId = shipmentFilterId,
    ) => {
      if (!canRead) return;
      const selectionScope = JSON.stringify([search.trim(), selectedShipmentId, filters.status, filters.currentHubId]);
      if (packageSelectionScope.current !== selectionScope) {
        setSelectedPackageIds([]);
        packageSelectionScope.current = selectionScope;
      }
      setListLoading(true);
      try {
        if (selectedShipmentId) {
          const shipment = await getShipment(selectedShipmentId);
          const normalizedSearch = search.trim().toLocaleLowerCase();
          const matchingPackages = shipment.packages.filter((parcel) => {
            if (filters.status && parcel.status !== filters.status)
              return false;
            if (
              filters.currentHubId &&
              parcel.currentHub?.id !== filters.currentHubId
            ) {
              return false;
            }
            if (!normalizedSearch) return true;
            return (
              parcel.trackingNumber
                .toLocaleLowerCase()
                .includes(normalizedSearch) ||
              shipment.trackingNumber
                .toLocaleLowerCase()
                .includes(normalizedSearch) ||
              parcel.description?.toLocaleLowerCase().includes(normalizedSearch)
            );
          });
          const start = (page - 1) * 10;
          setPackages(matchingPackages.slice(start, start + 10));
          setListTotal(matchingPackages.length);
          setListPage(page);
          setShipmentFilterNumber(shipment.trackingNumber);
          return;
        }
        const result = await getPackages({
          page,
          pageSize: 10,
          search: search.trim() || undefined,
          status: filters.status,
          currentHubId: filters.currentHubId,
          sortBy: sort.sortBy,
          sortOrder: sort.sortOrder,
        });
        setPackages(result.items);
        setListTotal(result.total);
        setListPage(result.page);
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách kiện hàng.'),
        );
      } finally {
        setListLoading(false);
      }
    },
    [canRead, message, packageAdvancedFilters, shipmentFilterId, sortState],
  );

  const loadShipmentOptions = useCallback(
    async (search = '') => {
      const requestId = ++shipmentOptionsRequest.current;
      setShipmentOptionsLoading(true);
      try {
        const result = await getShipments({
          page: 1,
          pageSize: 25,
          search: search.trim() || undefined,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        });
        if (requestId !== shipmentOptionsRequest.current) return;
        setShipmentOptions((current) => {
          const selectedId = createForm.getFieldValue('shipmentId');
          const selected = current.find((item) => item.id === selectedId);
          return selected && !result.items.some((item) => item.id === selected.id)
            ? [...result.items, selected]
            : result.items;
        });
      } catch (error) {
        if (requestId === shipmentOptionsRequest.current) {
          message.error(
            getApiErrorMessage(error, 'Không thể tải danh sách đơn vận chuyển.'),
          );
        }
      } finally {
        if (requestId === shipmentOptionsRequest.current) {
          setShipmentOptionsLoading(false);
        }
      }
    },
    [createForm, message],
  );

  const searchShipmentOptions = (search: string) => {
    if (shipmentSearchTimer.current) clearTimeout(shipmentSearchTimer.current);
    shipmentSearchTimer.current = setTimeout(
      () => void loadShipmentOptions(search),
      300,
    );
  };

  const openCreateModal = () => {
    setCreateOpen(true);
    void loadShipmentOptions();
    const selectedShipmentId = createForm.getFieldValue('shipmentId');
    if (selectedShipmentId) {
      void getShipment(selectedShipmentId)
        .then((shipment) =>
          setShipmentOptions((current) =>
            current.some((item) => item.id === shipment.id)
              ? current
              : [...current, shipment],
          ),
        )
        .catch((error: unknown) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tải đơn vận chuyển đã chọn.'),
          ),
        );
    }
  };

  const searchPackageList = async () => {
    const search = listSearch.trim();
    if (search) {
      try {
        const result = await getShipments({
          page: 1,
          pageSize: 100,
          search,
        });
        const exactShipment = result.items.find(
          (item) =>
            item.trackingNumber.toLocaleLowerCase() ===
            search.toLocaleLowerCase(),
        );
        if (exactShipment) {
          setShipmentFilterId(exactShipment.id);
          setShipmentFilterNumber(exactShipment.trackingNumber);
          setListSearch('');
          setListPage(1);
          const query = new URLSearchParams(window.location.search);
          query.set('shipmentId', exactShipment.id);
          window.history.replaceState(
            window.history.state,
            '',
            `/kien-hang?${query.toString()}`,
          );
          await loadPackages(
            1,
            '',
            sortState,
            packageAdvancedFilters,
            exactShipment.id,
          );
          return;
        }
      } catch (error) {
        message.error(
          getApiErrorMessage(error, 'Không thể tìm đơn vận chuyển.'),
        );
        return;
      }
    }

    setShipmentFilterId('');
    setShipmentFilterNumber('');
    const query = new URLSearchParams(window.location.search);
    query.delete('shipmentId');
    window.history.replaceState(
      window.history.state,
      '',
      `/kien-hang${query.size ? `?${query.toString()}` : ''}`,
    );
    await loadPackages(1, search, sortState, packageAdvancedFilters, '');
  };

  const loadArchivedPackages = useCallback(async () => {
    if (!canRead || !canArchivePackages) return;
    setArchivedPackagesLoading(true);
    try {
      const result = await getPackages({
        page: 1,
        pageSize: 100,
        archived: true,
        shipmentId: shipmentFilterId || undefined,
      });
      setArchivedPackages(result.items);
      setSelectedArchivedPackageIds([]);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể tải kiện đã lưu trữ.'),
      );
    } finally {
      setArchivedPackagesLoading(false);
    }
  }, [canArchivePackages, canRead, message, shipmentFilterId]);

  const openPackageSettings = () => {
    setPackageFilterDraft({ ...packageAdvancedFilters });
    setPackageVisibleColumnsDraft([...packageVisibleColumns]);
    setLabelWidthDraft(labelWidthMm);
    setLabelHeightDraft(labelHeightMm);
    setPackageSettingsOpen(true);
  };

  const applyPackageSettings = () => {
    setPackageAdvancedFilters(packageFilterDraft);
    setPackageVisibleColumns(packageVisibleColumnsDraft);
    setLabelWidthMm(labelWidthDraft);
    setLabelHeightMm(labelHeightDraft);
    setPackageSettingsOpen(false);
    void loadPackages(1, listSearch, sortState, packageFilterDraft);
  };

  const resetPackageSettings = () => {
    const emptyFilters: PackageAdvancedFilters = {};
    const defaultVisible: PackageColumnKey[] = [];
    setPackageFilterDraft(emptyFilters);
    setPackageVisibleColumnsDraft(defaultVisible);
    setLabelWidthDraft(70);
    setLabelHeightDraft(50);
    setPackageAdvancedFilters(emptyFilters);
    setPackageVisibleColumns(defaultVisible);
    setLabelWidthMm(70);
    setLabelHeightMm(50);
    setPackageSettingsOpen(false);
    void loadPackages(1, listSearch, sortState, emptyFilters);
  };

  useEffect(() => {
    void loadPackages(1, '');
  }, [loadPackages]);

  const loadPackage = useCallback(
    async (id: string) => {
      const normalizedId = id.trim();
      if (!normalizedId) {
        message.warning('Vui lòng nhập mã định danh kiện hàng.');
        return;
      }
      setLoading(true);
      try {
        const [result, packageEvents] = await Promise.all([
          getPackage(normalizedId),
          getPackageEvents(normalizedId),
        ]);
        setShipmentPackage(result);
        setPackageId(result.id);
        setEvents(packageEvents);
      } catch (error) {
        setShipmentPackage(undefined);
        setEvents([]);
        message.error(
          getApiErrorMessage(
            error,
            'Không tìm thấy kiện hoặc bạn không có quyền xem kiện này.',
          ),
        );
      } finally {
        setLoading(false);
      }
    },
    [message],
  );

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const initialPackageId = query.get('packageId');
    const initialShipmentId = query.get('shipmentId');
    if (initialShipmentId) {
      setShipmentFilterId(initialShipmentId);
      setListSearch('');
    }
    if (initialPackageId) {
      setPackageId(initialPackageId);
      void loadPackage(initialPackageId);
    }
    if (initialShipmentId && !initialPackageId) {
      createForm.setFieldValue('shipmentId', initialShipmentId);
      setCreateOpen(true);
      void loadShipmentOptions();
      void getShipment(initialShipmentId)
        .then((shipment) =>
          setShipmentOptions((current) =>
            current.some((item) => item.id === shipment.id)
              ? current
              : [...current, shipment],
          ),
        )
        .catch((error: unknown) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tải đơn vận chuyển đã chọn.'),
          ),
        );
    }
  }, [createForm, loadPackage, loadShipmentOptions, message]);

  useEffect(() => {
    if (!canReadHubs) return;
    getHubs()
      .then(({ items }) => setHubs(items))
      .catch((error: unknown) =>
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách kho.'),
        ),
      );
  }, [canReadHubs, message]);

  const changeHub = async (hubId?: string) => {
    createForm.setFieldValue('warehouseLocationId', undefined);
    setLocations([]);
    if (!hubId) return;
    setLocationsLoading(true);
    try {
      const result = await getHubLocations(hubId);
      setLocations(result.items);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể tải vị trí trong kho đã chọn.'),
      );
    } finally {
      setLocationsLoading(false);
    }
  };

  const exportPackages = async () => {
    setExporting(true);
    try {
      await downloadFile(() => fetchPackagesExcel(selectedPackageIds.length ? {} : { search: listSearch || undefined, shipmentId: shipmentFilterId || undefined,
        status: packageAdvancedFilters.status, currentHubId: packageAdvancedFilters.currentHubId }, selectedPackageIds.length ? selectedPackageIds : undefined), 'kien-hang.xlsx');
    } catch (error) { message.error(getApiErrorMessage(error, 'Không thể xuất Excel kiện hàng.')); }
    finally { setExporting(false); }
  };

  const submitCreate = async (values: PackageForm) => {
    setSaving(true);
    try {
      const { shipmentId, ...input } = values;
      const result = await createPackage(shipmentId, Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined && value !== ''),
      ));
      setCreateOpen(false);
      createForm.resetFields();
      message.success('Đã tạo kiện hàng.');
      await loadPackages(1, '');
      await loadPackage(result.id);
      return true;
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể tạo kiện. Kiểm tra mã đơn, quyền truy cập kho và thông tin cân đo.',
        ),
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openMeasurements = () => {
    measurementsForm.setFieldsValue({
      description: shipmentPackage?.description ?? undefined,
      weightKg: shipmentPackage?.weightKg ?? undefined,
      lengthCm: shipmentPackage?.lengthCm ?? undefined,
      widthCm: shipmentPackage?.widthCm ?? undefined,
      heightCm: shipmentPackage?.heightCm ?? undefined,
      volumeCbm: shipmentPackage?.volumeCbm ?? undefined,
    });
    setMeasurementsOpen(true);
  };

  const submitMeasurements = async (values: MeasurementsForm) => {
    if (!shipmentPackage) return false;
    const input = Object.fromEntries(
      Object.entries(values).filter(
        ([, value]) => value !== undefined && value !== '',
      ),
    ) as MeasurementsForm;
    if (values.description === '') input.description = null;
    if (values.volumeCbm === '' && shipmentPackage.volumeCbm) input.volumeCbm = null;
    if (!Object.keys(input).length) {
      message.warning('Nhập ít nhất một thông số cần cập nhật.');
      return false;
    }
    setSaving(true);
    try {
      await updatePackage(shipmentPackage.id, input);
      setMeasurementsOpen(false);
      await loadPackage(shipmentPackage.id);
      await loadPackages(listPage, listSearch);
      message.success('Đã cập nhật thông tin kiện hàng.');
      return true;
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể cập nhật cân đo. Kiện đang ở chuyến đã xếp hàng sẽ không thể cập nhật.',
        ),
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const archiveSelectedPackages = async (ids = selectedPackageIds) => {
    if (!ids.length) return;
    setArchiveSaving(true);
    try {
      await archivePackages(ids);
      if (shipmentPackage && ids.includes(shipmentPackage.id)) {
        setShipmentPackage(undefined);
        setEvents([]);
      }
      setSelectedPackageIds([]);
      await loadPackages(listPage, listSearch);
      message.success(`Đã lưu trữ ${ids.length} kiện hàng.`);
    } catch (error) {
      message.error(getApiErrorMessage(error, 'Không thể lưu trữ kiện hàng.'));
    } finally {
      setArchiveSaving(false);
    }
  };

  const restoreSelectedPackages = async () => {
    if (!selectedArchivedPackageIds.length) return;
    setArchiveSaving(true);
    try {
      await restorePackages(selectedArchivedPackageIds);
      message.success(
        `Đã khôi phục ${selectedArchivedPackageIds.length} kiện hàng.`,
      );
      await Promise.all([
        loadArchivedPackages(),
        loadPackages(listPage, listSearch),
      ]);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể khôi phục kiện hàng.'),
      );
    } finally {
      setArchiveSaving(false);
    }
  };

  const status = shipmentPackage
    ? (statusLabels[shipmentPackage.status] ?? {
        label: shipmentPackage.status,
        color: 'default',
      })
    : undefined;
  /** Prints one QR sticker per package; the backend renders size and Vietnamese font. */
  const printLabels = async (packageIds: string[]) => {
    if (!packageIds.length) return;
    setPrintingLabel(true);
    await openDocument(
      () =>
        fetchPackageLabelsPdf(packageIds, {
          widthMm: Number(labelWidthMm) || 70,
          heightMm: Number(labelHeightMm) || 50,
        }),
      {
        filename: `tem-kien-${packageIds.length}.pdf`,
        onError: (error) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tạo tem kiện PDF.'),
          ),
      },
    );
    setPrintingLabel(false);
  };

  const printShipmentLabels = async () => {
    if (!shipmentFilterId) return;
    try {
      const shipment = await getShipment(shipmentFilterId);
      const packageIds = shipment.packages.map(({ id }) => id);
      if (!packageIds.length) {
        message.info('Đơn vận chuyển chưa có kiện hàng để in tem.');
        return;
      }
      if (packageIds.length > 200) {
        message.error('Mỗi lần chỉ in tối đa 200 tem kiện.');
        return;
      }
      await printLabels(packageIds);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể tải kiện thuộc đơn vận chuyển.'),
      );
    }
  };

  const printShipmentDocument = async () => {
    if (!shipmentFilterId) return;
    setPrintingShipmentDocument(true);
    try {
      await openDocument(() => fetchShipmentDocumentPdf(shipmentFilterId), {
        filename: `phieu-van-chuyen-${shipmentFilterNumber || 'don-hang'}.pdf`,
        onError: (error) =>
          message.error(
            getApiErrorMessage(error, 'Không thể tạo phiếu vận chuyển PDF.'),
          ),
      });
    } finally {
      setPrintingShipmentDocument(false);
    }
  };

  const packageColumns: ProColumns<ShipmentPackage>[] = [
    {
      title: 'Mã QR / kiện',
      dataIndex: 'trackingNumber',
      key: 'trackingNumber',
      width: 220,
      sorter: !shipmentFilterId,
      ellipsis: true,
      render: (_: unknown, row: ShipmentPackage) => (
        <Typography.Link
          ellipsis
          onClick={() => {
            setPackageId(row.id);
            void loadPackage(row.id);
          }}
        >
          {row.trackingNumber}
        </Typography.Link>
      ),
    },
    {
      title: 'Mã vận đơn',
      key: 'shipmentNumber',
      width: 220,
      ellipsis: true,
      render: (_: unknown, row: ShipmentPackage) =>
        row.shipment?.trackingNumber ?? '—',
    },
    {
      title: 'Kho hiện tại',
      key: 'currentHub',
      width: 170,
      ellipsis: true,
      render: (_: unknown, row: ShipmentPackage) =>
        row.currentHub?.name ?? 'Chưa nhập kho',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      sorter: !shipmentFilterId,
      render: (_: React.ReactNode, row: ShipmentPackage) => {
        const value = row.status;
        return (
          <Tag color={statusLabels[value]?.color ?? 'default'}>
            {statusLabels[value]?.label ?? value}
          </Tag>
        );
      },
    },
    {
      title: 'Khối lượng',
      dataIndex: 'weightKg',
      key: 'weightKg',
      width: 120,
      sorter: !shipmentFilterId,
      render: (_: React.ReactNode, row: ShipmentPackage) =>
        row.weightKg ? `${row.weightKg} kg` : '—',
    },
    {
      title: 'Thể tích (m³)',
      key: 'volumeCbm',
      width: 140,
      render: (_: unknown, row: ShipmentPackage) => row.effectiveVolumeCbm ?? row.volumeCbm ?? '—',
    },
    {
      title: 'Kích thước',
      key: 'dimensions',
      width: 180,
      render: (_: unknown, row: ShipmentPackage) =>
        row.lengthCm && row.widthCm && row.heightCm
          ? `${row.lengthCm} × ${row.widthCm} × ${row.heightCm} cm`
          : '—',
    },
    {
      title: 'In tem',
      key: 'print',
      width: 70,
      render: (_: unknown, row: ShipmentPackage) => (
        <Tooltip title="In tem mã vạch / QR kiện hàng">
          <Button
            size="small"
            icon={<PrinterOutlined />}
            loading={printingLabel}
            onClick={() => void printLabels([row.id])}
          />
        </Tooltip>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 90,
      render: (_: unknown, row: ShipmentPackage) => (
        <Space size={4}>
          {canEditPackage ? (
            <Tooltip title="Sửa kích thước & thông tin kiện">
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={(event) => {
                  event.stopPropagation();
                  setPackageId(row.id);
                  void loadPackage(row.id).then(() => {
                    measurementsForm.setFieldsValue({
                      description: row.description ?? undefined,
                      weightKg: row.weightKg ?? undefined,
                      lengthCm: row.lengthCm ?? undefined,
                      widthCm: row.widthCm ?? undefined,
                      heightCm: row.heightCm ?? undefined,
                      volumeCbm: row.volumeCbm ?? undefined,
                    });
                    setMeasurementsOpen(true);
                  });
                }}
              />
            </Tooltip>
          ) : null}
          {canArchivePackages ? (
            <Popconfirm
              title="Lưu trữ kiện hàng này?"
              description="Không thể lưu trữ kiện đang nằm trong kế hoạch hoặc trên chuyến hoạt động."
              okText="Lưu trữ"
              cancelText="Hủy"
              onConfirm={() => void archiveSelectedPackages([row.id])}
            >
              <Tooltip title="Xóa mềm (lưu trữ)">
                <Button
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  loading={archiveSaving}
                  onClick={(event) => event.stopPropagation()}
                />
              </Tooltip>
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];

  const visiblePackageColumns = packageColumns.filter((column) =>
    [...DEFAULT_PACKAGE_COLUMNS, ...packageVisibleColumns].includes(
      column.key as PackageColumnKey,
    ),
  );

  return (
    <PageContainer
      title="Kiện hàng"
      extra={
        canCreate ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
              onClick={openCreateModal}
          >
            Tạo kiện
          </Button>
        ) : null
      }
    >
      <Card style={{ marginBottom: 20 }}>
        <Space.Compact style={{ width: '100%', maxWidth: 720 }}>
          <Input
            allowClear
            value={packageId}
            onChange={(event) => setPackageId(event.target.value)}
            onPressEnter={() => void loadPackage(packageId)}
            placeholder="Nhập mã định danh kiện hàng"
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            loading={loading}
            onClick={() => void loadPackage(packageId)}
          >
            Tra cứu
          </Button>
        </Space.Compact>
      </Card>

      {canRead ? (
        <Card
          title={
            shipmentFilterId
              ? `Kiện thuộc đơn ${shipmentFilterNumber || ''}`.trim()
              : 'Danh sách kiện hàng'
          }
          style={{ marginBottom: 20 }}
        >
          <Flex gap={8} wrap="wrap" align="center" style={{ marginBottom: 16 }}>
            <Space.Compact style={{ flex: '1 1 320px', maxWidth: 520 }}>
              <Input
                allowClear
                value={listSearch}
                onChange={(event) => setListSearch(event.target.value)}
                onPressEnter={() => void searchPackageList()}
                placeholder="Mã kiện, mã đơn vận chuyển hoặc mô tả"
              />
              <Button
                icon={<SearchOutlined />}
                loading={listLoading}
                onClick={() => void searchPackageList()}
              >
                Tìm
              </Button>
            </Space.Compact>
            <Button
              type="primary"
              icon={<FileExcelOutlined aria-hidden />}
              loading={exporting}
              onClick={() => void exportPackages()}
            >
              {selectedPackageIds.length
                ? `Xuất Excel (${selectedPackageIds.length} kiện đã chọn)`
                : 'Xuất Excel tất cả'}
            </Button>
            <Button icon={<FilterOutlined />} onClick={openPackageSettings}>
              Bộ lọc & cột
            </Button>
            {canArchivePackages ? (
              <>
                {selectedPackageIds.length > 0 ? (
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    loading={archiveSaving}
                    onClick={() => void archiveSelectedPackages()}
                  >
                    Lưu trữ đã chọn ({selectedPackageIds.length})
                  </Button>
                ) : null}
                <Button
                  onClick={() => {
                    setArchivedPackagesOpen(true);
                    void loadArchivedPackages();
                  }}
                >
                  Lưu trữ
                </Button>
              </>
            ) : null}
            <Tooltip
              title={`Khổ in tem: ${labelWidthMm} × ${labelHeightMm} mm (tùy chỉnh trong "Bộ lọc & cột")`}
            >
              <Button
                size="middle"
                icon={<PrinterOutlined />}
                loading={printingLabel}
                disabled={!packages.length}
                onClick={() => void printLabels(packages.map((row) => row.id))}
              >
                In tem trang này
              </Button>
            </Tooltip>
            {shipmentFilterId ? (
              <>
                <Button
                  icon={<PrinterOutlined />}
                  loading={printingLabel}
                  onClick={() => void printShipmentLabels()}
                >
                  In tem toàn bộ kiện ({listTotal})
                </Button>
                <Button
                  icon={<PrinterOutlined />}
                  loading={printingShipmentDocument}
                  onClick={() => void printShipmentDocument()}
                >
                  In phiếu vận chuyển
                </Button>
              </>
            ) : null}
            {shipmentFilterId ? (
              <Button
                size="middle"
                onClick={() => {
                  setShipmentFilterId('');
                  setShipmentFilterNumber('');
                  setListSearch('');
                  setListPage(1);
                  window.history.replaceState(
                    window.history.state,
                    '',
                    '/kien-hang',
                  );
                }}
              >
                Xem tất cả kiện
              </Button>
            ) : null}
            <Button
              icon={<ReloadOutlined />}
              loading={listLoading}
              onClick={() => void loadPackages(listPage, listSearch)}
            >
              Làm mới
            </Button>
          </Flex>
          <ProTable<ShipmentPackage>
            headerTitle={false}
            rowKey="id"
            search={false}
            options={false}
            toolBarRender={false}
            size="small"
            columns={visiblePackageColumns}
            dataSource={packages}
            loading={listLoading}
            rowSelection={{
              selectedRowKeys: selectedPackageIds,
              preserveSelectedRowKeys: true,
              onChange: (keys) => setSelectedPackageIds(keys.map(String)),
            }}
            scroll={{ x: 'max-content' }}
            onRow={(row) => ({
              onClick: () => {
                setPackageId(row.id);
                void loadPackage(row.id);
              },
            })}
            onChange={(pagination, _filters, sorter, extra) => {
              if (shipmentFilterId) {
                if (extra.action === 'paginate') {
                  void loadPackages(pagination.current ?? 1, listSearch);
                }
                return;
              }
              const nextSort = sortStateFromAntd(sorter, extra, {
                sortBy: 'createdAt',
                sortOrder: 'desc',
              });
              if (nextSort) {
                setSortState(nextSort);
                void loadPackages(1, listSearch, nextSort);
                return;
              }
              if (extra.action === 'paginate') {
                void loadPackages(pagination.current ?? 1, listSearch);
              }
            }}
            pagination={{
              current: listPage,
              pageSize: 10,
              total: listTotal,
              showSizeChanger: false,
              size: 'small',
            }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Không có kiện phù hợp hoặc kiện tại kho này chưa được cấp phạm vi truy cập."
                />
              ),
            }}
          />
        </Card>
      ) : (
        <Card style={{ marginBottom: 20 }}>
          <Typography.Text type="secondary">
            Tài khoản hiện chỉ được tạo kiện, chưa có quyền đọc danh sách.
          </Typography.Text>
        </Card>
      )}

      {shipmentPackage && status ? (
        <Space direction="vertical" size={20} style={{ display: 'flex' }}>
          <Card
            title={
              <Space wrap>
                <span>{shipmentPackage.trackingNumber}</span>
                <Tag color={status.color}>{status.label}</Tag>
              </Space>
            }
            extra={
              <Space>
                {canEditPackage ? (
                  <Button icon={<EditOutlined />} onClick={openMeasurements}>
                    Sửa kiện
                  </Button>
                ) : null}
                {canArchivePackages ? (
                  <Popconfirm
                    title="Lưu trữ kiện hàng này?"
                    description="Không thể lưu trữ kiện đang nằm trong kế hoạch hoặc trên chuyến hoạt động."
                    okText="Lưu trữ"
                    cancelText="Hủy"
                    onConfirm={() =>
                      void archiveSelectedPackages([shipmentPackage.id])
                    }
                  >
                    <Button
                      danger
                      icon={<DeleteOutlined />}
                      loading={archiveSaving}
                    >
                      Xóa mềm
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            }
          >
            <Descriptions column={{ xs: 1, md: 2 }} size="small">
              <Descriptions.Item label="Mã định danh">
                <Typography.Text copyable>{shipmentPackage.id}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="Đơn vận chuyển">
                {shipmentPackage.shipment?.trackingNumber ?? '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Kho hiện tại">
                {shipmentPackage.currentHub?.name ?? 'Chưa nhập kho'}
              </Descriptions.Item>
              <Descriptions.Item label="Vị trí">
                {shipmentPackage.locations?.[0]?.warehouseLocation.code ?? '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Thể tích (m³)">
                {shipmentPackage.effectiveVolumeCbm ?? shipmentPackage.volumeCbm ?? '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Nội dung hàng hóa">
                {shipmentPackage.description ?? ''}
              </Descriptions.Item>
              <Descriptions.Item label="Tạo lúc">
                {formatDate(shipmentPackage.createdAt)}
              </Descriptions.Item>
            </Descriptions>
            <div style={{ marginTop: 16 }}>
              <Space size={[24, 16]} wrap>
                <Statistic
                  title="Khối lượng"
                  value={shipmentPackage.weightKg ?? '—'}
                  suffix={shipmentPackage.weightKg ? 'kg' : undefined}
                />
                <Statistic
                  title="Dài"
                  value={shipmentPackage.lengthCm ?? '—'}
                  suffix={shipmentPackage.lengthCm ? 'cm' : undefined}
                />
                <Statistic
                  title="Rộng"
                  value={shipmentPackage.widthCm ?? '—'}
                  suffix={shipmentPackage.widthCm ? 'cm' : undefined}
                />
                <Statistic
                  title="Cao"
                  value={shipmentPackage.heightCm ?? '—'}
                  suffix={shipmentPackage.heightCm ? 'cm' : undefined}
                />
                <QRCode
                  value={`${window.location.origin}/track/${encodeURIComponent(shipmentPackage.trackingNumber)}`}
                  size={112}
                  bordered={false}
                />
              </Space>
            </div>
          </Card>

          <Card title="Lịch sử kiện hàng">
            {events.length ? (
              <Timeline
                items={events.map((event) => ({
                  color: event.eventType === 'CREATED' ? 'blue' : 'green',
                  children: (
                    <Space direction="vertical" size={2}>
                      <Typography.Text strong>
                        {eventLabels[event.eventType] ?? event.eventType}
                        {event.status ? ` · ${event.status}` : ''}
                      </Typography.Text>
                      <Typography.Text type="secondary">
                        {formatDate(event.occurredAt)}
                        {event.note ? ` · ${event.note}` : ''}
                      </Typography.Text>
                    </Space>
                  ),
                }))}
              />
            ) : (
              <Typography.Text type="secondary">
                Chưa có sự kiện ghi nhận cho kiện này.
              </Typography.Text>
            )}
          </Card>
        </Space>
      ) : null}

      <Modal
        title="Tạo kiện hàng"
        open={createOpen}
        onCancel={() => {
          setCreateOpen(false);
          if (shipmentSearchTimer.current) {
            clearTimeout(shipmentSearchTimer.current);
          }
          shipmentOptionsRequest.current += 1;
        }}
        onOk={() => createForm.submit()}
        confirmLoading={saving}
        okText="Tạo kiện"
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
        <Form<PackageForm>
          form={createForm}
          layout="vertical"
          onFinish={submitCreate}
        >
          <Form.Item
            label="Đơn vận chuyển"
            name="shipmentId"
            rules={[{ required: true, message: 'Chọn đơn vận chuyển.' }]}
          >
            <Select
              showSearch
              filterOption={false}
              loading={shipmentOptionsLoading}
              placeholder="Tìm mã đơn vận chuyển"
              notFoundContent={
                shipmentOptionsLoading
                  ? 'Đang tải đơn vận chuyển...'
                  : 'Không tìm thấy đơn phù hợp'
              }
              options={shipmentOptions.map((shipment) => ({
                value: shipment.id,
                label: `${shipment.trackingNumber} · ${shipment.recipient?.name ?? 'Chưa có người nhận'}`,
              }))}
              onSearch={searchShipmentOptions}
              onChange={() => {
                if (shipmentSearchTimer.current) {
                  clearTimeout(shipmentSearchTimer.current);
                }
              }}
            />
          </Form.Item>
          <Form.Item label="Thể tích khai báo (m³)" name="volumeCbm" rules={[measurementRule(6)]}
            extra="Để trống để tính từ dài × rộng × cao (cm) / 1.000.000.">
            <Input inputMode="decimal" placeholder="Ví dụ: 0.125" />
          </Form.Item>
          <Form.Item label="Nội dung hàng hóa" name="description">
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>
          {canReadHubs ? (
            <>
              <Form.Item label="Kho hiện tại" name="currentHubId">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chưa nhập kho"
                  options={hubs.map((hub) => ({
                    value: hub.id,
                    label: `${hub.name} (${hub.code})`,
                  }))}
                  onChange={(value: string | undefined) =>
                    void changeHub(value)
                  }
                />
              </Form.Item>
              <Form.Item label="Vị trí kho" name="warehouseLocationId">
                <Select
                  allowClear
                  showSearch
                  loading={locationsLoading}
                  optionFilterProp="label"
                  placeholder="Chọn vị trí nếu đã nhập kho"
                  options={locations.map((location) => ({
                    value: location.id,
                    label: `${location.code}${location.name ? ` · ${location.name}` : ''}`,
                  }))}
                />
              </Form.Item>
            </>
          ) : null}
          <Space align="start" style={{ display: 'flex' }} wrap>
            <Form.Item
              label="Khối lượng (kg)"
              name="weightKg"
              rules={[measurementRule(3)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
            <Form.Item
              label="Dài (cm)"
              name="lengthCm"
              rules={[measurementRule(2)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
            <Form.Item
              label="Rộng (cm)"
              name="widthCm"
              rules={[measurementRule(2)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
            <Form.Item
              label="Cao (cm)"
              name="heightCm"
              rules={[measurementRule(2)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
          </Space>
        </Form>
      </Modal>

      <Modal
        title="Sửa thông tin kiện hàng"
        open={measurementsOpen}
        onCancel={() => setMeasurementsOpen(false)}
        onOk={() => measurementsForm.submit()}
        confirmLoading={saving}
        okText="Lưu thay đổi"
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
        <Form<MeasurementsForm>
          form={measurementsForm}
          layout="vertical"
          onFinish={submitMeasurements}
        >
          <Form.Item label="Thể tích khai báo (m³)" name="volumeCbm" rules={[measurementRule(6)]}
            extra="Để trống để tính từ dài × rộng × cao (cm) / 1.000.000.">
            <Input inputMode="decimal" placeholder="Ví dụ: 0.125" />
          </Form.Item>
          <Form.Item label="Nội dung hàng hóa" name="description">
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>
          <Form.Item
            label="Khối lượng (kg)"
            name="weightKg"
            rules={[measurementRule(3)]}
          >
            <Input inputMode="decimal" />
          </Form.Item>
          <Space align="start" style={{ display: 'flex' }} wrap>
            <Form.Item
              label="Dài (cm)"
              name="lengthCm"
              rules={[measurementRule(2)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
            <Form.Item
              label="Rộng (cm)"
              name="widthCm"
              rules={[measurementRule(2)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
            <Form.Item
              label="Cao (cm)"
              name="heightCm"
              rules={[measurementRule(2)]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
      <Modal
        title="Kho lưu trữ kiện hàng"
        open={archivedPackagesOpen}
        onCancel={() => setArchivedPackagesOpen(false)}
        footer={[
          <Button
            key="restore"
            type="primary"
            disabled={!selectedArchivedPackageIds.length}
            loading={archiveSaving}
            onClick={() => void restoreSelectedPackages()}
          >
            Khôi phục đã chọn ({selectedArchivedPackageIds.length})
          </Button>,
        ]}
        width={820}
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
        <Table<ShipmentPackage>
          rowKey="id"
          size="small"
          loading={archivedPackagesLoading}
          dataSource={archivedPackages}
          pagination={{ pageSize: 10, size: 'small' }}
          rowSelection={{
            selectedRowKeys: selectedArchivedPackageIds,
            onChange: (keys) => setSelectedArchivedPackageIds(keys.map(String)),
          }}
          columns={[
            { title: 'Mã kiện', dataIndex: 'trackingNumber' },
            {
              title: 'Mã đơn',
              render: (_: unknown, row) => row.shipment?.trackingNumber ?? '—',
            },
            {
              title: 'Nội dung hàng hóa',
              dataIndex: 'description',
              render: (value: string | null) => value || '—',
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              render: (value: string) => (
                <Tag color={statusLabels[value]?.color ?? 'default'}>
                  {statusLabels[value]?.label ?? value}
                </Tag>
              ),
            },
          ]}
          locale={{ emptyText: 'Kho lưu trữ chưa có kiện hàng.' }}
        />
      </Modal>
      <Modal
        title="Tùy chỉnh bộ lọc và cột"
        open={packageSettingsOpen}
        width={600}
        onCancel={() => setPackageSettingsOpen(false)}
        footer={[
          <Button key="reset" onClick={resetPackageSettings}>
            Đặt lại
          </Button>,
          <Button key="cancel" onClick={() => setPackageSettingsOpen(false)}>
            Hủy
          </Button>,
          <Button key="ok" type="primary" onClick={applyPackageSettings}>
            Áp dụng
          </Button>,
        ]}
        destroyOnHidden
      >
        <Flex vertical gap={14} style={{ width: '100%' }}>
          <div>
            <Typography.Text strong>Khổ in tem (mm)</Typography.Text>
            <Typography.Paragraph
              type="secondary"
              style={{ margin: '4px 0 8px' }}
            >
              Quy cách chiều rộng và chiều cao khi xuất file in tem QR cho kiện
              hàng.
            </Typography.Paragraph>
            <Row gutter={[12, 12]}>
              <Col xs={24} sm={12}>
                <InputNumber
                  min={20}
                  max={200}
                  prefix="Rộng:"
                  suffix="mm"
                  value={labelWidthDraft}
                  onChange={(value) => setLabelWidthDraft(Number(value) || 70)}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col xs={24} sm={12}>
                <InputNumber
                  min={20}
                  max={200}
                  prefix="Cao:"
                  suffix="mm"
                  value={labelHeightDraft}
                  onChange={(value) => setLabelHeightDraft(Number(value) || 50)}
                  style={{ width: '100%' }}
                />
              </Col>
            </Row>
          </div>

          <Divider style={{ margin: '4px 0' }} />

          <div>
            <Typography.Text strong>Bộ lọc nâng cao</Typography.Text>
            <Typography.Paragraph
              type="secondary"
              style={{ margin: '4px 0 8px' }}
            >
              Lọc danh sách kiện theo trạng thái hoặc kho hiện tại.
            </Typography.Paragraph>
            <Row gutter={[12, 12]}>
              <Col xs={24} sm={12}>
                <Select
                  allowClear
                  placeholder="Mọi trạng thái"
                  value={packageFilterDraft.status}
                  onChange={(value) =>
                    setPackageFilterDraft((cur) => ({ ...cur, status: value }))
                  }
                  style={{ width: '100%' }}
                  options={Object.entries(statusLabels).map(([key, item]) => ({
                    value: key,
                    label: item.label,
                  }))}
                />
              </Col>
              <Col xs={24} sm={12}>
                <Select
                  allowClear
                  showSearch={{ optionFilterProp: 'label' }}
                  placeholder="Mọi kho"
                  value={packageFilterDraft.currentHubId}
                  onChange={(value) =>
                    setPackageFilterDraft((cur) => ({
                      ...cur,
                      currentHubId: value,
                    }))
                  }
                  style={{ width: '100%' }}
                  options={hubs.map((hub) => ({
                    value: hub.id,
                    label: hub.name,
                  }))}
                />
              </Col>
            </Row>
          </div>

          <Divider style={{ margin: '4px 0' }} />

          <div>
            <Typography.Text strong>Cột bổ sung</Typography.Text>
            <Typography.Paragraph
              type="secondary"
              style={{ margin: '4px 0 8px' }}
            >
              Các cột mặc định luôn hiển thị. Chọn thêm cột nếu cần.
            </Typography.Paragraph>
            <Checkbox.Group<PackageColumnKey>
              value={packageVisibleColumnsDraft}
              onChange={(values) =>
                setPackageVisibleColumnsDraft(values as PackageColumnKey[])
              }
              options={[
                { label: 'Khối lượng', value: 'weightKg' },
                { label: 'Kích thước', value: 'dimensions' },
                { label: 'Thể tích (m³)', value: 'volumeCbm' },
              ]}
            />
          </div>
        </Flex>
      </Modal>
    </PageContainer>
  );
};

export default PackagesPage;
