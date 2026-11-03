import {
  AimOutlined,
  CloseOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Button, Card, Flex, Tag, Tooltip } from 'antd';
import type { Feature, LineString } from 'geojson';
import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type StyleSpecification,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

setWorkerUrl('/maplibre-gl-worker.mjs');

import {
  createHubPinSvg,
  createTruckSvg,
  injectGpsMarkerStyles,
  normalizeHeading,
} from '@/pages/gps/monitor/gpsMapMarkers';
import type { TripRouteStop } from '@/services/ankhanh/api';
import { useTripPositionRoute } from '../hooks/useTripPositionRoute';
import { useTripPositionStream } from '../hooks/useTripPositionStream';
import { useTripRoutePlan } from '../hooks/useTripRoutePlan';
import { useTripTrack } from '../hooks/useTripTrack';

type Props = {
  tripId: string;
  tripNumber?: string;
  /** Trip plan version: a new plan reloads the route, a new GPS fix never does. */
  planVersion?: number | null;
  /** Draws the road from the latest GPS fix to the trip destination instead of the planned leg. */
  routeFromCurrentPosition?: boolean;
  enabled?: boolean;
  height?: number;
  title?: string;
  onClose?: () => void;
};

/** Free OSM raster tiles: no API key, no extra service to run. */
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
const PLANNED_SOURCE_ID = 'trip-planned-route';
const PLANNED_LAYER_ID = 'trip-planned-route-line';
const PLANNED_COLOR = '#1677ff';
const VEHICLE_COLOR = '#1677ff';
const VEHICLE_LOST_COLOR = '#faad14';

const HUB_COLOR = {
  origin: '#722ed1',
  stop: '#13c2c2',
  destination: '#722ed1',
} as const;
type HubKind = keyof typeof HUB_COLOR;
const HUB_KIND_LABEL: Record<HubKind, string> = {
  origin: 'Kho xuất phát',
  stop: 'Kho trung gian',
  destination: 'Kho đích',
};

type LegendShape = 'line' | 'dot' | 'dash';
const LEGEND_ITEMS: Array<{
  label: string;
  color: string;
  shape: LegendShape;
}> = [
  { label: 'Đường dự kiến', color: PLANNED_COLOR, shape: 'line' },
  { label: 'Xe', color: VEHICLE_COLOR, shape: 'dot' },
  { label: 'Kho xuất phát / Kho đích', color: '#722ed1', shape: 'dot' },
  { label: HUB_KIND_LABEL.stop, color: HUB_COLOR.stop, shape: 'dot' },
];

const numberFormat = (value: number | null, unit: string, digits = 1) =>
  value === null ? '—' : `${value.toFixed(digits)} ${unit}`;

const lineFeature = (coordinates: [number, number][]): Feature<LineString> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates },
});

const TRUCK_NORTH_SVG = `
<svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M12 2L14.5 5.5H9.5L12 2Z" fill="#ffffff" fill-opacity="0.9"/>
  <path d="M7 6C7 4.89543 7.89543 4 9 4H15C16.1046 4 17 4.89543 17 6V9H7V6Z" fill="#ffffff"/>
  <path d="M8.5 6.5C8.5 5.94772 8.94772 5.5 9.5 5.5H14.5C15.0523 5.5 15.5 5.94772 15.5 6.5V8H8.5V6.5Z" fill="currentColor" fill-opacity="0.32"/>
  <rect x="5.5" y="6" width="1.5" height="3" rx="0.75" fill="#ffffff"/>
  <rect x="17" y="6" width="1.5" height="3" rx="0.75" fill="#ffffff"/>
  <rect x="6.5" y="10" width="11" height="12" rx="1.5" fill="#ffffff"/>
  <line x1="8.5" y1="13" x2="15.5" y2="13" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.35"/>
  <line x1="8.5" y1="16" x2="15.5" y2="16" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.35"/>
  <line x1="8.5" y1="19" x2="15.5" y2="19" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.35"/>
</svg>
`;

