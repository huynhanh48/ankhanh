import {
  DeleteOutlined,
  EnvironmentOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import React, { useEffect, useRef, useState } from 'react';
import AddressAutocomplete from './AddressAutocomplete';
import LocationPickerModal, { type ConfirmedLocation } from './LocationPickerModal';

/** Position picked on the map. The Form keeps numbers; the API receives decimal strings. */
export type MapPosition = { latitude: number; longitude: number };

type LocationPickerMapProps = {
  value?: MapPosition | null;
  onChange?: (value: MapPosition | null) => void;
  /** Map height in pixels. */
  height?: number;
  /** Center coordinates [lng, lat] when anchoring to selected province or ward. */
  anchorCoordinates?: [number, number] | null;
  /** Optional callback when a full address is selected via the search modal. */
  onAddressResolved?: (address: string, province?: string) => void;
  currentAddress?: string;
};

/** Free OSM raster tiles: no API key, no extra service to run (same style as TripLiveMap). */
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

/** Viewport centre used only before a hub has coordinates. It is never written back as a value. */
const DEFAULT_CENTER: [number, number] = [106.7009, 10.7769];
const DEFAULT_ZOOM = 6;
const PICKED_ZOOM = 15;

/** Decimal degrees with seven fraction digits, the format the Backend DTO accepts. */
export const formatCoordinate = (value: number): string => value.toFixed(7);

/** API payload: both coordinates as strings, or both null when the hub has no position. */
export const toCoordinatePayload = (position?: MapPosition | null) => ({
  latitude: position ? formatCoordinate(position.latitude) : null,
  longitude: position ? formatCoordinate(position.longitude) : null,
});

/** Vietnamese message for the Form.Item rule, or null when the value can be submitted. */
export const validateMapPosition = (
  position?: MapPosition | null,
): string | null => {
  if (!position || (position.latitude == null && position.longitude == null))
    return null;
  if (
    !Number.isFinite(position.latitude) ||
    !Number.isFinite(position.longitude)
  ) {
    return 'Cần có đủ cả vĩ độ và kinh độ, hoặc xóa vị trí.';
  }
  if (position.latitude < -90 || position.latitude > 90) {
    return 'Vĩ độ phải nằm trong khoảng -90 đến 90.';
  }
  if (position.longitude < -180 || position.longitude > 180) {
    return 'Kinh độ phải nằm trong khoảng -180 đến 180.';
  }
  return null;
};

/** Panning can cross the antimeridian; keep longitudes inside -180..180. */
const normalizeLongitude = (longitude: number) =>
  longitude >= -180 && longitude <= 180
    ? longitude
    : ((((longitude + 180) % 360) + 360) % 360) - 180;

/**
 * Map picker for a hub position: click to place the pin, drag the pin to adjust, or search.
 */
const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  value,
  onChange,
  height = 320,
  anchorCoordinates,
  onAddressResolved,
  currentAddress,
}) => {
  const [open, setOpen] = useState(() => Boolean(value));
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const latestRef = useRef({ value, onChange });

  useEffect(() => {
    latestRef.current = { value, onChange };
  }, [value, onChange]);

  useEffect(() => {
    if (!open || !containerRef.current || mapRef.current) return;
    const start = latestRef.current.value ?? null;
    const center = start
      ? [start.longitude, start.latitude]
      : anchorCoordinates ?? DEFAULT_CENTER;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE,
      center: center as [number, number],
      zoom: start ? PICKED_ZOOM : anchorCoordinates ? 12 : DEFAULT_ZOOM,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.on('click', (event) => {
      latestRef.current.onChange?.({
        latitude: event.lngLat.lat,
        longitude: normalizeLongitude(event.lngLat.lng),
      });
    });
    mapRef.current = map;
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, [open, anchorCoordinates]);

  // When anchorCoordinates changes (user selects province/ward), fly map if not pinned
  useEffect(() => {
    if (!mapRef.current || !anchorCoordinates || value) return;
    mapRef.current.flyTo({
      center: anchorCoordinates,
      zoom: 12,
      essential: true,
    });
  }, [anchorCoordinates, value]);

  // The Form value drives the pin, including when the position is cleared.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const position = value ?? null;
    if (!position) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const lngLat: [number, number] = [position.longitude, position.latitude];
    if (markerRef.current) {
      markerRef.current.setLngLat(lngLat);
      return;
    }
    const marker = new Marker({ draggable: true, color: '#1677ff' })
      .setLngLat(lngLat)
      .addTo(map);
    marker.on('dragend', () => {
      const moved = marker.getLngLat();
      latestRef.current.onChange?.({
        latitude: moved.lat,
        longitude: normalizeLongitude(moved.lng),
      });
    });
    markerRef.current = marker;
  }, [open, value]);

  const handleLocationConfirmed = (loc: ConfirmedLocation) => {
    onChange?.({ latitude: loc.latitude, longitude: loc.longitude });
    if (loc.address) {
      onAddressResolved?.(loc.address, loc.province);
    }
    setOpen(true);
    if (mapRef.current) {
      mapRef.current.flyTo({
        center: [loc.longitude, loc.latitude],
        zoom: PICKED_ZOOM,
        essential: true,
      });
    }
  };

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
    setTimeout(() => mapRef.current?.resize(), 150);
  };

  return (
    <Flex vertical gap={8}>
      <Flex align="center" gap={8} wrap justify="space-between">
        <Flex align="center" gap={8} wrap>
          <Button
            icon={<EnvironmentOutlined />}
            onClick={() => setOpen((current) => !current)}
          >
            {open ? 'Ẩn bản đồ' : 'Xem bản đồ'}
          </Button>

          <Button
            type="dashed"
            icon={<SearchOutlined />}
            onClick={() => setSearchModalOpen(true)}
          >
            Tìm trên bản đồ
          </Button>

          {value ? (
            <Typography.Text>
              Vĩ độ {formatCoordinate(value.latitude)} · Kinh độ{' '}
              {formatCoordinate(value.longitude)}
            </Typography.Text>
          ) : (
            <Typography.Text type="secondary">Chưa chọn vị trí.</Typography.Text>
          )}

          {value ? (
            <Button
              danger
              type="text"
              size="small"
              icon={<DeleteOutlined />}
              onClick={() => onChange?.(null)}
            >
              Xóa vị trí
            </Button>
          ) : null}
        </Flex>
      </Flex>

      {open ? (
        <div
          style={
            isFullscreen
              ? {
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 9999,
                  backgroundColor: '#fff',
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }
              : { position: 'relative' }
          }
        >
          <div
            ref={containerRef}
            style={{
              height: isFullscreen ? 'calc(100vh - 80px)' : height,
              borderRadius: 6,
              overflow: 'hidden',
              border: '1px solid #d9d9d9',
            }}
          />

          {/* Fullscreen button on map */}
          <div style={{ position: 'absolute', top: isFullscreen ? 26 : 10, left: isFullscreen ? 26 : 10, zIndex: 5 }}>
            <Button
              size="small"
              icon={isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              onClick={toggleFullscreen}
              style={{
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                backgroundColor: '#fff',
              }}
            >
              {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            </Button>
          </div>

          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Bấm vào bản đồ để đặt vị trí, kéo ghim để chỉnh lại, hoặc bấm "Tìm trên bản đồ" để gõ địa chỉ.
          </Typography.Text>
        </div>
      ) : null}

      {/* Modal Tìm kiếm địa điểm với Autocomplete và Interactive Map */}
      <LocationPickerModal
        open={searchModalOpen}
        onCancel={() => setSearchModalOpen(false)}
        onConfirm={handleLocationConfirmed}
        initialLocation={value}
        initialAddress={currentAddress}
        anchorCoordinates={anchorCoordinates}
      />
    </Flex>
  );
};

export default LocationPickerMap;
export { LocationPickerModal, AddressAutocomplete };
