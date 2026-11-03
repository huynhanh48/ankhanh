import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { TripRoutePlan, TripRouteStop } from '@/services/ankhanh/api';

const api = vi.hoisted(() => ({
  loadTripRoutePreview: vi.fn(),
  getTripRoutePreview: vi.fn(),
  loadTripRoutePlan: vi.fn(),
  getTripRoutePlan: vi.fn(),
}));

vi.mock('@/services/ankhanh/api', () => api);

type FakeData = { geometry: { coordinates: unknown[] } };

/**
 * Stand-in for maplibre-gl: the real map needs WebGL and network tiles, the preview only needs
 * props, so the fakes record what the component would have drawn.
 */
const mapMock = vi.hoisted(() => {
  const state = {
    maps: [] as FakeMap[],
    sourceData: [] as Array<{ type: 'line' | 'empty'; coordinates: unknown[] }>,
    layerIds: [] as string[],
    markers: [] as Array<{
      title: string;
      color: string;
      lngLat: [number, number];
    }>,
  };

  class FakeMap {
    private handlers = new Map<string, Array<() => void>>();
    private sources = new Map<string, { setData: (data: FakeData) => void }>();

    constructor() {
      state.maps.push(this);
    }

    on(event: string, handler: () => void) {
      const list = this.handlers.get(event) ?? [];
      list.push(handler);
      this.handlers.set(event, list);
      return this;
    }

    addSource(id: string, source: { data: FakeData }) {
      this.sources.set(id, {
        setData: (data: FakeData) => {
          state.sourceData.push({
            type: data.geometry.coordinates.length ? 'line' : 'empty',
            coordinates: data.geometry.coordinates,
          });
        },
      });
      void source;
    }

    addLayer(layer: { id: string }) {
      state.layerIds.push(layer.id);
    }

    getSource(id: string) {
      return this.sources.get(id);
    }

    fitBounds() {
      return this;
    }

    remove() {
      const index = state.maps.indexOf(this);
      if (index >= 0) state.maps.splice(index, 1);
    }

    /** The real map fires this when the style is ready; the tests decide when. */
    load() {
      for (const handler of this.handlers.get('load') ?? []) handler();
    }
  }

  class FakeMarker {
    private record: { title: string; color: string; lngLat: [number, number] };

    constructor(options: { element: HTMLElement }) {
      this.record = {
        title: options.element.title,
        color: options.element.style.background,
        lngLat: [0, 0],
      };
      state.markers.push(this.record);
    }

    setLngLat(lngLat: [number, number]) {
      this.record.lngLat = lngLat;
      return this;
    }

    addTo() {
      return this;
    }

    remove() {}
  }

  class FakeLngLatBounds {
    extend() {
      return this;
    }
  }

  return { ...state, FakeMap, FakeMarker, FakeLngLatBounds };
});

vi.mock('maplibre-gl', () => ({
  Map: mapMock.FakeMap,
  Marker: mapMock.FakeMarker,
  LngLatBounds: mapMock.FakeLngLatBounds,
}));

// The component only imports the stylesheet for its own map; nothing to load in the test.
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));

import { TripRoutePreview } from './index';

const stop = (sequence: number, code: string, name: string): TripRouteStop => ({
  hubId: `hub-${sequence}`,
  code,
  name,
  sequence,
  latitude: 10.7 + sequence / 100,
  longitude: 106.7 + sequence / 100,
});

const plan: TripRoutePlan = {
  tripId: null,
  planVersion: null,
  provider: 'OSRM',
  cached: false,
  distanceM: 123456,
  durationS: 5400,
  origin: null,
  destination: null,
  // Cố tình sai thứ tự: màn hình phải sắp xếp theo sequence.
  stops: [
    stop(3, 'HUB-C', 'Kho C'),
    stop(1, 'HUB-A', 'Kho A'),
    stop(2, 'HUB-B', 'Kho B'),
  ],
  geometry: {
    type: 'LineString',
    coordinates: [
      [106.7009, 10.7769],
      [105.8342, 21.0278],
    ],
  },
};

