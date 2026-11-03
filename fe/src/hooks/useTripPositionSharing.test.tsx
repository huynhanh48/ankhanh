import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { GPS_SIGNAL_LOST_AFTER_MS } from '@/utils/gps';

const SESSION = {
  sessionId: '11111111-2222-4333-8444-555555555555',
  startedAt: '2026-10-29T10:00:00.000Z',
  expiresAt: '2026-10-29T22:00:00.000Z',
  trip: {
    id: 'trip-1',
    status: 'LOADING',
    originHubId: 'hub-a',
    destinationHubId: 'hub-b',
  },
};

const mocks = vi.hoisted(() => ({
  startTripSharing: vi.fn(async () => SESSION),
  stopTripSharing: vi.fn(async () => ({
    stopped: true,
    stoppedAt: '2026-10-29T11:00:00.000Z',
  })),
  sendTripPosition: vi.fn(async () => ({ accepted: true, historyStored: true })),
  getApiErrorMessage: vi.fn((_error: unknown, fallback: string) => fallback),
  getApiErrorCode: vi.fn(() => undefined),
}));

vi.mock('@/services/ankhanh/api', () => mocks);

import { useTripPositionSharing } from './useTripPositionSharing';

const tripId = 'trip-1';

type Fix = { latitude: number; longitude: number; recordedAt: number };

let watchCallbacks: { onFix: PositionCallback; onError: PositionErrorCallback };
let currentOptions: PositionOptions | undefined;
const geolocation = {
  watchPosition: vi.fn(
    (onFix: PositionCallback, onError: PositionErrorCallback, options?: PositionOptions) => {
      watchCallbacks = { onFix, onError };
      currentOptions = options;
      return 7;
    },
  ),
  clearWatch: vi.fn(),
  getCurrentPosition: vi.fn(
    (onFix: PositionCallback, _onError?: PositionErrorCallback | null, _options?: PositionOptions) => {
      onFix(position(fix(10.7769, 106.7009)));
    },
  ),
};

const fix = (latitude: number, longitude: number, recordedAt = Date.now()): Fix => ({
  latitude,
  longitude,
  recordedAt,
});

const position = (value: Fix): GeolocationPosition =>
  ({
    coords: {
      latitude: value.latitude,
      longitude: value.longitude,
      accuracy: 12,
      speed: null,
      heading: null,
      altitude: null,
      altitudeAccuracy: null,
      toJSON: () => ({}),
    },
    timestamp: value.recordedAt,
    toJSON: () => ({}),
  }) as unknown as GeolocationPosition;

const Harness = ({
  canShare = true,
  onEffect,
}: {
  canShare?: boolean;
  onEffect?: () => void;
}) => {
  const sharing = useTripPositionSharing({
    tripId,
    tripStatus: 'LOADING',
    canShare,
  });
  React.useEffect(() => {
    onEffect?.();
  }, [onEffect]);
  return (
    <div>
      <button type="button" onClick={() => sharing.toggle(true)}>
        bat
      </button>
      <button type="button" onClick={() => sharing.toggle(false)}>
        tat
      </button>
      <span data-testid="status">{sharing.status}</span>
      <span data-testid="active">{String(sharing.active)}</span>
      <span data-testid="message">{sharing.message ?? ''}</span>
      <span data-testid="count">{sharing.sentCount}</span>
    </div>
  );
};

const deniedError = {
  code: 1,
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
  message: 'denied',
} as GeolocationPositionError;

const setVisibility = (value: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', {
    value,
    configurable: true,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  watchCallbacks = { onFix: () => {}, onError: () => {} };
  currentOptions = undefined;
  geolocation.watchPosition.mockClear();
  geolocation.clearWatch.mockClear();
  geolocation.getCurrentPosition.mockClear();
  mocks.startTripSharing.mockClear();
  mocks.stopTripSharing.mockClear();
  mocks.sendTripPosition.mockClear();
  mocks.getApiErrorCode.mockClear();
  window.localStorage.clear();
  Object.defineProperty(navigator, 'geolocation', {
    value: geolocation,
    configurable: true,
  });
});

afterEach(() => {
  setVisibility('visible');
});