/** Hub marker: MapPin purple warehouse icon identical to GPS monitor */
const hubElement = (stop: TripRouteStop, kind: HubKind) => {
  injectGpsMarkerStyles();

  const element = document.createElement('div');
  element.className = 'map-marker-root hub-marker-root';

  const pinColor = HUB_COLOR[kind];
  const iconEl = document.createElement('div');
  iconEl.className = 'hub-pin-icon';
  iconEl.style.transition = 'transform 0.2s ease';
  iconEl.style.lineHeight = '0';
  iconEl.innerHTML = createHubPinSvg(pinColor);

  const labelEl = document.createElement('span');
  labelEl.className = 'map-marker-label hub-marker-label';
  labelEl.textContent = stop.name;
  Object.assign(labelEl.style, {
    marginTop: '2px',
    padding: '1px 6px',
    borderRadius: '4px',
    background: 'rgba(255, 255, 255, 0.95)',
    color: pinColor === '#722ed1' ? '#391085' : '#262626',
    fontSize: '11px',
    fontWeight: '600',
    border: `1px solid ${pinColor}4d`,
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.2)',
  });

  element.appendChild(iconEl);
  element.appendChild(labelEl);
  element.title = `${HUB_KIND_LABEL[kind]} · ${stop.name} (${stop.code})`;
  return element;
};

const hubKindAt = (index: number, lastIndex: number): HubKind => {
  if (index === 0) return 'origin';
  return index === lastIndex ? 'destination' : 'stop';
};

const LegendSwatch = ({
  color,
  shape,
}: {
  color: string;
  shape: LegendShape;
}) => {
  if (shape === 'dot') {
    return (
      <span
        style={{
          width: 12,
          height: 12,
          boxSizing: 'border-box',
          border: '2px solid #fff',
          borderRadius: '50%',
          boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35)',
          background: color,
        }}
      />
    );
  }
  return (
    <span
      style={{
        width: 26,
        height: 3,
        borderRadius: 2,
        background:
          shape === 'dash'
            ? `repeating-linear-gradient(90deg, ${color} 0 6px, transparent 6px 10px)`
            : color,
      }}
    />
  );
};

/**
 * Live trip map: the planned road route, the path the truck already drove, the hubs of the leg and
 * the newest vehicle fix.
 *
 * The map is created once and every layer is updated in place: `setData` for the two lines and
 * `setLngLat` for the markers, so incoming fixes never remount the map. The planned route is
 * loaded once per trip and plan version — a GPS fix only moves the vehicle marker.
 *
 * A trip without route geometry shows the Backend reason instead of a line: no straight line and
 * no invented coordinate is ever drawn. A vehicle that stopped reporting keeps its last known
 * position, and its fix time stays visible.
 */
