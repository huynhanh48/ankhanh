import {
  AimOutlined,
  CarOutlined,
  CloseOutlined,
  EnvironmentOutlined,
  EyeOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  type ActionType,
  PageContainer,
  type ProColumns,
  ProDescriptions,
  ProTable,
} from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Drawer,
  Flex,
  Input,
  Modal,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useModel } from '@umijs/max';
import { TripLiveMap } from '@/pages/tms/components/TripLiveMap';
import {
  getApiErrorMessage,
  getApiErrorCode,
  getMyDriverTrips,
  type DriverTrip,
  type FleetPosition,
  type FleetVehicleState,
} from '@/services/ankhanh/api';
import { GpsSharingCard } from '@/components';
import {
  createVehicleMarkerElement,
  createVehiclePopupHtml,
  type VehicleMarkerHandle,
} from '@/pages/gps/monitor/gpsMapMarkers';

const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

const DEFAULT_CENTER: [number, number] = [106.7009, 10.7769];

const STATUS_TAG_MAP: Record<
  string,
  { text: string; color: string }
> = {
  PLANNED: { text: 'Đã lập kế hoạch', color: 'default' },
  LOADING: { text: 'Đang xếp hàng', color: 'gold' },
  DEPARTED: { text: 'Đang vận chuyển', color: 'blue' },
  ARRIVED: { text: 'Đã đến kho đích', color: 'green' },
  CLOSED: { text: 'Đã hoàn tất', color: 'default' },
  CANCELLED: { text: 'Đã hủy', color: 'red' },
};

const formatTime = (value?: string | null) =>
  value ? new Date(value).toLocaleString('vi-VN') : '—';

const toFleetPosition = (trip: DriverTrip): FleetPosition => {
  const isMoving = trip.tripStatus === 'DEPARTED' && (trip.position?.speedKph ?? 0) > 0;
  const isSignalLost = trip.position
    ? Date.now() - new Date(trip.position.lastContactAt ?? trip.position.recordedAt).getTime() > 60000
    : false;
  const state: FleetVehicleState = isSignalLost
    ? 'SIGNAL_LOST'
    : isMoving
      ? 'MOVING'
      : 'STOPPED';

  return {
    tripId: trip.tripId,
    tripNumber: trip.tripNumber,
    tripStatus: trip.tripStatus,
    vehicle: trip.vehicle,
    driver: null,
    route: trip.route,
    originHub: trip.originHub,
    destinationHub: trip.destinationHub,
    plannedDepartureAt: trip.plannedDepartureAt,
    departedAt: trip.departedAt,
    position: trip.position,
    state,
    lastContactAt: trip.position?.lastContactAt ?? null,
    signalLostAfterMs: 60000,
  };
};

/**
 * Driver trips screen with interactive GPS Map on top and streamlined Table List below.
 */