describe('useTripPositionSharing', () => {
  it('watches with low accuracy and sends the first fix of the session', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();

    expect(mocks.startTripSharing).toHaveBeenCalledWith(tripId);
    expect(geolocation.watchPosition).toHaveBeenCalledOnce();
    expect(currentOptions).toMatchObject({ enableHighAccuracy: false });

    watchCallbacks.onFix(position(fix(10.7769, 106.7009)));
    await vi.waitFor(() =>
      expect(mocks.sendTripPosition).toHaveBeenCalledTimes(1),
    );
    expect(mocks.sendTripPosition).toHaveBeenCalledWith(
      tripId,
      expect.objectContaining({ latitude: 10.7769, sessionId: '11111111-2222-4333-8444-555555555555' }),
    );
    await expect
      .element(screen.getByTestId('count'))
      .toHaveTextContent('1');
  });

  it('keeps a parked fix and a too-soon fix off the network', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();

    // All stamps stay in the past: a fix stamped in the future is refused on purpose.
    const start = Date.now() - 60_000;
    watchCallbacks.onFix(position(fix(10.7769, 106.7009, start)));
    await vi.waitFor(() => expect(mocks.sendTripPosition).toHaveBeenCalledTimes(1));

    // Same spot, still inside the interval.
    watchCallbacks.onFix(position(fix(10.7769, 106.7009, start + 5_000)));
    // Moved, but only 5 seconds after the accepted fix.
    watchCallbacks.onFix(position(fix(10.78, 106.7009, start + 5_000)));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.sendTripPosition).toHaveBeenCalledTimes(1);

    // Far enough and long enough: sent.
    watchCallbacks.onFix(position(fix(10.78, 106.7009, start + 20_000)));
    await vi.waitFor(() => expect(mocks.sendTripPosition).toHaveBeenCalledTimes(2));
  });

  it('stops the watcher while the page is hidden and takes one fresh fix when it returns', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    watchCallbacks.onFix(position(fix(10.7769, 106.7009)));
    await vi.waitFor(() => expect(mocks.sendTripPosition).toHaveBeenCalledTimes(1));

    setVisibility('hidden');
    expect(geolocation.clearWatch).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByTestId('status')).toHaveTextContent('paused');
    // The pause is local only: the sharing session survives it untouched.
    expect(mocks.stopTripSharing).not.toHaveBeenCalled();

    geolocation.watchPosition.mockClear();
    setVisibility('visible');
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(geolocation.watchPosition).toHaveBeenCalledOnce();
    await expect.element(screen.getByTestId('status')).toHaveTextContent('sharing');
  });

  it('never restarts a session the driver stopped', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    await vi.waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledOnce());

    await screen.getByRole('button', { name: 'tat' }).click();
    await vi.waitFor(() => expect(mocks.stopTripSharing).toHaveBeenCalledWith(tripId));
    expect(geolocation.clearWatch).toHaveBeenCalled();
    await expect.element(screen.getByTestId('status')).toHaveTextContent('idle');
    await expect.element(screen.getByTestId('active')).toHaveTextContent('false');

    geolocation.getCurrentPosition.mockClear();
    geolocation.watchPosition.mockClear();
    setVisibility('visible');
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
    expect(geolocation.watchPosition).not.toHaveBeenCalled();

    // A reload must not resume either: the stop is remembered for the trip.
    await screen.unmount();
    mocks.startTripSharing.mockClear();
    await render(<Harness />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.startTripSharing).not.toHaveBeenCalled();
  });

  it('resumes only a session the driver left running', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    await vi.waitFor(() => expect(mocks.startTripSharing).toHaveBeenCalledOnce());
    await screen.unmount();

    mocks.startTripSharing.mockClear();
    await render(<Harness />);
    await vi.waitFor(() => expect(mocks.startTripSharing).toHaveBeenCalledOnce());
  });

  it('offers no sharing at all without the trip.position.share permission', async () => {
    await render(<Harness canShare={false} />);
    expect(mocks.startTripSharing).not.toHaveBeenCalled();
  });

  it('keeps one session and one watcher when the driver presses Bật twice', async () => {
    const screen = await render(<Harness />);
    const startButton = screen.getByRole('button', { name: 'bat' });
    await startButton.click();
    await startButton.click();

    await vi.waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.startTripSharing).toHaveBeenCalledOnce();
    expect(geolocation.watchPosition).toHaveBeenCalledOnce();
  });

  it('opens one session when React Strict Mode mounts the screen twice', async () => {
    window.localStorage.setItem(`ankhanh.gps.consent.${tripId}`, 'active');
    const onEffect = vi.fn();
    await render(
      <React.StrictMode>
        <Harness onEffect={onEffect} />
      </React.StrictMode>,
    );
    await vi.waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Strict Mode mounted the screen twice, yet only one session and one watcher exist.
    expect(onEffect).toHaveBeenCalledTimes(2);
    expect(mocks.startTripSharing).toHaveBeenCalledOnce();
    expect(geolocation.watchPosition).toHaveBeenCalledOnce();
  });

  it('leaves no watcher behind when the screen closes while the session is opening', async () => {
    let resolveSession!: (value: typeof SESSION) => void;
    mocks.startTripSharing.mockReturnValueOnce(
      new Promise<typeof SESSION>((resolve) => {
        resolveSession = resolve;
      }),
    );
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    await vi.waitFor(() => expect(mocks.startTripSharing).toHaveBeenCalledOnce());

    await screen.unmount();
    resolveSession(SESSION);
    await new Promise((resolve) => setTimeout(resolve, 50));

    // The server session keeps living for its TTL, but a closed screen must not hold the GPS radio.
    expect(geolocation.watchPosition).not.toHaveBeenCalled();
  });

  it('reads Mất tín hiệu while requests fail and recovers on the next accepted request', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    await vi.waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledOnce());

    mocks.sendTripPosition.mockRejectedValue(new Error('offline'));
    watchCallbacks.onFix(position(fix(10.7769, 106.7009)));
    await vi.waitFor(() => expect(mocks.sendTripPosition).toHaveBeenCalledTimes(1));
    await expect.element(screen.getByTestId('status')).toHaveTextContent('signal_lost');
    await expect.element(screen.getByTestId('message')).toMatchTextContent('máy chủ');

    // A new coordinate alone does not prove the server is reachable again.
    watchCallbacks.onFix(position(fix(10.79, 106.7009)));
    await vi.waitFor(() => expect(mocks.sendTripPosition).toHaveBeenCalledTimes(2));
    await expect.element(screen.getByTestId('status')).toHaveTextContent('signal_lost');

    mocks.sendTripPosition.mockResolvedValue({ accepted: true, historyStored: true });
    watchCallbacks.onFix(position(fix(10.8, 106.7009)));
    await vi.waitFor(() => expect(mocks.sendTripPosition).toHaveBeenCalledTimes(3));
    await expect.element(screen.getByTestId('status')).toHaveTextContent('sharing');
    await expect.element(screen.getByTestId('message')).not.toMatchTextContent('máy chủ');
  });

  it('reads Mất tín hiệu after 60 seconds without a new coordinate', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    await vi.waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledOnce());

    // The phone measured this coordinate more than a minute ago and delivers nothing since.
    watchCallbacks.onFix(
      position(fix(10.7769, 106.7009, Date.now() - GPS_SIGNAL_LOST_AFTER_MS - 1_000)),
    );
    await expect.element(screen.getByTestId('status')).toHaveTextContent('signal_lost');
    await expect.element(screen.getByTestId('message')).toMatchTextContent('60 giây');

    // A fresh coordinate clears it again.
    watchCallbacks.onFix(position(fix(10.78, 106.7009)));
    await expect.element(screen.getByTestId('status')).toHaveTextContent('sharing');
  });

  it('reports a blocked location permission and never retries on its own', async () => {
    const screen = await render(<Harness />);
    await screen.getByRole('button', { name: 'bat' }).click();
    await vi.waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledOnce());

    watchCallbacks.onError(deniedError);
    await expect.element(screen.getByTestId('status')).toHaveTextContent('error');
    await expect.element(screen.getByTestId('message')).toMatchTextContent('chặn quyền vị trí');
    await expect.element(screen.getByTestId('active')).toHaveTextContent('false');
    expect(geolocation.clearWatch).toHaveBeenCalled();

    // A reload must not restart in silence: the driver has to allow the location first.
    await screen.unmount();
    mocks.startTripSharing.mockClear();
    await render(<Harness />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.startTripSharing).not.toHaveBeenCalled();
  });
});
