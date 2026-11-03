import {
  AimOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  ReloadOutlined,
  TruckOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Input,
  List,
  Row,
  Select,
  Space,
  Tag,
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
import { TripLiveMap } from '@/pages/tms/components/TripLiveMap';
import {
  getHubs,
  hubHasCoordinates,
  type FleetPosition,
  type FleetVehicleState,
  type Hub,
} from '@/services/ankhanh/api';
import {
  FLEET_STATE_COLOR,
  FLEET_STATE_LABEL,
  useFleetPositions,
} from '../hooks/useFleetPositions';
import {
  GPS_MARKER_COLORS,
  createHubMarkerElement,
  createHubPopupHtml,
  createVehicleMarkerElement,
  createVehiclePopupHtml,
  type HubMarkerHandle,
  type VehicleMarkerHandle,
} from './gpsMapMarkers';

/** Local time of a position/contact stamp; the page used to carry this helper. */
const formatTime = (value?: string | null): string =>
  value ? new Date(value).toLocaleString('vi-VN') : '—';

/** Free OSM raster tiles: no API key and no extra service, same style as the trip map. */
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

type StateFilter = 'ALL' | FleetVehicleState;

/**
 * Admin fleet monitoring: every vehicle with an active trip, its newest real position and the
 * Backend-computed state. Vehicles without a fix stay in the list as "Chưa có vị trí" and get no
 * marker — the screen never invents coordinates.
 */
const GpsMonitorPage: React.FC = () => {
  const stream = useFleetPositions();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const vehicleHandlesRef = useRef<
    Map<string, { marker: Marker; handle: VehicleMarkerHandle; popup: Popup }>
  >(new Map());
  const hubHandlesRef = useRef<
    Map<string, { marker: Marker; handle: HubMarkerHandle; popup: Popup }>
  >(new Map());
  const itemsRef = useRef<FleetPosition[]>([]);
  const initialFittedRef = useRef(false);
  const [hubs, setHubs] = useState<Hub[]>([]);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState<StateFilter>('ALL');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(5);
  const [isFleetFullscreen, setIsFleetFullscreen] = useState(false);

  useEffect(() => {
    void getHubs(1, 100)
      .then((res) => {
        setHubs(res.items.filter((h) => hubHasCoordinates(h)));
      })
      .catch(() => {});
  }, []);

  const toggleFleetFullscreen = useCallback(() => {
    setIsFleetFullscreen((prev) => !prev);
    setTimeout(() => mapRef.current?.resize(), 150);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFleetFullscreen) {
        setIsFleetFullscreen(false);
        setTimeout(() => mapRef.current?.resize(), 150);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFleetFullscreen]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return stream.items.filter((item) => {
      if (stateFilter !== 'ALL' && item.state !== stateFilter) return false;
      if (!needle) return true;
      return [item.tripNumber, item.vehicle?.plateNumber, item.driver?.fullName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [search, stateFilter, stream.items]);

  const selected = useMemo(
    () => stream.items.find((item) => item.tripId === selectedTripId) ?? null,
    [selectedTripId, stream.items],
  );

  const counts = useMemo(() => {
    const base: Record<StateFilter, number> = {
      ALL: stream.items.length,
      MOVING: 0,
      STOPPED: 0,
      SIGNAL_LOST: 0,
      NO_POSITION: 0,
    };
    for (const item of stream.items) base[item.state] += 1;
    return base;
  }, [stream.items]);

  useEffect(() => {
    setListPage(1);
  }, [search, stateFilter]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 10,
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
      for (const entry of hubHandlesRef.current.values()) {
        entry.marker.remove();
      }
      hubHandlesRef.current.clear();
    };
  }, []);

  // Hub markers on the overview map: all hubs configured with valid coordinates are visible.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const currentHubIds = new Set<string>();

    for (const hub of hubs) {
      if (!hub.latitude || !hub.longitude) continue;
      currentHubIds.add(hub.id);
      const lat = Number(hub.latitude);
      const lng = Number(hub.longitude);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

      let entry = hubHandlesRef.current.get(hub.id);
      if (!entry) {
        const handle = createHubMarkerElement(hub);
        const popup = new Popup({ offset: [0, -36], closeButton: true, maxWidth: '280px' })
          .setHTML(createHubPopupHtml(hub));

        const marker = new Marker({ element: handle.element, anchor: 'bottom' })
          .setLngLat([lng, lat])
          .setPopup(popup)
          .addTo(map);

        entry = { marker, handle, popup };
        hubHandlesRef.current.set(hub.id, entry);
      } else {
        entry.marker.setLngLat([lng, lat]);
        entry.handle.update(hub);
        entry.popup.setHTML(createHubPopupHtml(hub));
      }
    }

    for (const [id, entry] of hubHandlesRef.current.entries()) {
      if (!currentHubIds.has(id)) {
        entry.marker.remove();
        hubHandlesRef.current.delete(id);
      }
    }
  }, [hubs]);

  // Markers follow the vehicles: existing ones move with setLngLat, unknown ones are added,
  // and a vehicle without a valid position never gets a marker at all.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    itemsRef.current = stream.items;
    const visible = new Set<string>();

    for (const item of stream.items) {
      if (!item.position) continue;
      // A parked truck is keyed by its vehicle; a running trip by its trip.
      const key = item.tripId ?? item.vehicle?.id;
      if (!key) continue;
      visible.add(key);
      const lngLat: [number, number] = [item.position.longitude, item.position.latitude];
      const entry = vehicleHandlesRef.current.get(key);

      if (entry) {
        // Requirement 4: Khi xe di chuyển, chỉ cập nhật marker bằng setLngLat(), không khởi tạo lại MapLibre map.
        entry.marker.setLngLat(lngLat);
        // Requirement 5: Cập nhật heading xoay icon xe & trạng thái màu sắc
        entry.handle.update(item);
        // Requirement 7: Cập nhật popup
        entry.popup.setHTML(createVehiclePopupHtml(item));
      } else {
        const handle = createVehicleMarkerElement(item);
        const popup = new Popup({ offset: 20, closeButton: true, maxWidth: '280px' })
          .setHTML(createVehiclePopupHtml(item));

        const marker = new Marker({ element: handle.element, anchor: 'center' })
          .setLngLat(lngLat)
          .setPopup(popup)
          .addTo(map);

        vehicleHandlesRef.current.set(key, { marker, handle, popup });
      }
    }

    for (const [tripId, entry] of vehicleHandlesRef.current.entries()) {
      if (!visible.has(tripId)) {
        entry.marker.remove();
        vehicleHandlesRef.current.delete(tripId);
      }
    }
  }, [stream.items]);

  const focusTrip = useCallback((item: FleetPosition) => {
    setSelectedTripId(item.tripId);
    const map = mapRef.current;
    if (!map || !item.position) return;
    map.flyTo({ center: [item.position.longitude, item.position.latitude], zoom: 14, duration: 600 });
    const key = item.tripId ?? item.vehicle?.id;
    if (key) vehicleHandlesRef.current.get(key)?.marker.togglePopup();
  }, []);

  const fitAll = useCallback(() => {
    const map = mapRef.current;
    const vehiclePoints = itemsRef.current.flatMap((item) =>
      item.position ? [[item.position.longitude, item.position.latitude] as [number, number]] : [],
    );
    const hubPoints = hubs.flatMap((hub) =>
      hub.latitude && hub.longitude
        ? [[Number(hub.longitude), Number(hub.latitude)] as [number, number]]
        : [],
    );
    const allPoints = [...vehiclePoints, ...hubPoints];
    if (!map || !allPoints.length) return;
    const bounds = allPoints.reduce(
      (acc, [lng, lat]) => acc.extend([lng, lat]),
      new LngLatBounds(),
    );
    map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 600 });
  }, [hubs]);

  useEffect(() => {
    if (!mapRef.current || hubs.length === 0 || initialFittedRef.current) return;
    initialFittedRef.current = true;
    const timer = setTimeout(() => {
      fitAll();
    }, 300);
    return () => clearTimeout(timer);
  }, [hubs, fitAll]);

  return (
    <PageContainer
      title="Giám sát GPS"
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void stream.reload()}>
            Tải lại
          </Button>
        </Space>
      }
    >
      <Flex vertical gap={16}>
        {selected?.tripId ? (
          <TripLiveMap
            tripId={selected.tripId}
            tripNumber={selected.tripNumber ?? undefined}
            routeFromCurrentPosition
            title={`Định vị xe → Kho đích · ${
              selected.vehicle?.plateNumber ?? selected.tripNumber
            }`}
            height={460}
            onClose={() => {
              setSelectedTripId(null);
              setTimeout(() => mapRef.current?.resize(), 50);
            }}
          />
        ) : (
          <Card
            size="small"
            style={
              isFleetFullscreen
                ? {
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 1050,
                    width: '100vw',
                    height: '100vh',
                    borderRadius: 0,
                    margin: 0,
                  }
                : { width: '100%' }
            }
            styles={{ body: { padding: 0 } }}
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: isFleetFullscreen ? '100vh' : 460,
              }}
            >
              <div
                ref={containerRef}
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: isFleetFullscreen ? 0 : 6,
                  overflow: 'hidden',
                }}
              />
              <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 5 }}>
                <Button
                  size="small"
                  icon={isFleetFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
                  onClick={toggleFleetFullscreen}
                  style={{
                    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    backgroundColor: '#fff',
                  }}
                >
                  {isFleetFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                </Button>
              </div>
            </div>
            <Flex
              align="center"
              justify="space-between"
              wrap="wrap"
              gap={8}
              style={{
                background: '#fafafa',
                borderTop: '1px solid #f0f0f0',
                padding: '6px 12px',
                fontSize: 12,
              }}
            >
              <Flex align="center" gap={14} wrap="wrap">
                <Flex align="center" gap={5}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: GPS_MARKER_COLORS.MOVING }} />
                  <span style={{ color: '#595959' }}>Di chuyển ({counts.MOVING})</span>
                </Flex>
                <Flex align="center" gap={5}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: GPS_MARKER_COLORS.STOPPED }} />
                  <span style={{ color: '#595959' }}>Đang dừng ({counts.STOPPED})</span>
                </Flex>
                <Flex align="center" gap={5}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: GPS_MARKER_COLORS.SIGNAL_LOST }} />
                  <span style={{ color: '#595959' }}>Mất tín hiệu ({counts.SIGNAL_LOST})</span>
                </Flex>
                <Flex align="center" gap={5}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: GPS_MARKER_COLORS.HUB }} />
                  <span style={{ color: '#595959' }}>Kho / Hub ({hubs.length})</span>
                </Flex>
              </Flex>
              <Flex align="center" gap={12}>
                <span style={{ color: stream.connected ? '#52c41a' : '#8c8c8c' }}>
                  {stream.connected ? '● Trực tuyến' : '○ Đang kết nối lại'}
                </span>
              </Flex>
            </Flex>
          </Card>
        )}

        <Card variant="borderless">
          <Row gutter={[16, 16]}>
            <Col xs={12} sm={6}>
              <div style={{ textAlign: 'center', position: 'relative' }}>
                <Typography.Text type="secondary">Tổng số xe</Typography.Text>
                <div style={{ fontSize: 24, fontWeight: 600, marginTop: 4 }}>
                  {counts.ALL}
                </div>
                <em
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    width: 1,
                    height: 48,
                    backgroundColor: '#f0f0f0',
                  }}
                />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div style={{ textAlign: 'center', position: 'relative' }}>
                <Typography.Text type="secondary">Đang di chuyển</Typography.Text>
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 600,
                    color: '#1677ff',
                    marginTop: 4,
                  }}
                >
                  {counts.MOVING}
                </div>
                <em
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    width: 1,
                    height: 48,
                    backgroundColor: '#f0f0f0',
                  }}
                />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div style={{ textAlign: 'center', position: 'relative' }}>
                <Typography.Text type="secondary">Đang dừng</Typography.Text>
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 600,
                    color: '#52c41a',
                    marginTop: 4,
                  }}
                >
                  {counts.STOPPED}
                </div>
                <em
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    width: 1,
                    height: 48,
                    backgroundColor: '#f0f0f0',
                  }}
                />
              </div>
            </Col>
            <Col xs={12} sm={6}>
              <div style={{ textAlign: 'center' }}>
                <Typography.Text type="secondary">
                  Mất tín hiệu / Chưa vị trí
                </Typography.Text>
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 600,
                    color: '#faad14',
                    marginTop: 4,
                  }}
                >
                  {counts.SIGNAL_LOST + counts.NO_POSITION}
                </div>
              </div>
            </Col>
          </Row>
        </Card>

        <Card
          variant="borderless"
          styles={{ body: { padding: '0 24px 24px' } }}
          title={
            <Flex gap={10} align="center">
              <Typography.Text strong style={{ fontSize: 14 }}>
                Danh sách xe:
              </Typography.Text>
              <Select
                value={stateFilter}
                onChange={(val) => setStateFilter(val)}
                style={{ minWidth: 180, fontWeight: 400 }}
                options={[
                  { label: `Tất cả (${counts.ALL})`, value: 'ALL' },
                  { label: `Di chuyển (${counts.MOVING})`, value: 'MOVING' },
                  { label: `Đang dừng (${counts.STOPPED})`, value: 'STOPPED' },
                  {
                    label: `Mất tín hiệu (${counts.SIGNAL_LOST})`,
                    value: 'SIGNAL_LOST',
                  },
                  {
                    label: `Chưa có vị trí (${counts.NO_POSITION})`,
                    value: 'NO_POSITION',
                  },
                ]}
              />
            </Flex>
          }
          extra={
            <Flex gap={12} align="center" wrap>
              <Input.Search
                allowClear
                style={{ width: 280, maxWidth: '100%' }}
                placeholder="Tìm biển số, mã chuyến hoặc tài xế"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Button size="middle" icon={<AimOutlined />} onClick={fitAll}>
                Xem tất cả
              </Button>
            </Flex>
          }
        >
          {stream.error ? (
            <Alert
              type="warning"
              showIcon
              message={stream.error}
              style={{ marginBottom: 12 }}
            />
          ) : null}
          <List
            size="large"
            itemLayout="horizontal"
            rowKey={(item) => item.tripId ?? item.vehicle?.id ?? ''}
            loading={stream.loading}
            dataSource={filtered}
            pagination={{
              current: listPage,
              pageSize: listPageSize,
              total: filtered.length,
              showSizeChanger: true,
              showQuickJumper: true,
              onChange: (page, pageSize) => {
                setListPage(page);
                setListPageSize(pageSize);
              },
            }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Không có xe nào khớp bộ lọc."
                />
              ),
            }}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <Button
                    key="locate"
                    type="link"
                    icon={<AimOutlined />}
                    disabled={!item.position}
                    onClick={(event) => {
                      event.stopPropagation();
                      focusTrip(item);
                    }}
                  >
                    Định vị
                  </Button>,
                ]}
                onClick={() => {
                  if (item.tripId) focusTrip(item);
                }}
                style={{
                  cursor: 'pointer',
                  background:
                    selectedTripId && selectedTripId === item.tripId ? '#f0f5ff' : undefined,
                }}
              >
                <List.Item.Meta
                  avatar={
                    <Avatar
                      shape="square"
                      size="large"
                      style={{ backgroundColor: GPS_MARKER_COLORS[item.state] }}
                      icon={<TruckOutlined />}
                    />
                  }
                  title={
                    <Space size={8} wrap>
                      <Typography.Text strong style={{ fontSize: 15 }}>
                        {item.vehicle?.plateNumber ?? 'Chưa gán xe'}
                      </Typography.Text>
                      <Tag color={FLEET_STATE_COLOR[item.state]}>
                        {FLEET_STATE_LABEL[item.state]}
                      </Tag>
                    </Space>
                  }
                  description={
                    <Typography.Text type="secondary">
                      {item.tripNumber} · {item.driver?.fullName ?? 'Chưa gán tài xế'}
                    </Typography.Text>
                  }
                />
                <Flex gap={36} wrap align="center" style={{ minWidth: 340 }}>
                  <div style={{ minWidth: 140 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Hành trình
                    </Typography.Text>
                    <div>
                      <Typography.Text ellipsis style={{ maxWidth: 200 }}>
                        {item.originHub && item.destinationHub
                          ? `${item.route ? `${item.route.code} · ` : ''}${item.originHub.name} → ${item.destinationHub.name}`
                          : item.currentHub
                            ? `Đang ở kho ${item.currentHub.name}`
                            : 'Chưa có chuyến đang hoạt động'}
                      </Typography.Text>
                    </div>
                  </div>
                  <div style={{ minWidth: 80 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Nguồn xe
                    </Typography.Text>
                    <div>
                      <Typography.Text>
                        {item.vehicle
                          ? item.vehicle.ownership === 'EXTERNAL'
                            ? 'Xe ngoài'
                            : 'Xe công ty'
                          : '—'}
                      </Typography.Text>
                    </div>
                  </div>
                  <div style={{ minWidth: 140 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Vị trí cuối
                    </Typography.Text>
                    <div>
                      <Typography.Text>
                        {item.position
                          ? formatTime(item.position.recordedAt)
                          : 'Chưa có vị trí'}
                      </Typography.Text>
                    </div>
                  </div>
                  <div style={{ minWidth: 140 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Tín hiệu cuối
                    </Typography.Text>
                    <div>
                      <Typography.Text type={item.position ? undefined : 'secondary'}>
                        {item.position
                          ? formatTime(
                              item.position.lastContactAt ?? item.lastContactAt,
                            )
                          : 'Chưa nhận tín hiệu'}
                      </Typography.Text>
                    </div>
                  </div>
                </Flex>
              </List.Item>
            )}
          />
        </Card>
      </Flex>
    </PageContainer>
  );
};

export default GpsMonitorPage;
