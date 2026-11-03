import {
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  EyeOutlined,
  HistoryOutlined,
  PlusOutlined,
  SearchOutlined,
  SwapOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { PageContainer, type ProColumns, ProTable } from '@ant-design/pro-components';
import { history, useModel } from '@umijs/max';
import {
  App,
  Button,
  Card,
  Descriptions,
  Dropdown,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AddressFields, { type AddressValue } from '@/components/AddressFields';
import LocationPickerMap, {
  type MapPosition,
  toCoordinatePayload,
  validateMapPosition,
} from '@/components/LocationPickerMap';
import {
  addTripPackages,
  createHub,
  createHubLocation,
  deactivateHub,
  getApiErrorMessage,
  getHubLocations,
  getHubPackages,
  getHubReceivablePackages,
  getHubs,
  getHubTransferOptions,
  hubHasCoordinates,
  type Hub,
  type HubTransferTrip,
  getPackageEvents,
  receiveHubPackages,
  resolveAddress,
  type Package as ShipmentPackage,
  type PackageEvent,
  undoHubPackageReceipt,
  updateHub,
  type WarehouseLocation,
} from '@/services/ankhanh/api';
import { packagePlanningIssue } from '@/pages/tms/utils/planning';
import { ScannerPanel } from '@/pages/tms/loading/components/ScannerPanel';
import { useQrScanner } from '@/pages/tms/loading/hooks/useQrScanner';
import { parseTrackingNumber } from '@/pages/tms/loading/utils/tracking';

type HubForm = {
  code: string;
  name: string;
  address?: AddressValue;
  location?: MapPosition | null;
};
type LocationForm = { code: string; name?: string };

const HubsPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const { message, modal } = App.useApp();
  const [hubForm] = Form.useForm<HubForm>();
  const [locationForm] = Form.useForm<LocationForm>();
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [selectedHubId, setSelectedHubId] = useState<string>();
  const [locations, setLocations] = useState<WarehouseLocation[]>([]);
  const [packages, setPackages] = useState<ShipmentPackage[]>([]);
  const [locationPage, setLocationPage] = useState(1);
  const [locationTotal, setLocationTotal] = useState(0);
  const [packagePage, setPackagePage] = useState(1);
  const [packageTotal, setPackageTotal] = useState(0);
  const [selectedPackageIds, setSelectedPackageIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferDestinationId, setTransferDestinationId] = useState<string>();
  const [transferTripId, setTransferTripId] = useState<string>();
  const [transferReason, setTransferReason] = useState('');
  const [transferTrips, setTransferTrips] = useState<HubTransferTrip[]>([]);
  const [transferTripsLoading, setTransferTripsLoading] = useState(false);
  const transferRequestId = useRef(0);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);
  const [receivablePackages, setReceivablePackages] = useState<ShipmentPackage[]>([]);
  const [receivablePage, setReceivablePage] = useState(1);
  const [receivableTotal, setReceivableTotal] = useState(0);
  const [receivableSearch, setReceivableSearch] = useState('');
  const [receivableSelectedIds, setReceivableSelectedIds] = useState<string[]>([]);
  const [receivableLoading, setReceivableLoading] = useState(false);
  const [receiveLocationId, setReceiveLocationId] = useState<string>();
  const [receiveLocations, setReceiveLocations] = useState<WarehouseLocation[]>([]);
  const [historyTarget, setHistoryTarget] = useState<ShipmentPackage>();
  const [packageEventHistory, setPackageEventHistory] = useState<PackageEvent[]>([]);
  const [packageHistoryLoading, setPackageHistoryLoading] = useState(false);
  const receivableRequestId = useRef(0);
  const receiveLocationRequestId = useRef(0);
  const packageHistoryRequestId = useRef(0);
  const cameraScanInProgress = useRef(false);
  const lastScannedCode = useRef<{ code: string; at: number } | undefined>(undefined);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hubModalOpen, setHubModalOpen] = useState(false);
  const [editingHub, setEditingHub] = useState<Hub>();
  const [hubAnchorCoords, setHubAnchorCoords] = useState<[number, number] | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const permissions = useMemo(
    () => new Set(initialState?.currentUser?.permissions.map(({ code }) => code)),
    [initialState?.currentUser?.permissions],
  );
  const canCreateHub = permissions.has('wms.hub.create');
  const canUpdateHub = permissions.has('wms.hub.update');
  const canDeleteHub = permissions.has('wms.hub.delete');
  const canReadLocations = permissions.has('wms.location.read');
  const canCreateLocation = permissions.has('wms.location.create');
  const canReadPackages = permissions.has('package.read');
  const canReceivePackages = permissions.has('package.receive');
  const canReadTrips = permissions.has('trip.read');
  const canPlanTrips = permissions.has('trip.plan');
  const canTransferPackages = canReadPackages && canReadTrips && canPlanTrips;
  const selectedHub = hubs.find((hub) => hub.id === selectedHubId);

  const [hubSearch, setHubSearch] = useState('');
  const [hubSortBy, setHubSortBy] = useState<string>('code');
  const [hubSortOrder, setHubSortOrder] = useState<'asc' | 'desc'>('asc');

  const loadHubs = useCallback(async () => {
    setLoading(true);
    try {
      const { items } = await getHubs(1, 100, {
        search: hubSearch.trim() || undefined,
        sortBy: hubSortBy,
        sortOrder: hubSortOrder,
      });
      setHubs(items);
      setSelectedHubId((current) =>
        current && items.some((hub) => hub.id === current)
          ? current
          : items[0]?.id,
      );
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể tải danh sách kho. Kiểm tra quyền truy cập.'),
      );
    } finally {
      setLoading(false);
    }
  }, [hubSearch, hubSortBy, hubSortOrder, message]);

  const loadHubContents = useCallback(async () => {
    if (!selectedHubId) {
      setLocations([]);
      setPackages([]);
      return;
    }
    const jobs: Promise<void>[] = [];
    if (canReadLocations) {
      jobs.push(
        getHubLocations(selectedHubId, locationPage, 25)
          .then(({ items, total }) => {
            setLocations(items);
            setLocationTotal(total);
          })
          .catch((error: unknown) => {
            message.error(
              getApiErrorMessage(error, 'Không thể tải vị trí kho đã chọn.'),
            );
          }),
      );
    } else {
      setLocations([]);
      setLocationTotal(0);
    }
    if (canReadPackages) {
      jobs.push(
        getHubPackages(selectedHubId, packagePage, 25)
          .then(({ items, total }) => {
            setPackages(items);
            setPackageTotal(total);
          })
          .catch((error: unknown) => {
            setPackages([]);
            setPackageTotal(0);
            message.error(
              getApiErrorMessage(
                error,
                'Bạn chưa được cấp quyền hoặc phạm vi truy cập cho kho này.',
              ),
            );
          }),
      );
    } else {
      setPackages([]);
      setPackageTotal(0);
    }
    await Promise.all(jobs);
  }, [
    canReadLocations,
    canReadPackages,
    locationPage,
    message,
    packagePage,
    selectedHubId,
  ]);

  const loadReceivablePackages = useCallback(async (
    page = 1,
    search = '',
  ) => {
    if (!selectedHubId) return;
    const requestId = ++receivableRequestId.current;
    setReceivableLoading(true);
    try {
      const result = await getHubReceivablePackages(selectedHubId, {
        page,
        pageSize: 25,
        search: search.trim() || undefined,
      });
      if (receivableRequestId.current !== requestId) return;
      setReceivablePackages(result.items);
      setReceivableTotal(result.total);
      setReceivablePage(result.page);
    } catch (error) {
      if (receivableRequestId.current === requestId) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải danh sách kiện đủ điều kiện nhập kho.'),
        );
      }
    } finally {
      if (receivableRequestId.current === requestId) setReceivableLoading(false);
    }
  }, [message, selectedHubId]);

  const onPackageQrDecoded = useCallback(async (raw: string) => {
    if (!selectedHubId || cameraScanInProgress.current) return;
    const trackingNumber = parseTrackingNumber(raw);
    if (!trackingNumber) {
      message.info('Mã QR không chứa mã kiện hợp lệ.');
      return;
    }
    const lastScan = lastScannedCode.current;
    if (lastScan?.code === trackingNumber && Date.now() - lastScan.at < 1500) return;
    lastScannedCode.current = { code: trackingNumber, at: Date.now() };
    cameraScanInProgress.current = true;
    setReceivableSearch(trackingNumber);
    try {
      const result = await getHubReceivablePackages(selectedHubId, {
        page: 1,
        pageSize: 100,
        search: trackingNumber,
      });
      const parcel = result.items.find(
        (item) => item.trackingNumber.toUpperCase() === trackingNumber,
      );
      setReceivablePackages(result.items);
      setReceivableTotal(result.total);
      setReceivablePage(1);
      if (!parcel) {
        message.warning(`${trackingNumber} chưa đủ điều kiện nhập tại kho này.`);
        return;
      }
      setReceivableSelectedIds((ids) =>
        ids.includes(parcel.id) ? ids : [...ids, parcel.id],
      );
      message.success(`Đã chọn kiện ${trackingNumber}.`);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, `Không thể kiểm tra kiện ${trackingNumber}.`),
      );
    } finally {
      cameraScanInProgress.current = false;
    }
  }, [message, selectedHubId]);
  const receiveScanner = useQrScanner(videoRef, onPackageQrDecoded);

  useEffect(() => {
    if (receiveModalOpen) {
      void loadReceivablePackages(1, '');
      if (selectedHubId && canReadLocations) {
        const requestId = ++receiveLocationRequestId.current;
        void getHubLocations(selectedHubId, 1, 100)
          .then(({ items }) => {
            if (receiveLocationRequestId.current === requestId) {
              setReceiveLocations(items);
            }
          })
          .catch((error: unknown) => {
            if (receiveLocationRequestId.current === requestId) {
              setReceiveLocations([]);
              message.error(
                getApiErrorMessage(error, 'Không thể tải vị trí lưu trữ của kho.'),
              );
            }
          });
      } else {
        setReceiveLocations([]);
      }
    } else {
      receivableRequestId.current += 1;
      receiveLocationRequestId.current += 1;
      receiveScanner.stop();
    }
  }, [
    canReadLocations,
    loadReceivablePackages,
    message,
    receiveModalOpen,
    receiveScanner.stop,
    selectedHubId,
  ]);

  const closeReceiveModal = () => {
    receiveScanner.stop();
    setReceiveModalOpen(false);
    setReceivableSearch('');
    setReceivableSelectedIds([]);
    setReceiveLocationId(undefined);
  };

  useEffect(() => {
    void loadHubs();
  }, [loadHubs]);

  useEffect(() => {
    void loadHubContents();
  }, [loadHubContents]);

  useEffect(() => {
    setSelectedPackageIds([]);
  }, [selectedHubId]);

  useEffect(() => {
    const requestId = ++transferRequestId.current;
    if (!transferModalOpen || !selectedHubId || !transferDestinationId) {
      setTransferTrips([]);
      setTransferTripId(undefined);
      setTransferTripsLoading(false);
      return;
    }

    setTransferTripsLoading(true);
    void getHubTransferOptions(selectedHubId, transferDestinationId)
      .then(({ items }) => {
        if (transferRequestId.current === requestId) setTransferTrips(items);
      })
      .catch((error: unknown) => {
        if (transferRequestId.current !== requestId) return;
        setTransferTrips([]);
        message.error(
          getApiErrorMessage(error, 'Không thể tải các chuyến phù hợp để điều chuyển kiện.'),
        );
      })
      .finally(() => {
        if (transferRequestId.current === requestId) setTransferTripsLoading(false);
      });

    return () => {
      if (transferRequestId.current === requestId) transferRequestId.current += 1;
    };
  }, [
    message,
    selectedHubId,
    transferDestinationId,
    transferModalOpen,
  ]);

  const submitHub = async (values: HubForm) => {
    setSaving(true);
    try {
      let hub: Hub;
      if (editingHub) {
        const address = values.address;
        const hasAddressPart = Boolean(
          address?.addressLine?.trim() || address?.provinceCode || address?.wardCode,
        );
        if (hasAddressPart) {
          if (!address?.addressLine?.trim() || !address.provinceCode || !address.wardCode) {
            message.error('Nếu sửa địa chỉ, cần nhập số nhà, tỉnh/thành và phường/xã.');
            return false;
          }
          const resolved = await resolveAddress(address.provinceCode, address.wardCode);
          hub = await updateHub(editingHub.id, {
            code: values.code,
            name: values.name,
            address: `${address.addressLine.trim()}, ${resolved.fullAddress}`,
            province: resolved.province.name,
            ...toCoordinatePayload(values.location),
          });
        } else {
          hub = await updateHub(editingHub.id, {
            code: values.code,
            name: values.name,
            ...toCoordinatePayload(values.location),
          });
        }
      } else {
        const address = values.address;
        if (!address?.addressLine?.trim() || !address.provinceCode || !address.wardCode) {
          message.error('Nhập địa chỉ và chọn tỉnh/thành, phường/xã.');
          return false;
        }
        const resolved = await resolveAddress(address.provinceCode, address.wardCode);
        hub = await createHub({
          code: values.code,
          name: values.name,
          address: `${address.addressLine.trim()}, ${resolved.fullAddress}`,
          province: resolved.province.name,
          ...toCoordinatePayload(values.location),
        });
      }
      setHubModalOpen(false);
      setEditingHub(undefined);
      hubForm.resetFields();
      await loadHubs();
      setSelectedHubId(hub.id);
      message.success(editingHub ? 'Đã cập nhật kho.' : 'Đã tạo kho.');
      return true;
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể lưu kho. Mã kho có thể đã được sử dụng.'),
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openEditHub = (hub: Hub) => {
    setEditingHub(hub);
    hubForm.setFieldsValue({
      code: hub.code,
      name: hub.name,
      address: undefined,
      location:
        hub.latitude && hub.longitude
          ? { latitude: Number(hub.latitude), longitude: Number(hub.longitude) }
          : undefined,
    });
    setHubModalOpen(true);
  };

  const removeHub = async (hub: Hub) => {
    setSaving(true);
    try {
      await deactivateHub(hub.id);
      message.success('Đã ngừng hoạt động kho. Lịch sử và dữ liệu liên quan được giữ lại.');
      await loadHubs();
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể ngừng hoạt động kho. Kiểm tra kiện hàng, tuyến và chuyến đang sử dụng kho.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const submitLocation = async (values: LocationForm) => {
    if (!selectedHubId) return false;
    setSaving(true);
    try {
      await createHubLocation(selectedHubId, values);
      setLocationModalOpen(false);
      locationForm.resetFields();
      await loadHubContents();
      message.success('Đã thêm vị trí kho.');
      return true;
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể thêm vị trí. Mã vị trí có thể đã tồn tại trong kho.',
        ),
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const closeTransferModal = () => {
    transferRequestId.current += 1;
    setTransferModalOpen(false);
    setTransferDestinationId(undefined);
    setTransferTripId(undefined);
    setTransferReason('');
    setTransferTrips([]);
  };

  const submitTransfer = async () => {
    if (
      !transferTripId ||
      !selectedPackageIds.length ||
      transferReason.trim().length < 3
    ) {
      return;
    }
    setSaving(true);
    try {
      await addTripPackages(
        transferTripId,
        selectedPackageIds,
        transferReason.trim(),
      );
      const transferredCount = selectedPackageIds.length;
      setSelectedPackageIds([]);
      closeTransferModal();
      await loadHubContents();
      message.success(
        `Đã thêm ${transferredCount} kiện vào kế hoạch chuyến. Kho hiện tại chỉ đổi sau khi quét dỡ tại kho nhận.`,
      );
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể thêm kiện vào chuyến. Kiểm tra trạng thái kiện, tuyến, tải trọng xe và quyền kho.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const submitUndoReceipt = async (item: ShipmentPackage) => {
    if (!selectedHubId) return;
    setSaving(true);
    try {
      await undoHubPackageReceipt(
        selectedHubId,
        item.id,
        'Người dùng xác nhận hoàn tác nhập kho sai',
      );
      setSelectedPackageIds((current) =>
        current.filter((id) => id !== item.id),
      );
      await loadHubContents();
      message.success('Đã hoàn tác lần nhập kho; lịch sử kiện vẫn được lưu.');
    } catch (error) {
      message.error(
        getApiErrorMessage(
          error,
          'Không thể hoàn tác. Kiện có thể đã được lập chuyến hoặc đã phát sinh di chuyển.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const openPackageHistory = async (item: ShipmentPackage) => {
    const requestId = ++packageHistoryRequestId.current;
    setHistoryTarget(item);
    setPackageEventHistory([]);
    setPackageHistoryLoading(true);
    try {
      const events = await getPackageEvents(item.id);
      if (requestId === packageHistoryRequestId.current) {
        setPackageEventHistory(events);
      }
    } catch (error) {
      if (requestId === packageHistoryRequestId.current) {
        message.error(
          getApiErrorMessage(error, 'Không thể tải lịch sử kiện hàng.'),
        );
      }
    } finally {
      if (requestId === packageHistoryRequestId.current) {
        setPackageHistoryLoading(false);
      }
    }
  };

  const submitReceivePackages = async () => {
    if (!selectedHubId || !receivableSelectedIds.length) return;
    setSaving(true);
    try {
      const received = await receiveHubPackages(selectedHubId, {
        packageIds: receivableSelectedIds,
        warehouseLocationId: receiveLocationId,
      });
      setReceivableSelectedIds([]);
      await Promise.all([
        loadHubContents(),
        loadReceivablePackages(1, receivableSearch),
      ]);
      message.success(`Đã nhập ${received.length} kiện vào ${selectedHub?.name ?? 'kho'}.`);
    } catch (error) {
      message.error(
        getApiErrorMessage(error, 'Không thể nhập kiện. Kiểm tra Hub, trạng thái và chứng từ bàn giao.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const openReceiveModal = () => {
    setReceivableSearch('');
    setReceivableSelectedIds([]);
    setReceiveLocationId(undefined);
    setReceiveModalOpen(true);
  };

  const packageColumns: ProColumns<ShipmentPackage>[] = [
    { title: 'Mã kiện', dataIndex: 'trackingNumber' },
    {
      title: 'Mã vận đơn',
      dataIndex: ['shipment', 'trackingNumber'],
      render: (_, item) => item.shipment?.trackingNumber ?? '—',
    },
    {
      title: 'Vị trí',
      dataIndex: ['locations', 0, 'warehouseLocation', 'code'],
      render: (_, item) =>
        item.locations?.[0]?.warehouseLocation.code ?? 'Chưa xếp vị trí',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (_, item) => {
        const statusLabels: Record<string, string> = {
          CREATED: 'Mới tạo',
          RECEIVED: 'Đã tiếp nhận',
          AT_HUB: 'Tại kho',
          IN_TRANSIT: 'Đang vận chuyển',
          OUT_FOR_DELIVERY: 'Đang giao',
          DELIVERED: 'Đã giao',
          RETURNED: 'Đã hoàn',
          LOST: 'Thất lạc',
          DAMAGED: 'Hư hỏng',
          CANCELLED: 'Đã hủy',
        };
        return (
          <Tag color={item.status === 'DELIVERED' ? 'green' : 'blue'}>
            {statusLabels[item.status] ?? item.status}
          </Tag>
        );
      },
    },
    {
      title: 'Thao tác',
      valueType: 'option',
      render: (_, item) => {
        const undoAllowed =
          item.status === 'RECEIVED' &&
          item.currentHubId === selectedHubId &&
          item.events?.[0]?.eventType === 'RECEIVED' &&
          item.events[0].hubId === selectedHubId &&
          !item.currentTripId &&
          !item.tripPackages?.some(
            (tripPackage) =>
              tripPackage.status === 'PLANNED' ||
              tripPackage.status === 'LOADED',
          );
        const transferIssue = packagePlanningIssue(item, {
          loadingHubId: selectedHubId,
        });
        return (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'details',
                  label: 'Xem chi tiết',
                  icon: <EyeOutlined />,
                },
                {
                  key: 'transfer',
                  label: 'Điều chuyển kho qua chuyến',
                  icon: <SwapOutlined />,
                  disabled: !canTransferPackages || Boolean(transferIssue),
                },
                {
                  key: 'undo-receipt',
                  label: 'Hoàn tác nhập kho sai',
                  icon: <UndoOutlined />,
                  disabled: !canReceivePackages || !undoAllowed,
                },
                {
                  key: 'history',
                  label: 'Xem lịch sử',
                  icon: <HistoryOutlined />,
                },
              ],
              onClick: ({ key }) => {
                if (key === 'details') {
                  history.push(
                    `/kien-hang?packageId=${encodeURIComponent(item.id)}`,
                  );
                } else if (key === 'transfer') {
                  setSelectedPackageIds([item.id]);
                  setTransferDestinationId(undefined);
                  setTransferTripId(undefined);
                  setTransferReason('');
                  setTransferTrips([]);
                  setTransferModalOpen(true);
                } else if (key === 'undo-receipt') {
                  modal.confirm({
                    title: `Hoàn tác nhập kho · ${item.trackingNumber}`,
                    content: 'Bạn có chắc muốn hoàn tác lần nhập kho này không? Kiện sẽ trở về trạng thái chưa nhập kho nếu đây là lần nhận đầu.',
                    okText: 'Có',
                    cancelText: 'Không',
                    okButtonProps: { danger: true },
                    onOk: () => submitUndoReceipt(item),
                  });
                } else if (key === 'history') {
                  void openPackageHistory(item);
                }
              },
            }}
          >
            <Button type="text" icon={<EllipsisOutlined />} />
          </Dropdown>
        );
      },
    },
  ];

  return (
    <PageContainer
      title="Kho vận"
      extra={
        canCreateHub ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingHub(undefined);
              hubForm.resetFields();
              setHubModalOpen(true);
            }}
          >
            Tạo kho
          </Button>
        ) : null
      }
    >
      <Card
        loading={loading}
        style={{ marginBottom: 20 }}
        title="Danh sách kho"
        extra={
          <Space wrap>
            <Input
              allowClear
              value={hubSearch}
              onChange={(event) => setHubSearch(event.target.value)}
              onPressEnter={() => void loadHubs()}
              placeholder="Tìm theo mã, tên, địa chỉ hoặc tỉnh"
              style={{ width: 280 }}
            />
            <Select
              value={hubSortBy}
              onChange={(value) => setHubSortBy(value)}
              style={{ width: 170 }}
              options={[
                { value: 'code', label: 'Sắp xếp: mã kho' },
                { value: 'name', label: 'Sắp xếp: tên kho' },
                { value: 'province', label: 'Sắp xếp: tỉnh' },
                { value: 'createdAt', label: 'Sắp xếp: ngày tạo' },
              ]}
            />
            <Select
              value={hubSortOrder}
              onChange={(value) => setHubSortOrder(value)}
              style={{ width: 130 }}
              options={[
                { value: 'asc', label: 'Tăng dần' },
                { value: 'desc', label: 'Giảm dần' },
              ]}
            />
            <Button icon={<SearchOutlined />} onClick={() => void loadHubs()}>
              Tìm kho
            </Button>
          </Space>
        }
      >
        {hubs.length ? (
          <Space direction="vertical" size={16} style={{ display: 'flex' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                width: '100%',
              }}
            >
              <Space wrap>
                {hubs.map((hub) => (
                  <Button
                    key={hub.id}
                    type={hub.id === selectedHubId ? 'primary' : 'default'}
                    onClick={() => {
                      setSelectedHubId(hub.id);
                      setLocationPage(1);
                      setPackagePage(1);
                    }}
                  >
                    {hub.name} · {hub.code}
                  </Button>
                ))}
              </Space>
              {selectedHub && (canUpdateHub || canDeleteHub) ? (
                <Space>
                  {canUpdateHub ? (
                    <Button
                      aria-label={`Sửa kho ${selectedHub.name}`}
                      title={`Sửa kho ${selectedHub.name}`}
                      icon={<EditOutlined />}
                      onClick={() => openEditHub(selectedHub)}
                    />
                  ) : null}
                  {canDeleteHub ? (
                    <Popconfirm
                      title={`Ngừng hoạt động kho ${selectedHub.name}?`}
                      description="Kho đang được kiện, tuyến hoặc chuyến sử dụng sẽ không thể ngừng hoạt động. Dữ liệu lịch sử luôn được giữ lại."
                      okText="Ngừng hoạt động"
                      cancelText="Hủy"
                      okButtonProps={{ danger: true, loading: saving }}
                      onConfirm={() => void removeHub(selectedHub)}
                    >
                      <Button
                        danger
                        aria-label={`Ngừng hoạt động kho ${selectedHub.name}`}
                        title={`Ngừng hoạt động kho ${selectedHub.name}`}
                        icon={<DeleteOutlined />}
                        loading={saving}
                      />
                    </Popconfirm>
                  ) : null}
                </Space>
              ) : null}
            </div>
            {selectedHub ? (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                <Descriptions size="small" column={{ xs: 1, md: 3 }}>
                  <Descriptions.Item label="Địa chỉ">
                    {selectedHub.address}
                  </Descriptions.Item>
                  <Descriptions.Item label="Tỉnh / thành">
                    {selectedHub.province || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Trạng thái">
                    <Tag color={selectedHub.isActive ? 'green' : 'default'}>
                      {selectedHub.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Vị trí trên bản đồ">
                    {hubHasCoordinates(selectedHub)
                      ? `Vĩ độ ${selectedHub.latitude} · Kinh độ ${selectedHub.longitude}`
                      : 'Chưa cấu hình vị trí'}
                  </Descriptions.Item>
                </Descriptions>
              </Space>
            ) : null}
          </Space>
        ) : (
          <Typography.Text type="secondary">
            Chưa có kho hoặc tài khoản chưa được cấp quyền xem kho.
          </Typography.Text>
        )}
      </Card>

      {selectedHub ? (
        <Space direction="vertical" size={20} style={{ display: 'flex' }}>
          {canReadLocations ? (
            <Card
              title="Vị trí lưu trữ"
              extra={
                canCreateLocation ? (
                  <Button
                    icon={<PlusOutlined />}
                    onClick={() => setLocationModalOpen(true)}
                  >
                    Thêm vị trí
                  </Button>
                ) : null
              }
            >
              <Table<WarehouseLocation>
                rowKey="id"
                size="small"
                dataSource={locations}
                pagination={{
                  current: locationPage,
                  pageSize: 25,
                  total: locationTotal,
                  onChange: setLocationPage,
                  showSizeChanger: false,
                }}
                columns={[
                  { title: 'Mã vị trí', dataIndex: 'code' },
                  { title: 'Tên vị trí', dataIndex: 'name', render: (name) => name || '—' },
                  {
                    title: 'Trạng thái',
                    dataIndex: 'isActive',
                    render: (active) => (
                      <Tag color={active ? 'green' : 'default'}>
                        {active ? 'Đang sử dụng' : 'Ngừng sử dụng'}
                      </Tag>
                    ),
                  },
                ]}
                locale={{ emptyText: 'Kho chưa có vị trí lưu trữ.' }}
              />
            </Card>
          ) : null}
          {canReadPackages ? (
            <ProTable<ShipmentPackage>
              headerTitle="Kiện hàng tại kho"
              rowKey="id"
              search={false}
              options={false}
              toolBarRender={() => [
                <Tooltip
                  key="receive-tooltip"
                  title={
                    canReceivePackages
                      ? undefined
                      : 'Bạn cần quyền package.receive để nhập kiện vào kho.'
                  }
                >
                  <span>
                    <Button
                      disabled={!canReceivePackages}
                      icon={<PlusOutlined />}
                      onClick={openReceiveModal}
                    >
                      Nhập kiện vào kho
                    </Button>
                  </span>
                </Tooltip>,
                ...(canTransferPackages
                  ? [
                      <Button
                        key="transfer"
                        type="primary"
                        icon={<SwapOutlined />}
                        disabled={!selectedPackageIds.length}
                        onClick={() => {
                          setTransferDestinationId(undefined);
                          setTransferTripId(undefined);
                          setTransferReason('');
                          setTransferTrips([]);
                          setTransferModalOpen(true);
                        }}
                      >
                        Điều chuyển kiện
                        {selectedPackageIds.length
                          ? ` (${selectedPackageIds.length})`
                          : ''}
                      </Button>,
                  ]
                  : []),
              ]}
              rowSelection={
                canTransferPackages
                  ? {
                      selectedRowKeys: selectedPackageIds,
                      preserveSelectedRowKeys: true,
                      getCheckboxProps: (item) => {
                        const issue = packagePlanningIssue(item, {
                          loadingHubId: selectedHubId,
                        });
                        return { disabled: Boolean(issue), title: issue ?? undefined };
                      },
                      onChange: (keys) =>
                        setSelectedPackageIds(
                          keys.filter((key): key is string => typeof key === 'string'),
                        ),
                    }
                  : undefined
              }
              columns={packageColumns}
              dataSource={packages}
              pagination={{
                current: packagePage,
                pageSize: 25,
                total: packageTotal,
                onChange: setPackagePage,
                showSizeChanger: false,
              }}
              locale={{ emptyText: 'Không có kiện hàng tại kho này.' }}
            />
          ) : canReceivePackages ? (
            <Card
              title="Kiện hàng tại kho"
              extra={
                <Button icon={<PlusOutlined />} onClick={openReceiveModal}>
                  Nhập kiện vào kho
                </Button>
              }
            >
              <Typography.Text type="secondary">
                Chọn kiện bằng cách quét QR hoặc tìm mã kiện.
              </Typography.Text>
            </Card>
          ) : null}
        </Space>
      ) : null}

      <Modal
        title="Điều chuyển kiện qua chuyến xe"
        open={transferModalOpen}
        onCancel={closeTransferModal}
        onOk={() => void submitTransfer()}
        confirmLoading={saving}
        okText={`Đưa ${selectedPackageIds.length} kiện vào kế hoạch`}
        cancelText="Hủy"
        okButtonProps={{
          disabled:
            !transferDestinationId ||
            !transferTripId ||
            !selectedPackageIds.length ||
            transferReason.trim().length < 3,
        }}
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
        <Form layout="vertical">
          <Form.Item label="Kho nhận" required>
            <Select
              value={transferDestinationId}
              placeholder="Chọn kho nhận"
              onChange={(value) => {
                setTransferDestinationId(value);
                setTransferTripId(undefined);
              }}
              options={hubs
                .filter((hub) => hub.id !== selectedHubId)
                .map((hub) => ({
                  value: hub.id,
                  label: `${hub.name} · ${hub.code}`,
                }))}
            />
          </Form.Item>
          <Form.Item label="Chuyến xe" required>
            <Select
              value={transferTripId}
              placeholder={
                transferDestinationId
                  ? 'Chọn chuyến đang lập kế hoạch'
                  : 'Chọn kho nhận trước'
              }
              loading={transferTripsLoading}
              disabled={!transferDestinationId || transferTripsLoading}
              onChange={setTransferTripId}
              options={transferTrips.map((trip) => ({
                value: trip.id,
                label: `${trip.tripNumber} · ${trip.vehicle?.plateNumber ?? 'Chưa có xe'} · ${trip._count.packages} kiện đã lên kế hoạch${trip.plannedDepartureAt ? ` · ${new Date(trip.plannedDepartureAt).toLocaleString('vi-VN')}` : ''}`,
              }))}
              notFoundContent={
                transferTripsLoading
                  ? 'Đang tải chuyến phù hợp...'
                  : transferDestinationId
                    ? `Không có chuyến PLANNED theo chiều ${selectedHub?.name ?? 'kho hiện tại'} → ${hubs.find((hub) => hub.id === transferDestinationId)?.name ?? 'kho nhận'}. Chuyến đi chiều ngược lại không thể nhận kiện tại kho này.`
                    : undefined
              }
            />
          </Form.Item>
          <Form.Item label="Lý do điều chuyển" required>
            <Input.TextArea
              maxLength={500}
              rows={3}
              value={transferReason}
              onChange={(event) => setTransferReason(event.target.value)}
              placeholder="Nhập lý do điều chuyển, tối thiểu 3 ký tự"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`Lịch sử kiện · ${historyTarget?.trackingNumber ?? ''}`}
        open={Boolean(historyTarget)}
        onCancel={() => {
          packageHistoryRequestId.current += 1;
          setHistoryTarget(undefined);
          setPackageEventHistory([]);
          setPackageHistoryLoading(false);
        }}
        footer={null}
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
        <Table<PackageEvent>
          rowKey="id"
          size="small"
          loading={packageHistoryLoading}
          dataSource={packageEventHistory}
          pagination={false}
          columns={[
            {
              title: 'Thời gian',
              dataIndex: 'occurredAt',
              render: (value: string) => new Date(value).toLocaleString('vi-VN'),
            },
            { title: 'Sự kiện', dataIndex: 'eventType' },
            { title: 'Trạng thái', dataIndex: 'status' },
            { title: 'Mã Hub', dataIndex: 'hubId', render: (value) => value ?? '—' },
            { title: 'Mã chuyến', dataIndex: 'tripId', render: (value) => value ?? '—' },
            { title: 'Ghi chú', dataIndex: 'note', render: (value) => value ?? '—' },
          ]}
          locale={{ emptyText: 'Kiện chưa có lịch sử sự kiện.' }}
        />
      </Modal>

      <Modal
        title={`Nhập kiện vào kho · ${selectedHub?.name ?? ''}`}
        open={receiveModalOpen}
        width={900}
        onCancel={closeReceiveModal}
        onOk={() => void submitReceivePackages()}
        confirmLoading={saving}
        okText={`Nhập ${receivableSelectedIds.length} kiện`}
        cancelText="Hủy"
        okButtonProps={{ disabled: !receivableSelectedIds.length }}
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
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <ScannerPanel
            title="Quét QR hoặc mã vạch"
            videoRef={videoRef}
            isScanning={receiveScanner.isScanning}
            starting={receiveScanner.status === 'starting'}
            error={receiveScanner.error}
            canSwitch={receiveScanner.devices.length > 1}
            disabled={saving}
            onToggle={() => {
              if (receiveScanner.isScanning) receiveScanner.stop();
              else void receiveScanner.start();
            }}
            onSwitch={() => void receiveScanner.switchCamera()}
          />
          <Space.Compact style={{ width: '100%' }}>
            <Input.Search
              allowClear
              value={receivableSearch}
              placeholder="Nhập mã kiện hoặc mã vận đơn"
              enterButton="Tìm kiện"
              onChange={(event) => setReceivableSearch(event.target.value)}
              onSearch={(value) => void loadReceivablePackages(1, value)}
            />
          </Space.Compact>
          {canReadLocations && receiveLocations.length ? (
            <Select
              allowClear
              value={receiveLocationId}
              placeholder="Chọn ô/kệ lưu trữ (không bắt buộc)"
              style={{ width: '100%' }}
              onChange={setReceiveLocationId}
              options={receiveLocations.map((location) => ({
                value: location.id,
                label: `${location.code}${location.name ? ` · ${location.name}` : ''}`,
              }))}
            />
          ) : null}
          <Table<ShipmentPackage>
            rowKey="id"
            size="small"
            loading={receivableLoading}
            dataSource={receivablePackages}
            rowSelection={{
              selectedRowKeys: receivableSelectedIds,
              preserveSelectedRowKeys: true,
              onChange: (keys) =>
                setReceivableSelectedIds(
                  keys.filter((key): key is string => typeof key === 'string'),
                ),
            }}
            columns={[
              { title: 'Mã kiện', dataIndex: 'trackingNumber' },
              {
                title: 'Mã vận đơn',
                dataIndex: ['shipment', 'trackingNumber'],
                render: (_, item) => item.shipment?.trackingNumber ?? '—',
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (status: string) => (
                  <Tag color={status === 'CREATED' ? 'default' : 'blue'}>
                    {status === 'CREATED' ? 'Mới tạo' : status === 'AT_HUB' ? 'Chờ xác nhận nhập' : status}
                  </Tag>
                ),
              },
              {
                title: 'Khối lượng',
                dataIndex: 'weightKg',
                render: (weight: string | null | undefined) => weight ? `${weight} kg` : 'Chưa cân',
              },
              {
                title: 'Hub dự kiến',
                dataIndex: 'expectedHub',
                render: (_, item) =>
                  item.expectedHub
                    ? `${item.expectedHub.name} · ${item.expectedHub.code}`
                    : 'Chưa cố định tuyến',
              },
            ]}
            pagination={{
              current: receivablePage,
              pageSize: 25,
              total: receivableTotal,
              showSizeChanger: false,
              onChange: (page) => void loadReceivablePackages(page, receivableSearch),
            }}
            locale={{
              emptyText: 'Chưa có kiện đủ điều kiện nhập tại kho này. Kiện đang ở Hub khác cần có chuyến đến và xác nhận dỡ hợp lệ.',
            }}
          />
        </Space>
      </Modal>

      <Modal
        title={editingHub ? 'Cập nhật kho' : 'Tạo kho'}
        open={hubModalOpen}
        width={720}
        onCancel={() => {
          setHubModalOpen(false);
          setEditingHub(undefined);
          setHubAnchorCoords(null);
          hubForm.resetFields();
        }}
        onOk={() => hubForm.submit()}
        confirmLoading={saving}
        okText={editingHub ? 'Lưu thay đổi' : 'Tạo kho'}
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<HubForm> form={hubForm} layout="vertical" onFinish={submitHub}>
          <Form.Item
            label="Mã kho"
            name="code"
            rules={[{ required: true, message: 'Nhập mã kho.' }]}
          >
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            label="Tên kho"
            name="name"
            rules={[{ required: true, message: 'Nhập tên kho.' }]}
          >
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item
            label="Địa chỉ kho"
            name="address"
          >
            <AddressFields
              onProvinceSelect={(prov) => {
                if (prov.coordinates) {
                  setHubAnchorCoords(prov.coordinates);
                }
              }}
            />
          </Form.Item>
          {editingHub ? (
            <Typography.Text type="secondary">
              Để giữ nguyên địa chỉ hiện tại, để trống phần địa chỉ. Khi sửa địa chỉ, hãy chọn đầy đủ tỉnh/thành và phường/xã.
            </Typography.Text>
          ) : null}
          <Form.Item
            label="Vị trí trên bản đồ"
            name="location"
            rules={[
              {
                validator: (_, value) => {
                  const error = validateMapPosition(value);
                  return error ? Promise.reject(new Error(error)) : Promise.resolve();
                },
              },
            ]}
          >
            <LocationPickerMap
              anchorCoordinates={hubAnchorCoords}
              onAddressResolved={(addr) => {
                const currentAddr = hubForm.getFieldValue('address') as AddressValue | undefined;
                hubForm.setFieldsValue({
                  address: {
                    ...currentAddr,
                    addressLine: addr.split(',')[0]?.trim() || addr,
                  },
                });
              }}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`Thêm vị trí · ${selectedHub?.name ?? ''}`}
        open={locationModalOpen}
        onCancel={() => setLocationModalOpen(false)}
        onOk={() => locationForm.submit()}
        confirmLoading={saving}
        okText="Thêm vị trí"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form<LocationForm>
          form={locationForm}
          layout="vertical"
          onFinish={submitLocation}
        >
          <Form.Item
            label="Mã vị trí"
            name="code"
            rules={[{ required: true, message: 'Nhập mã vị trí.' }]}
          >
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item label="Tên vị trí" name="name">
            <Input maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default HubsPage;
