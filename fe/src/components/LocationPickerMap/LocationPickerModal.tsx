import {
  AimOutlined,
  CheckOutlined,
  EnvironmentOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import { Button, Card, Flex, Modal, Typography } from 'antd';
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  type PlaceDetail,
  reverseGeocodePlace,
} from '@/services/ankhanh/api';
import AddressAutocomplete from './AddressAutocomplete';

export type ConfirmedLocation = {
  latitude: number;
  longitude: number;
  address?: string;
  formattedAddress?: string;
  province?: string;
};

type Props = {
  open: boolean;
  onCancel: () => void;
  onConfirm: (location: ConfirmedLocation) => void;
  initialLocation?: { latitude: number; longitude: number } | null;
  initialAddress?: string;
  anchorCoordinates?: [number, number] | null;
};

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

const normalizeLongitude = (longitude: number) =>
  longitude >= -180 && longitude <= 180
    ? longitude
    : ((((longitude + 180) % 360) + 360) % 360) - 180;

export const LocationPickerModal: React.FC<Props> = ({
  open,
  onCancel,
  onConfirm,
  initialLocation,
  initialAddress,
  anchorCoordinates,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);

  const [currentCoords, setCurrentCoords] = useState<{ latitude: number; longitude: number } | null>(
    initialLocation ?? null,
  );
  const [currentAddress, setCurrentAddress] = useState<string>(initialAddress ?? '');
  const [province, setProvince] = useState<string | undefined>(undefined);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const reverseTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reverseGeocode = useCallback((lat: number, lng: number) => {
    if (reverseTimeout.current) clearTimeout(reverseTimeout.current);
    setReverseLoading(true);

    reverseTimeout.current = setTimeout(async () => {
      try {
        const res = await reverseGeocodePlace(lat, lng);
        if (res.formattedAddress) {
          setCurrentAddress(res.formattedAddress);
          if (res.province) setProvince(res.province);
        }
      } catch {
        // Keep existing address if reverse geocoding fails
      } finally {
        setReverseLoading(false);
      }
    }, 400);
  }, []);

  // Update marker position and reverse geocode when coordinates change
  const setPosition = useCallback(
    (lat: number, lng: number, shouldReverse = true, fly = false) => {
      const normalizedLng = normalizeLongitude(lng);
      setCurrentCoords({ latitude: lat, longitude: normalizedLng });

      const map = mapRef.current;
      if (map) {
        if (!markerRef.current) {
          const marker = new Marker({ draggable: true, color: '#1677ff' })
            .setLngLat([normalizedLng, lat])
            .addTo(map);
          marker.on('dragend', () => {
            const pos = marker.getLngLat();
            setPosition(pos.lat, pos.lng, true, false);
          });
          markerRef.current = marker;
        } else {
          markerRef.current.setLngLat([normalizedLng, lat]);
        }

        if (fly) {
          map.flyTo({ center: [normalizedLng, lat], zoom: 16, essential: true });
        }
      }

      if (shouldReverse) {
        reverseGeocode(lat, normalizedLng);
      }
    },
    [reverseGeocode],
  );

  // Initialize or re-center map when modal opens
  useEffect(() => {
    if (!open) {
      if (mapRef.current) {
        markerRef.current?.remove();
        markerRef.current = null;
        mapRef.current.remove();
        mapRef.current = null;
      }
      return;
    }

    const timer = setTimeout(() => {
      if (!containerRef.current || mapRef.current) return;

      const start = initialLocation ?? null;
      const center = start
        ? [start.longitude, start.latitude]
        : anchorCoordinates ?? DEFAULT_CENTER;

      const map = new MapLibreMap({
        container: containerRef.current,
        style: MAP_STYLE,
        center: center as [number, number],
        zoom: start ? 15 : anchorCoordinates ? 12 : 6,
        attributionControl: { compact: true },
      });

      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

      map.on('click', (event) => {
        setPosition(event.lngLat.lat, event.lngLat.lng, true, false);
      });

      mapRef.current = map;

      if (start) {
        const marker = new Marker({ draggable: true, color: '#1677ff' })
          .setLngLat([start.longitude, start.latitude])
          .addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLngLat();
          setPosition(pos.lat, pos.lng, true, false);
        });
        markerRef.current = marker;
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [open, initialLocation, anchorCoordinates, setPosition]);

  // Handle autocomplete place selection
  const handleSelectPlace = (place: PlaceDetail) => {
    setCurrentAddress(place.formattedAddress);
    if (place.province) setProvince(place.province);
    setPosition(place.latitude, place.longitude, false, true);
  };

  const handleConfirm = () => {
    if (!currentCoords) return;
    onConfirm({
      latitude: currentCoords.latitude,
      longitude: currentCoords.longitude,
      address: currentAddress,
      formattedAddress: currentAddress,
      province,
    });
    onCancel();
  };

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
    setTimeout(() => mapRef.current?.resize(), 150);
  };

  return (
    <Modal
      title={
        <Flex gap={8} align="center">
          <EnvironmentOutlined style={{ color: '#1677ff' }} />
          <span>Tìm kiếm vị trí trên bản đồ</span>
        </Flex>
      }
      open={open}
      onCancel={onCancel}
      width={isFullscreen ? '100vw' : 840}
      style={isFullscreen ? { top: 0, margin: 0, maxWidth: '100vw', paddingBottom: 0 } : undefined}
      styles={{
        body: {
          padding: '16px 24px',
          height: isFullscreen ? 'calc(100vh - 120px)' : 540,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        },
      }}
      destroyOnHidden
      footer={
        <Flex justify="space-between" align="center">
          <div style={{ textAlign: 'left', fontSize: 12, color: '#8c8c8c' }}>
            Bấm vào bản đồ hoặc kéo ghim để tinh chỉnh vị trí chính xác.
          </div>
          <Flex gap={8}>
            <Button onClick={onCancel}>Hủy</Button>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              disabled={!currentCoords}
              onClick={handleConfirm}
            >
              Xác nhận vị trí
            </Button>
          </Flex>
        </Flex>
      }
    >
      {/* Search Input with Autocomplete */}
      <AddressAutocomplete
        placeholder="Tìm kiếm địa chỉ, đường phố, địa danh..."
        onSelectPlace={handleSelectPlace}
      />

      {/* Interactive Map */}
      <div
        style={{
          flex: 1,
          position: 'relative',
          borderRadius: 6,
          overflow: 'hidden',
          border: '1px solid #d9d9d9',
        }}
      >
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

        {/* Top-left Fullscreen Toggle */}
        <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 5 }}>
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
      </div>

      {/* Selected Location Summary Bar */}
      <Card
        size="small"
        style={{ background: '#fafafa', borderColor: '#f0f0f0' }}
        styles={{ body: { padding: '8px 12px' } }}
      >
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Flex gap={6} align="center" style={{ flex: 1, minWidth: 200 }}>
            <AimOutlined style={{ color: '#1677ff' }} />
            <Typography.Text ellipsis style={{ fontSize: 13, color: '#262626' }}>
              {currentAddress || 'Chưa chọn vị trí cụ thể (bấm vào bản đồ để chọn)'}
            </Typography.Text>
            {reverseLoading ? <LoadingOutlined spin style={{ color: '#1677ff' }} /> : null}
          </Flex>
          {currentCoords ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Tọa độ: <strong style={{ color: '#262626' }}>{currentCoords.latitude.toFixed(6)}, {currentCoords.longitude.toFixed(6)}</strong>
            </Typography.Text>
          ) : null}
        </Flex>
      </Card>
    </Modal>
  );
};

export default LocationPickerModal;