const loadMap = async () => {
  await vi.waitFor(() => expect(mapMock.maps.length).toBeGreaterThan(0));
  mapMock.maps[0].load();
};

beforeEach(() => {
  // Clear in place: the fake classes captured these exact arrays.
  mapMock.maps.length = 0;
  mapMock.sourceData.length = 0;
  mapMock.layerIds.length = 0;
  mapMock.markers.length = 0;
  for (const spy of Object.values(api)) spy.mockReset();
});

describe('TripRoutePreview', () => {
  it('shows the Backend reason instead of a route when the status is EMPTY', async () => {
    const screen = await render(
      <TripRoutePreview
        status={{ state: 'EMPTY', message: 'Hub chưa có toạ độ.' }}
        height={120}
      />,
    );

    await expect
      .element(screen.getByText('Hub chưa có toạ độ.'))
      .toMatchTextContent('Hub chưa có toạ độ.');
    expect(screen.container.textContent).not.toContain('km');
    expect(screen.container.textContent).not.toContain('→');
    expect(screen.container.textContent).not.toContain('HUB-A');

    // Không có dữ liệu đường nào được đẩy lên bản đồ.
    await loadMap();
    await vi.waitFor(() =>
      expect(mapMock.sourceData.length).toBeGreaterThan(0),
    );
    expect(mapMock.sourceData.every((entry) => entry.type === 'empty')).toBe(
      true,
    );
    expect(
      mapMock.sourceData.every((entry) => entry.coordinates.length === 0),
    ).toBe(true);
    expect(mapMock.markers).toHaveLength(0);
  });

  it('shows the distance tag and the stops in sequence order when the status is READY', async () => {
    const screen = await render(
      <TripRoutePreview status={{ state: 'READY', plan }} height={120} />,
    );

    await expect
      .element(screen.getByText('123.5 km'))
      .toMatchTextContent('123.5 km');
    await expect
      .element(screen.getByText('90 phút'))
      .toMatchTextContent('90 phút');
    await expect.element(screen.getByText('OSRM')).toMatchTextContent('OSRM');

    await expect
      .element(screen.getByText(/Kho A \(HUB-A\)/))
      .toMatchTextContent(
        '1. Kho A (HUB-A) → 2. Kho B (HUB-B) → 3. Kho C (HUB-C)',
      );

    // Hai điểm của geometry, và một marker cho mỗi stop.
    await loadMap();
    await vi.waitFor(() =>
      expect(mapMock.sourceData.some((entry) => entry.type === 'line')).toBe(
        true,
      ),
    );
    expect(mapMock.sourceData.at(-1)?.coordinates).toEqual(
      plan.geometry?.coordinates,
    );
    await vi.waitFor(() => expect(mapMock.markers).toHaveLength(3));
    expect(mapMock.markers.map((marker) => marker.title)).toEqual([
      'Kho xuất phát · Kho A (HUB-A)',
      'Kho trung gian · Kho B (HUB-B)',
      'Kho đích · Kho C (HUB-C)',
    ]);
  });

  it('renders a skeleton while loading and before any plan exists', async () => {
    const screen = await render(
      <TripRoutePreview status={null} loading height={120} />,
    );

    expect(screen.container.querySelector('.ant-skeleton')).not.toBeNull();
    expect(screen.container.querySelector('.ant-alert')).toBeNull();
    await expect
      .element(screen.getByText('Đường chạy dự kiến'))
      .toMatchTextContent('Đường chạy dự kiến');
    expect(screen.container.textContent).not.toContain('km');
  });

  it('never loads anything by itself: the plan only comes from props', async () => {
    await render(
      <TripRoutePreview status={{ state: 'READY', plan }} height={120} />,
    );
    await loadMap();
    await vi.waitFor(() => expect(mapMock.markers).toHaveLength(3));

    for (const spy of Object.values(api)) expect(spy).not.toHaveBeenCalled();
  });
});
