import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type {
  TripRoutePlan,
  TripRoutePlanStatus,
} from '@/services/ankhanh/api';

const mocks = vi.hoisted(() => ({
  loadTripRoutePreview: vi.fn(),
}));

vi.mock('@/services/ankhanh/api', () => mocks);

import { useRoutePreview } from './useRoutePreview';

const plan: TripRoutePlan = {
  tripId: null,
  planVersion: null,
  provider: 'OSRM',
  cached: false,
  distanceM: 123456,
  durationS: 5400,
  origin: null,
  destination: null,
  stops: [],
  geometry: {
    type: 'LineString',
    coordinates: [
      [106.7009, 10.7769],
      [105.8342, 21.0278],
    ],
  },
};

const ready: TripRoutePlanStatus = { state: 'READY', plan };
const empty: TripRoutePlanStatus = {
  state: 'EMPTY',
  message: 'Hub chưa có toạ độ.',
};

type Selection = {
  routeId?: string;
  originHubId?: string;
  destinationHubId?: string;
};

/** Selection lives in state so the test can change one part and see whether the hook reloads. */
const Harness = () => {
  const [selection, setSelection] = React.useState<Selection>({});
  const [vehicleId, setVehicleId] = React.useState('veh-1');
  const [plannedDepartureAt, setPlannedDepartureAt] = React.useState(
    '2026-10-30T08:00:00',
  );
  // Vehicle and departure are part of the object handed to the hook, but must not be dependencies.
  const passed = { ...selection, vehicleId, plannedDepartureAt };
  const preview = useRoutePreview(passed);
  const renders = React.useRef(0);
  renders.current += 1;

  return (
    <div>
      <button
        type="button"
        onClick={() => setSelection({ routeId: 'route-1' })}
      >
        chon-tuyen
      </button>
      <button
        type="button"
        onClick={() => setSelection((s) => ({ ...s, originHubId: 'hub-a' }))}
      >
        chon-xuat
      </button>
      <button
        type="button"
        onClick={() =>
          setSelection((s) => ({ ...s, destinationHubId: 'hub-b' }))
        }
      >
        chon-dich
      </button>
      <button
        type="button"
        onClick={() =>
          setSelection((s) => ({ ...s, destinationHubId: 'hub-c' }))
        }
      >
        doi-dich
      </button>
      <button
        type="button"
        onClick={() => {
          setVehicleId('veh-2');
          setPlannedDepartureAt('2026-11-01T09:00:00');
        }}
      >
        doi-xe
      </button>
      <button type="button" onClick={() => preview.reload()}>
        tai-lai
      </button>
      <span data-testid="renders">{String(renders.current)}</span>
      <span data-testid="state">
        {preview.status ? preview.status.state : 'null'}
      </span>
      <span data-testid="loading">{String(preview.loading)}</span>
      <span data-testid="message">
        {preview.status?.state === 'EMPTY' ? preview.status.message : ''}
      </span>
    </div>
  );
};

const click = async (
  screen: Awaited<ReturnType<typeof render>>,
  name: string,
) => {
  await screen.getByRole('button', { name }).click();
};

beforeEach(() => {
  mocks.loadTripRoutePreview.mockReset();
  mocks.loadTripRoutePreview.mockResolvedValue(ready);
});

describe('useRoutePreview', () => {
  it('stays idle while Route, origin Hub or destination Hub is missing', async () => {
    const screen = await render(<Harness />);

    await expect.element(screen.getByTestId('state')).toHaveTextContent('null');

    await click(screen, 'chon-tuyen');
    await expect.element(screen.getByTestId('state')).toHaveTextContent('null');
    await click(screen, 'chon-xuat');
    await expect.element(screen.getByTestId('state')).toHaveTextContent('null');
    expect(mocks.loadTripRoutePreview).not.toHaveBeenCalled();

    // The last missing part completes the selection: exactly one call, with the three ids.
    await click(screen, 'chon-dich');
    await vi.waitFor(() =>
      expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(1),
    );
    expect(mocks.loadTripRoutePreview).toHaveBeenCalledWith({
      routeId: 'route-1',
      originHubId: 'hub-a',
      destinationHubId: 'hub-b',
    });
    await expect
      .element(screen.getByTestId('state'))
      .toHaveTextContent('READY');
    expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(1);
  });

  it('does not re-ask the provider when only the vehicle or departure time changes', async () => {
    const screen = await render(<Harness />);
    await click(screen, 'chon-tuyen');
    await click(screen, 'chon-xuat');
    await click(screen, 'chon-dich');
    await vi.waitFor(() =>
      expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(1),
    );

    await click(screen, 'doi-xe');
    // A new render really happened (the harness renders a fresh selection object every time).
    await expect
      .element(screen.getByTestId('renders'))
      .not.toHaveTextContent('1');
    expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(1);
    await expect
      .element(screen.getByTestId('state'))
      .toHaveTextContent('READY');
  });

  it('re-asks when a real dependency changes', async () => {
    const screen = await render(<Harness />);
    await click(screen, 'chon-tuyen');
    await click(screen, 'chon-xuat');
    await click(screen, 'chon-dich');
    await vi.waitFor(() =>
      expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(1),
    );

    await click(screen, 'doi-dich');
    await vi.waitFor(() =>
      expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(2),
    );
    expect(mocks.loadTripRoutePreview).toHaveBeenLastCalledWith({
      routeId: 'route-1',
      originHubId: 'hub-a',
      destinationHubId: 'hub-c',
    });
  });

  it('reload() asks the provider again for the same selection', async () => {
    const screen = await render(<Harness />);
    await click(screen, 'chon-tuyen');
    await click(screen, 'chon-xuat');
    await click(screen, 'chon-dich');
    await vi.waitFor(() =>
      expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(1),
    );

    await click(screen, 'tai-lai');
    await vi.waitFor(() =>
      expect(mocks.loadTripRoutePreview).toHaveBeenCalledTimes(2),
    );
    expect(mocks.loadTripRoutePreview).toHaveBeenNthCalledWith(2, {
      routeId: 'route-1',
      originHubId: 'hub-a',
      destinationHubId: 'hub-b',
    });
  });

  it('reports loading while the provider is thinking, then the answer', async () => {
    let resolve: (value: TripRoutePlanStatus) => void = () => {};
    mocks.loadTripRoutePreview.mockImplementation(
      () =>
        new Promise<TripRoutePlanStatus>((done) => {
          resolve = done;
        }),
    );

    const screen = await render(<Harness />);
    await click(screen, 'chon-tuyen');
    await click(screen, 'chon-xuat');
    await click(screen, 'chon-dich');
    await expect
      .element(screen.getByTestId('loading'))
      .toHaveTextContent('true');

    resolve(ready);
    await expect
      .element(screen.getByTestId('loading'))
      .toHaveTextContent('false');
    await expect
      .element(screen.getByTestId('state'))
      .toHaveTextContent('READY');
  });

  it('keeps the Backend message untouched when the route is EMPTY', async () => {
    mocks.loadTripRoutePreview.mockResolvedValue(empty);

    const screen = await render(<Harness />);
    await click(screen, 'chon-tuyen');
    await click(screen, 'chon-xuat');
    await click(screen, 'chon-dich');

    await expect
      .element(screen.getByTestId('state'))
      .toHaveTextContent('EMPTY');
    await expect
      .element(screen.getByTestId('message'))
      .toMatchTextContent('Hub chưa có toạ độ.');
    await expect
      .element(screen.getByTestId('loading'))
      .toHaveTextContent('false');
  });
});