export const TripLiveMap = ({
  tripId,
  tripNumber,
  planVersion,
  routeFromCurrentPosition = false,
  enabled = true,
  height = 320,
  title,
  onClose,
}: Props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const vehicleMarkerRef = useRef<Marker | null>(null);
  const hubMarkersRef = useRef<Marker[]>([]);
  const followRef = useRef(true);
  const fittedKeyRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [follow, setFollow] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stream = useTripPositionStream(tripId, enabled);
  const planQuery = useTripRoutePlan(tripId, planVersion, enabled);
  const positionRouteQuery = useTripPositionRoute(
    tripId,
    stream.position,
    enabled && routeFromCurrentPosition,
  );
  const track = useTripTrack(tripId, stream.position, enabled);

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

  const plan =
    planQuery.status?.state === 'READY' ? planQuery.status.plan : null;
  const plannedCoordinates = useMemo(
    () => plan?.geometry?.coordinates ?? [],
    [plan],
  );
  const positionRouteCoordinates = useMemo(
    () =>
      positionRouteQuery.status?.state === 'READY'
        ? (positionRouteQuery.status.route.geometry?.coordinates ?? [])
        : [],
    [positionRouteQuery.status],
  );
  const displayedRouteCoordinates = routeFromCurrentPosition
    ? positionRouteCoordinates
    : plannedCoordinates;
  const stops = useMemo(
    () =>
      [...(plan?.stops ?? [])].sort(
        (left, right) => left.sequence - right.sequence,
      ),
    [plan],
  );
  const trackCoordinates = useMemo(
    () =>
      track.points.map((point): [number, number] => [
        point.longitude,
        point.latitude,
      ]),
    [track.points],
  );

  useEffect(() => {
    followRef.current = follow;
  }, [follow]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 11,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    // A manual pan stops following until the operator asks for it again.
    map.on('dragstart', () => setFollow(false));

    const updateZoomCompact = () => {
      if (!containerRef.current) return;
      containerRef.current.classList.toggle('map-compact-labels', map.getZoom() < 9.5);
    };
    map.on('zoom', updateZoomCompact);
    updateZoomCompact();

    map.on('load', () => {
      map.addSource(PLANNED_SOURCE_ID, {
        type: 'geojson',
        data: lineFeature([]),
      });
      map.addLayer({
        id: PLANNED_LAYER_ID,
        type: 'line',
        source: PLANNED_SOURCE_ID,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': PLANNED_COLOR,
          'line-width': 4,
          'line-opacity': 0.85,
        },
      });
      setReady(true);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      vehicleMarkerRef.current = null;
      hubMarkersRef.current = [];
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const marker of hubMarkersRef.current) marker.remove();
    hubMarkersRef.current = stops.map((stop, index) =>
      new Marker({
        element: hubElement(stop, hubKindAt(index, stops.length - 1)),
        anchor: 'bottom',
      })
        .setLngLat([stop.longitude, stop.latitude])
        .addTo(map),
    );
  }, [ready, stops]);

  useEffect(() => {
    if (!ready) return;
    const source = mapRef.current?.getSource(PLANNED_SOURCE_ID) as
      | GeoJSONSource
      | undefined;
    if (source) void source.setData(lineFeature(displayedRouteCoordinates));
  }, [displayedRouteCoordinates, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!stream.position) {
      vehicleMarkerRef.current?.remove();
      vehicleMarkerRef.current = null;
      return;
    }
    const lngLat: [number, number] = [
      stream.position.longitude,
      stream.position.latitude,
    ];
    const color = stream.signalLost ? VEHICLE_LOST_COLOR : VEHICLE_COLOR;
    const heading = normalizeHeading(stream.position.headingDeg);

    if (!vehicleMarkerRef.current) {
      const element = document.createElement('div');
      element.className = 'trip-truck-marker';
      Object.assign(element.style, {
        width: '34px',
        height: '26px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        lineHeight: '0',
        transition: 'transform 0.2s ease, filter 0.3s ease',
      });
      element.innerHTML = createTruckSvg(color);
      if (stream.signalLost) {
        element.style.filter = 'grayscale(0.65) opacity(0.85)';
      }

      element.title = stream.signalLost
        ? 'Xe đang mất tín hiệu — vị trí cuối cùng đã nhận'
        : 'Vị trí mới nhất của xe';

      vehicleMarkerRef.current = new Marker({ element, anchor: 'center' })
        .setLngLat(lngLat)
        .addTo(map);
      return;
    }
    // The last known position is kept as it is: only a genuinely new fix moves the marker.
    vehicleMarkerRef.current.setLngLat(lngLat);
    const element = vehicleMarkerRef.current.getElement();
    element.innerHTML = createTruckSvg(color);
    element.style.filter = stream.signalLost
      ? 'grayscale(0.65) opacity(0.85)'
      : 'none';
    if (followRef.current && ready) map.panTo(lngLat, { duration: 600 });
  }, [ready, stream.position, stream.signalLost]);

  // One automatic view per trip and plan: later fixes only pan while following.
  const fitKey = `${tripId}|${plan?.planVersion ?? 'none'}|${routeFromCurrentPosition ? 'gps' : 'planned'}`;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || fittedKeyRef.current === fitKey) return;
    if (routeFromCurrentPosition && !positionRouteCoordinates.length) return;
    const points: [number, number][] = routeFromCurrentPosition
      ? positionRouteCoordinates
      : [
          ...plannedCoordinates,
          ...stops.map((stop): [number, number] => [stop.longitude, stop.latitude]),
          ...trackCoordinates,
          ...(stream.position
            ? ([[stream.position.longitude, stream.position.latitude]] as [
                number,
                number,
              ][])
            : []),
        ];
    const first = points[0];
    if (!first) return;
    fittedKeyRef.current = fitKey;
    if (points.length === 1) {
      map.jumpTo({ center: first, zoom: 13 });
      return;
    }
    map.fitBounds(
      points.reduce(
        (bounds, point) => bounds.extend(point),
        new LngLatBounds(),
      ),
      { padding: 60, maxZoom: 15, duration: 0 },
    );
  }, [
    fitKey,
    plannedCoordinates,
    positionRouteCoordinates,
    ready,
    routeFromCurrentPosition,
    stops,
    stream.position,
    trackCoordinates,
  ]);

  const lastFix = stream.position
    ? new Date(stream.position.recordedAt).toLocaleString('vi-VN')
    : null;
  const routeWarning = routeFromCurrentPosition
    ? !stream.position
      ? 'Chưa nhận vị trí GPS từ xe.'
      : positionRouteQuery.status?.state === 'EMPTY'
        ? positionRouteQuery.status.message
        : null
    : planQuery.status?.state === 'EMPTY'
      ? planQuery.status.message
      : null;
  const retryRoute = routeFromCurrentPosition
    ? positionRouteQuery.reload
    : planQuery.reload;

  return (
    <Card
      size="small"
      title={title ?? `Vị trí trực tiếp${tripNumber ? ` · ${tripNumber}` : ''}`}
      style={
        isFullscreen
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
          : undefined
      }
      extra={
        <Flex gap={8} align="center">
          <Tag color={stream.signalLost ? 'orange' : 'green'}>
            {stream.signalLost ? 'Mất tín hiệu' : 'Đang nhận GPS'}
          </Tag>
          <Tag color={stream.connected ? 'blue' : 'default'}></Tag>
          <Button
            size="small"
            icon={<AimOutlined />}
            disabled={!stream.position || follow}
            onClick={() => {
              setFollow(true);
              if (stream.position) {
                mapRef.current?.panTo(
                  [stream.position.longitude, stream.position.latitude],
                  { duration: 600 },
                );
              }
            }}
          >
            Theo xe
          </Button>
          <Button
            size="small"
            icon={isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          </Button>
          {onClose ? (
            <Button
              size="small"
              icon={<CloseOutlined />}
              onClick={onClose}
            >
              Đóng
            </Button>
          ) : null}
        </Flex>
      }
    >
      <Flex gap={8} vertical>
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: isFullscreen ? 'calc(100vh - 110px)' : height,
            borderRadius: 6,
            overflow: 'hidden',
          }}
        >
          <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

          {/* Warning overlay icon on map with hover tooltip */}
          {routeWarning ? (
            <div
              style={{
                position: 'absolute',
                top: 10,
                left: 10,
                zIndex: 5,
              }}
            >
              <Tooltip
                title={
                  <div>
                    <div>{routeWarning}</div>
                    {retryRoute ? (
                      <div style={{ marginTop: 4, textAlign: 'right' }}>
                        <a
                          onClick={retryRoute}
                          style={{
                            color: '#4096ff',
                            textDecoration: 'underline',
                            cursor: 'pointer',
                          }}
                        >
                          Thử lại
                        </a>
                      </div>
                    ) : null}
                  </div>
                }
                placement="bottomLeft"
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    backgroundColor: '#fff',
                    border: '1px solid #ffd591',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'transform 0.2s',
                  }}
                >
                  <WarningOutlined style={{ color: '#fa8c16', fontSize: 16 }} />
                </div>
              </Tooltip>
            </div>
          ) : null}
        </div>

        {/* Compact Bar: Legend (Left) & Telemetry Stats (Right) */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px 16px',
            padding: '6px 12px',
            background: '#fafafa',
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {/* Legend Items */}
          <Flex gap={12} wrap align="center">
            {LEGEND_ITEMS.map((item) => (
              <Flex key={item.label} gap={5} align="center">
                <LegendSwatch color={item.color} shape={item.shape} />
                <span style={{ color: '#595959', fontSize: 12 }}>
                  {routeFromCurrentPosition && item.label === 'Đường dự kiến'
                    ? 'Từ vị trí xe đến kho đích'
                    : item.label}
                </span>
              </Flex>
            ))}
          </Flex>

          {/* Telemetry Stats */}
          {stream.position ? (
            <Flex
              gap={10}
              wrap
              align="center"
              style={{ color: '#595959', fontSize: 12 }}
            >
              <span>
                Tọa độ:{' '}
                <strong style={{ color: '#262626' }}>
                  {stream.position.latitude.toFixed(4)},{' '}
                  {stream.position.longitude.toFixed(4)}
                </strong>
              </span>
              <span>•</span>
              <span>
                Sai số:{' '}
                <strong style={{ color: '#262626' }}>
                  {numberFormat(stream.position.accuracyM, 'm', 0)}
                </strong>
              </span>
              <span>•</span>
              <span>
                Tốc độ:{' '}
                <strong style={{ color: '#262626' }}>
                  {numberFormat(stream.position.speedKph, 'km/h')}
                </strong>
              </span>
              <span>•</span>
              <span>
                Cập nhật:{' '}
                <strong style={{ color: '#262626' }}>{lastFix ?? '—'}</strong>
              </span>
              <span>•</span>
              <span>
                Điểm:{' '}
                <strong style={{ color: '#262626' }}>
                  {track.points.length}
                </strong>
              </span>
            </Flex>
          ) : (
            <span style={{ color: '#8c8c8c', fontSize: 12 }}>
              Chưa nhận tín hiệu GPS từ xe
            </span>
          )}
        </div>
      </Flex>
    </Card>
  );
};