const MyTripsPage: React.FC = () => {
  const actionRef = useRef<ActionType>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const vehicleHandlesRef = useRef<
    Map<string, { marker: Marker; handle: VehicleMarkerHandle; popup: Popup }>
  >(new Map());

  const { initialState } = useModel('@@initialState');
  // Sharing writes a position, so only the permissions the Backend accepts for a write count
  // (trip.position.share | trip.dispatch | tms:manage). trip.read alone only reads trips.
  const canSharePosition = Boolean(
    initialState?.currentUser?.permissions.some(
      ({ code }) =>
        code === 'trip.position.share' ||
        code === 'trip.dispatch' ||
        code === 'tms:manage',
    ),
  );

  const [trips, setTrips] = useState<DriverTrip[]>([]);
  const [isAdminViewing, setIsAdminViewing] = useState(false);
  const [errorIsMissingProfile, setErrorIsMissingProfile] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [search, setSearch] = useState('');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [gpsModalTrip, setGpsModalTrip] = useState<DriverTrip | null>(null);
  const [detailDrawerTrip, setDetailDrawerTrip] = useState<DriverTrip | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => !prev);
    setTimeout(() => mapRef.current?.resize(), 150);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        setTimeout(() => mapRef.current?.resize(), 150);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  const selectedTrip = useMemo(
    () => trips.find((t) => t.tripId === selectedTripId) ?? null,
    [selectedTripId, trips],
  );

  // Auto-select ongoing trip so driver immediately sees road route & GPS
  const defaultSelectedRef = useRef(false);
  useEffect(() => {
    if (defaultSelectedRef.current || trips.length === 0) return;
    const active =
      trips.find(
        (t) => t.tripStatus === 'DEPARTED' || t.tripStatus === 'LOADING',
      ) ?? trips[0];
    if (active) {
      setSelectedTripId(active.tripId);
      defaultSelectedRef.current = true;
    }
  }, [trips]);

  // Initialize MapLibre
  useEffect(() => {
    if (selectedTripId || !containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 11,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    const updateZoomCompact = () => {
      if (!containerRef.current) return;
      containerRef.current.classList.toggle('map-compact-labels', map.getZoom() < 9.5);
    };
    map.on('zoom', updateZoomCompact);
    updateZoomCompact();

    mapRef.current = map;
    return () => {
      map.off('zoom', updateZoomCompact);
      map.remove();
      mapRef.current = null;
      for (const entry of vehicleHandlesRef.current.values()) {
        entry.marker.remove();
      }
      vehicleHandlesRef.current.clear();
    };
  }, [selectedTripId]);

  // Update map markers whenever trips change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const visible = new Set<string>();

    for (const trip of trips) {
      if (!trip.position) continue;
      visible.add(trip.tripId);
      const lngLat: [number, number] = [
        trip.position.longitude,
        trip.position.latitude,
      ];
      const entry = vehicleHandlesRef.current.get(trip.tripId);
      const fleetItem = toFleetPosition(trip);

      if (entry) {
        entry.marker.setLngLat(lngLat);
        entry.handle.update(fleetItem);
        entry.popup.setHTML(createVehiclePopupHtml(fleetItem));
      } else {
        const handle = createVehicleMarkerElement(fleetItem);
        const popup = new Popup({ offset: 20, closeButton: true, maxWidth: '280px' })
          .setHTML(createVehiclePopupHtml(fleetItem));
        const created = new Marker({ element: handle.element, anchor: 'center' })
          .setLngLat(lngLat)
          .setPopup(popup)
          .addTo(map);

        vehicleHandlesRef.current.set(trip.tripId, { marker: created, handle, popup });
      }
    }

    for (const [tripId, entry] of vehicleHandlesRef.current.entries()) {
      if (!visible.has(tripId)) {
        entry.marker.remove();
        vehicleHandlesRef.current.delete(tripId);
      }
    }
  }, [trips]);

  // Zoom to all trips with coordinates
  const fitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const points = trips
      .map((t) => t.position)
      .filter((pos): pos is NonNullable<typeof pos> => Boolean(pos));
    if (!points.length) {
      map.flyTo({ center: DEFAULT_CENTER, zoom: 11 });
      return;
    }
    const bounds = new LngLatBounds();
    for (const point of points) {
      bounds.extend([point.longitude, point.latitude]);
    }
    map.fitBounds(bounds, { padding: 48, maxZoom: 14 });
  }, [trips]);

  // Show trip route plan & live GPS on map
  const showTripOnMap = useCallback((trip: DriverTrip) => {
    setSelectedTripId(trip.tripId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const filteredTrips = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return trips;
    return trips.filter((t) =>
      [t.tripNumber, t.vehicle?.plateNumber, t.originHub.name, t.destinationHub.name]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(needle)),
    );
  }, [search, trips]);

  // Default columns order: Mã chuyến, Phương tiện, Hành trình, Trạng thái, Vị trí cuối,
  // Tín hiệu cuối, Thao tác
  const columns: ProColumns<DriverTrip>[] = useMemo(
    () => [
      {
        title: 'Mã chuyến',
        dataIndex: 'tripNumber',
        copyable: true,
        render: (dom, record) => (
          <Button
            type="link"
            style={{
              padding: 0,
              fontWeight: 600,
              color: selectedTripId === record.tripId ? '#1677ff' : undefined,
            }}
            onClick={() => showTripOnMap(record)}
          >
            {dom}
          </Button>
        ),
      },
      {
        title: 'Phương tiện',
        dataIndex: ['vehicle', 'plateNumber'],
        render: (_, record) => (
          <Typography.Text strong>
            {record.vehicle?.plateNumber ?? 'Chưa gán xe'}
          </Typography.Text>
        ),
      },
      {
        title: 'Hành trình',
        dataIndex: 'route',
        render: (_, record) => (
          <div>
            <Typography.Text>
              {record.originHub?.name ?? '—'} → {record.destinationHub?.name ?? '—'}
            </Typography.Text>
            {record.route ? (
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {record.route.code} · {record.route.name}
                </Typography.Text>
              </div>
            ) : null}
          </div>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'tripStatus',
        render: (_, record) => {
          const item = STATUS_TAG_MAP[record.tripStatus] ?? {
            text: record.tripStatus,
            color: 'default',
          };
          return <Tag color={item.color}>{item.text}</Tag>;
        },
      },
      {
        title: 'Vị trí cuối',
        dataIndex: ['position', 'recordedAt'],
        render: (_, record) => (
          <Typography.Text type={record.position ? undefined : 'secondary'}>
            {record.position ? formatTime(record.position.recordedAt) : 'Chưa có vị trí'}
          </Typography.Text>
        ),
      },
      {
        title: 'Tín hiệu cuối',
        dataIndex: ['position', 'lastContactAt'],
        render: (_, record) => (
          <Typography.Text type={record.position ? undefined : 'secondary'}>
            {record.position
              ? formatTime(record.position.lastContactAt)
              : 'Chưa nhận tín hiệu'}
          </Typography.Text>
        ),
      },
      {
        title: 'Thao tác',
        valueType: 'option',
        render: (_, record) => [
          record.canSharePosition || isAdminViewing ? (
            <Tooltip key="gps" title="Chia sẻ GPS">
              <Button
                type="text"
                shape="circle"
                icon={<EnvironmentOutlined style={{ color: '#1677ff', fontSize: 16 }} />}
                onClick={() => setGpsModalTrip(record)}
              />
            </Tooltip>
          ) : null,
          <Tooltip
            key="locate"
            title={
              selectedTripId === record.tripId
                ? 'Đang xem lộ trình trên bản đồ'
                : 'Xem trên bản đồ (lộ trình dự kiến & GPS)'
            }
          >
            <Button
              type="text"
              shape="circle"
              style={{
                backgroundColor:
                  selectedTripId === record.tripId ? '#e6f4ff' : undefined,
              }}
              icon={
                <AimOutlined
                  style={{
                    color:
                      selectedTripId === record.tripId
                        ? '#1677ff'
                        : '#52c41a',
                    fontSize: 16,
                  }}
                />
              }
              onClick={() => showTripOnMap(record)}
            />
          </Tooltip>,
          <Tooltip key="detail" title="Xem chi tiết">
            <Button
              type="text"
              shape="circle"
              icon={<EyeOutlined style={{ fontSize: 16 }} />}
              onClick={() => setDetailDrawerTrip(record)}
            />
          </Tooltip>,
        ],
      },
    ],
    [isAdminViewing, selectedTripId, showTripOnMap],
  );

  return (
    <PageContainer title="Chuyến xe của tôi">
      <Flex vertical gap={16} style={{ width: '100%' }}>
        {errorIsMissingProfile ? (
          <Alert
            type="warning"
            showIcon
            message="Tài khoản này chưa được liên kết với hồ sơ tài xế"
            description="Hãy đề nghị điều phối vào Vận tải và điều phối → Tài xế và gắn tài khoản này vào hồ sơ tài xế của bạn."
          />
        ) : null}

        {errorMessage && !errorIsMissingProfile ? (
          <Alert type="error" showIcon message={errorMessage} />
        ) : null}

        {/* Bản đồ quan sát GPS & tuyến đường dự kiến cho tài xế */}
        {selectedTrip ? (
          <TripLiveMap
            tripId={selectedTrip.tripId}
            tripNumber={selectedTrip.tripNumber}
            title={`Tuyến dự kiến và hành trình · ${
              selectedTrip.vehicle?.plateNumber ?? selectedTrip.tripNumber
            }`}
            height={380}
            onClose={() => {
              setSelectedTripId(null);
            }}
          />
        ) : (
          <Card
            size="small"
            styles={{ body: { padding: 0 } }}
            title={
              <Space size={8}>
                <CarOutlined style={{ color: '#1677ff' }} />
                <span>Bản đồ vị trí chuyến xe</span>
              </Space>
            }
            extra={
              <Space size={8}>
                <Button size="small" icon={<AimOutlined />} onClick={fitAll}>
                  Xem tất cả
                </Button>
                <Button
                  size="small"
                  icon={isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
                  onClick={toggleFullscreen}
                >
                  {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                </Button>
              </Space>
            }
            style={
              isFullscreen
                ? {
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 1000,
                    borderRadius: 0,
                  }
                : undefined
            }
          >
            <div
              ref={containerRef}
              style={{
                width: '100%',
                height: isFullscreen ? 'calc(100vh - 45px)' : 380,
                borderRadius: isFullscreen ? 0 : '0 0 8px 8px',
              }}
            />
          </Card>
        )}

        {/* Bảng danh sách chuyến xe dạng Table List tinh gọn */}
        <ProTable<DriverTrip>
          headerTitle="Danh sách chuyến xe"
          actionRef={actionRef}
          rowKey="tripId"
          columns={columns}
          search={false}
          dataSource={filteredTrips}
          pagination={{
            defaultPageSize: 5,
            showSizeChanger: true,
            pageSizeOptions: [5, 10, 20],
            showTotal: (total, range) =>
              `${range[0]}-${range[1]} trong tổng số ${total} chuyến`,
          }}
          toolBarRender={() => [
            <Input.Search
              key="search"
              allowClear
              placeholder="Tìm mã chuyến, biển số..."
              style={{ width: 220 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />,
            <Button
              key="reload"
              icon={<ReloadOutlined />}
              onClick={() => actionRef.current?.reload()}
            >
              Làm mới
            </Button>,
          ]}
          request={async () => {
            try {
              const data = await getMyDriverTrips();
              setTrips(data.items);
              setIsAdminViewing(Boolean(data.isAdminViewing));
              setErrorIsMissingProfile(false);
              setErrorMessage(undefined);

              return {
                data: data.items,
                success: true,
                total: data.items.length,
              };
            } catch (loadError) {
              const code = getApiErrorCode(loadError);
              setErrorIsMissingProfile(code === 'DRIVER_PROFILE_MISSING');
              setErrorMessage(
                getApiErrorMessage(
                  loadError,
                  'Không tải được chuyến được phân công cho tài khoản này.',
                ),
              );
              return {
                data: [],
                success: false,
                total: 0,
              };
            }
          }}
        />

        {/* Modal chia sẻ GPS nhanh */}
        <Modal
          title={
            <Space>
              <CarOutlined />
              <span>Chia sẻ vị trí GPS · {gpsModalTrip?.tripNumber}</span>
            </Space>
          }
          open={Boolean(gpsModalTrip)}
          onCancel={() => setGpsModalTrip(null)}
          footer={null}
          destroyOnClose
          width={640}
        >
          {gpsModalTrip ? (
            <div style={{ paddingTop: 8 }}>
              <GpsSharingCard
                tripId={gpsModalTrip.tripId}
                tripStatus={gpsModalTrip.tripStatus}
                canShare={canSharePosition}
              />
            </div>
          ) : null}
        </Modal>

        {/* Drawer xem chi tiết chuyến */}
        <Drawer
          title={`Chi tiết chuyến ${detailDrawerTrip?.tripNumber ?? ''}`}
          open={Boolean(detailDrawerTrip)}
          onClose={() => setDetailDrawerTrip(null)}
          width={560}
        >
          {detailDrawerTrip ? (
            <Flex vertical gap={16}>
              <ProDescriptions<DriverTrip>
                column={1}
                dataSource={detailDrawerTrip}
                columns={[
                  {
                    title: 'Mã chuyến',
                    dataIndex: 'tripNumber',
                    copyable: true,
                  },
                  {
                    title: 'Trạng thái',
                    dataIndex: 'tripStatus',
                    render: (_, r) => {
                      const item = STATUS_TAG_MAP[r.tripStatus] ?? {
                        text: r.tripStatus,
                        color: 'default',
                      };
                      return <Tag color={item.color}>{item.text}</Tag>;
                    },
                  },
                  {
                    title: 'Phương tiện',
                    render: (_, r) => r.vehicle?.plateNumber ?? 'Chưa gán xe',
                  },
                  {
                    title: 'Tuyến',
                    render: (_, r) =>
                      r.route ? `${r.route.code} — ${r.route.name}` : '—',
                  },
                  {
                    title: 'Hành trình',
                    render: (_, r) =>
                      `${r.originHub.name} → ${r.destinationHub.name}`,
                  },
                  {
                    title: 'Khởi hành dự kiến',
                    render: (_, r) =>
                      r.plannedDepartureAt
                        ? new Date(r.plannedDepartureAt).toLocaleString('vi-VN')
                        : '—',
                  },
                  {
                    title: 'Thời gian xuất bến',
                    render: (_, r) =>
                      r.departedAt
                        ? new Date(r.departedAt).toLocaleString('vi-VN')
                        : 'Chưa xuất bến',
                  },
                  {
                    title: 'Vị trí cuối',
                    render: (_, r) =>
                      r.position
                        ? `${r.position.latitude.toFixed(5)}, ${r.position.longitude.toFixed(5)} (${new Date(r.position.recordedAt).toLocaleString('vi-VN')})`
                        : 'Chưa có vị trí',
                  },
                  {
                    title: 'Tín hiệu cuối',
                    render: (_, r) =>
                      r.position?.lastContactAt
                        ? new Date(r.position.lastContactAt).toLocaleString('vi-VN')
                        : 'Chưa nhận tín hiệu',
                  },
                ]}
              />

              {detailDrawerTrip.canSharePosition || isAdminViewing ? (
                <GpsSharingCard
                  tripId={detailDrawerTrip.tripId}
                  tripStatus={detailDrawerTrip.tripStatus}
                  canShare={canSharePosition}
                  title={`Bật GPS trực tiếp · ${detailDrawerTrip.tripNumber}`}
                />
              ) : null}
            </Flex>
          ) : null}
        </Drawer>
      </Flex>
    </PageContainer>
  );
};

export default MyTripsPage;
