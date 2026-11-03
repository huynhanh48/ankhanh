import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  getAccessToken,
  getFleetPositions,
  type FleetPosition,
  type FleetVehicleState,
} from '@/services/ankhanh/api';
import { fleetStateOf } from '@/utils/gps';

const FLEET_EVENT = 'fleet:position';
/** Liveness of a parked truck: keeps the badge on "Đang dừng" without moving the marker. */
const FLEET_CONTACT_EVENT = 'fleet:position:contact';
const FLEET_SUBSCRIBE = 'fleet:subscribe';
const FLEET_UNSUBSCRIBE = 'fleet:unsubscribe';
/** Badge clock: cheap enough to run often, and it is the only thing a lost signal needs. */
const TICK_MS = 5_000;

export type FleetStream = {
  items: FleetPosition[];
  loading: boolean;
  error?: string;
  /** Socket connected: a `false` here means the operator is looking at the last known snapshot. */
  connected: boolean;
  reload: () => Promise<void>;
};

const withState = (item: FleetPosition, now: number): FleetPosition => ({
  ...item,
  state: fleetStateOf(
    {
      hasPosition: Boolean(item.position),
      recordedAt: item.position?.recordedAt,
      lastContactAt: item.position?.lastContactAt ?? item.lastContactAt,
      signalLostAfterMs: item.signalLostAfterMs,
    },
    now,
  ),
});

/**
 * Fleet monitoring feed: the HTTP snapshot is the truth on open and after every reconnect, and
 * Socket.IO only patches the vehicle that actually moved. The stored position is never turned into
 * a live one: the state badge is recomputed from server timestamps and falls back to "Mất tín hiệu".
 * A liveness ping from a parked truck refreshes the contact time only, so the truck reads
 * "Đang dừng" instead of "Mất tín hiệu" while its marker stays where it was.
 */
export const useFleetPositions = (): FleetStream => {
  const [items, setItems] = useState<FleetPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const socketRef = useRef<Socket | null>(null);

  const reload = useCallback(async () => {
    try {
      const data = await getFleetPositions();
      setItems(data.items);
      setError(undefined);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Không tải được danh sách vị trí xe.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || typeof window === 'undefined') return;
    const socket = io({
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 10_000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit(FLEET_SUBSCRIBE);
      // A reconnect may have missed fixes: take the newest snapshot again.
      void reload();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on(FLEET_CONTACT_EVENT, (payload: { tripId?: string; lastContactAt?: string }) => {
      if (!payload?.tripId || !payload.lastContactAt) return;
      setItems((current) =>
        current.map((item) =>
          item.tripId === payload.tripId
            ? {
                ...item,
                position: item.position
                  ? { ...item.position, lastContactAt: payload.lastContactAt as string }
                  : null,
                lastContactAt: payload.lastContactAt as string,
              }
            : item,
        ),
      );
      setNow(Date.now());
    });
    socket.on(FLEET_EVENT, (payload: { tripId?: string } & Record<string, unknown>) => {
      if (!payload?.tripId) return;
      setItems((current) =>
        current.map((item) =>
          item.tripId === payload.tripId
            ? {
                ...item,
                position: {
                  tripId: item.tripId,
                  latitude: Number(payload.latitude),
                  longitude: Number(payload.longitude),
                  accuracyM: (payload.accuracyM as number | null) ?? null,
                  speedKph: (payload.speedKph as number | null) ?? null,
                  headingDeg: (payload.headingDeg as number | null) ?? null,
                  recordedAt: String(payload.recordedAt),
                  receivedAt: String(payload.receivedAt),
                  lastContactAt: String(payload.lastContactAt ?? payload.receivedAt),
                  sharedById: (payload.sharedById as string | null) ?? null,
                },
                lastContactAt: String(payload.lastContactAt ?? payload.receivedAt),
              }
            : item,
        ),
      );
      setNow(Date.now());
    });

    return () => {
      socket.emit(FLEET_UNSUBSCRIBE);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [reload]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  return {
    items: items.map((item) => withState(item, now)),
    loading,
    error,
    connected,
    reload,
  };
};

export const FLEET_STATE_LABEL: Record<FleetVehicleState, string> = {
  NO_POSITION: 'Chưa có vị trí',
  MOVING: 'Đang di chuyển',
  STOPPED: 'Đang dừng',
  SIGNAL_LOST: 'Mất tín hiệu',
};

export const FLEET_STATE_COLOR: Record<FleetVehicleState, string> = {
  NO_POSITION: 'default',
  MOVING: 'blue',
  STOPPED: 'green',
  SIGNAL_LOST: 'orange',
};
