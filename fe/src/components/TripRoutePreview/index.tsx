import { WarningOutlined } from '@ant-design/icons';
import { Card, Flex, Skeleton, Tag, Tooltip, Typography } from 'antd';
import type { Feature, LineString } from 'geojson';
import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TripRoutePlan, TripRouteStop } from '@/services/ankhanh/api';

type Props = {
  /** Kết quả loadTripRoutePreview: READY kèm geometry, hoặc EMPTY kèm lý do. */
  status: { state: 'READY'; plan: TripRoutePlan } | { state: 'EMPTY'; message: string } | null;
  loading?: boolean;
  height?: number;
  title?: string;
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
const ROUTE_SOURCE_ID = 'preview-route';
const ROUTE_LAYER_ID = 'preview-route-line';
const ROUTE_COLOR = '#1677ff';
const HUB_COLOR = { origin: '#52c41a', stop: '#13c2c2', destination: '#cf1322' } as const;
type HubKind = keyof typeof HUB_COLOR;
const HUB_LABEL: Record<HubKind, string> = {
  origin: 'Kho xuất phát',
  stop: 'Kho trung gian',
  destination: 'Kho đích',
};

const hubKindAt = (index: number, lastIndex: number): HubKind => {
  if (index === 0) return 'origin';
  return index === lastIndex ? 'destination' : 'stop';
};

const dotElement = (color: string, size: number, title: string) => {
  const element = document.createElement('div');
  Object.assign(element.style, {
    width: `${size}px`,
    height: `${size}px`,
    boxSizing: 'border-box',
    border: '2px solid #fff',
    borderRadius: '50%',
    boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35)',
    background: color,
  });
  element.title = title;
  return element;
};

const lineFeature = (coordinates: [number, number][]): Feature<LineString> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates },
});

/**
 * Road route the operator is about to create, drawn from the Backend GeoJSON.
 *
 * No route is drawn when the Backend says there is none (Hub without coordinates, routing failure):
 * the screen shows that reason instead of inventing a straight line.
 */
export const TripRoutePreview = ({
  status,
  loading = false,
  height = 260,
  title = 'Đường chạy dự kiến',
}: Props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const hubMarkersRef = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const plan = status?.state === 'READY' ? status.plan : null;

  const stops = useMemo(
    () => [...(plan?.stops ?? [])].sort((left, right) => left.sequence - right.sequence),
    [plan],
  );
  const coordinates = useMemo(() => plan?.geometry?.coordinates ?? [], [plan]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 6,
      attributionControl: { compact: true },
    });
    map.on('load', () => {
      map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: lineFeature([]) });
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ROUTE_COLOR, 'line-width': 4, 'line-opacity': 0.85 },
      });
      setReady(true);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      hubMarkersRef.current = [];
      setReady(false);
    };
  }, []);

  // The line is replaced in place: the map is never remounted when the selection changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined;
    source?.setData(lineFeature(coordinates));

    for (const marker of hubMarkersRef.current) marker.remove();
    hubMarkersRef.current = stops.map((stop: TripRouteStop, index) =>
      new Marker({ element: dotElement(HUB_COLOR[hubKindAt(index, stops.length - 1)], 14, `${HUB_LABEL[hubKindAt(index, stops.length - 1)]} · ${stop.name} (${stop.code})`) })
        .setLngLat([stop.longitude, stop.latitude])
        .addTo(map),
    );

    if (coordinates.length) {
      const bounds = coordinates.reduce(
        (acc, point) => acc.extend(point as [number, number]),
        new LngLatBounds(coordinates[0] as [number, number], coordinates[0] as [number, number]),
      );
      map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
    }
  }, [coordinates, ready, stops]);

  const distance = plan?.distanceM ? `${(plan.distanceM / 1000).toFixed(1)} km` : null;
  const duration = plan?.durationS ? `${Math.round(plan.durationS / 60)} phút` : null;

  return (
    <Card
      size="small"
      title={title}
      extra={
        plan ? (
          <Flex gap={6} align="center">
            {distance ? <Tag color="blue">{distance}</Tag> : null}
            {duration ? <Tag>{duration}</Tag> : null}
            <Tag color="default">{plan.provider}</Tag>
          </Flex>
        ) : null
      }
    >
      <Flex vertical gap={8}>
        {loading && !plan ? <Skeleton active paragraph={{ rows: 2 }} /> : null}
        <div
          style={{
            position: 'relative',
            height,
            borderRadius: 6,
            overflow: 'hidden',
          }}
        >
          <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
          {status?.state === 'EMPTY' ? (
            <div
              style={{
                position: 'absolute',
                top: 10,
                left: 10,
                zIndex: 5,
              }}
            >
              <Tooltip title={status.message} placement="bottomLeft">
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
                  }}
                >
                  <WarningOutlined style={{ color: '#fa8c16', fontSize: 16 }} />
                </div>
              </Tooltip>
              <span
                style={{
                  position: 'absolute',
                  width: 1,
                  height: 1,
                  padding: 0,
                  margin: -1,
                  overflow: 'hidden',
                  clip: 'rect(0, 0, 0, 0)',
                  whiteSpace: 'nowrap',
                  border: 0,
                }}
              >
                {status.message}
              </span>
            </div>
          ) : null}
        </div>
        {stops.length ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {stops.map((stop) => `${stop.sequence}. ${stop.name} (${stop.code})`).join(' → ')}
          </Typography.Text>
        ) : null}
      </Flex>
    </Card>
  );
};

export default TripRoutePreview;
