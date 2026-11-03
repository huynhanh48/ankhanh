import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  getAccessToken,
  getTripPositionFeed,
  type TripPosition,
} from '@/services/ankhanh/api';
import { GPS_SIGNAL_LOST_AFTER_MS, isSignalLost } from '@/utils/gps';

const POSITION_EVENT = 'trip:position';
/** Liveness from a parked truck: refreshes the badge, never moves the marker. */
const CONTACT_EVENT = 'trip:position:contact';
const SNAPSHOT_EVENT = 'trip:position:snapshot';
const SUBSCRIBE_EVENT = 'trip:subscribe';
const UNSUBSCRIBE_EVENT = 'trip:unsubscribe';
/** The badge only needs a coarse clock, so it ticks well below any GPS cadence. */
const TICK_MS = 5_000;

export type TripPositionStream = {
  position: TripPosition | null;
  connected: boolean;
  signalLost: boolean;
  /** Server time of the last fix we know about. */
  lastSeenAt: number | null;
};

/**
 * Live position of one trip for the dispatch screen.
 *
 * The map gets its first position from the HTTP feed (which also covers a cold cache) and then
 * every fix pushed by the Backend over Socket.IO. The signal badge flips to "Mất tín hiệu" once
 * nothing arrived for 60 seconds — the same threshold the Backend reports.
 */
export const useTripPositionStream = (
  tripId?: string,
  enabled = true,
): TripPositionStream => {
  const [position, setPosition] = useState<TripPosition | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastSeenAt, setLastSeenAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!tripId || !enabled) {
      setPosition(null);
      setConnected(false);
      setLastSeenAt(null);
      return;
    }
    let active = true;
    void getTripPositionFeed(tripId)
      .then((feed) => {
        if (!active) return;
        setPosition(feed.position);
        setLastSeenAt(feed.position ? new Date(feed.position.receivedAt).getTime() : null);
      })
      .catch(() => {
        // The socket may still deliver live fixes; a missing seed only delays the first marker.
      });
    return () => {
      active = false;
    };
  }, [enabled, tripId]);

  useEffect(() => {
    if (!tripId || !enabled) return;
    const token = getAccessToken();
    if (!token || typeof window === 'undefined') return;

    const socket = io({
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 10_000,
    });
    socketRef.current = socket;

    const apply = (next: TripPosition) => {
      setPosition(next);
      setLastSeenAt(Date.now());
    };

    socket.on('connect', () => {
      setConnected(true);
      socket.emit(SUBSCRIBE_EVENT, { tripId });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on(SNAPSHOT_EVENT, (payload: { tripId?: string; position?: TripPosition | null }) => {
      if (payload?.tripId === tripId && payload.position) apply(payload.position);
    });
    socket.on(POSITION_EVENT, (payload: TripPosition) => {
      if (payload?.tripId === tripId) apply(payload);
    });
    socket.on(CONTACT_EVENT, (payload: { tripId?: string; lastContactAt?: string }) => {
      if (payload?.tripId !== tripId || !payload.lastContactAt) return;
      setLastSeenAt(new Date(payload.lastContactAt).getTime());
    });

    return () => {
      socket.emit(UNSUBSCRIBE_EVENT, { tripId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, tripId]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);

  return {
    position,
    connected,
    signalLost: isSignalLost(lastSeenAt, now),
    lastSeenAt,
  };
};

export { GPS_SIGNAL_LOST_AFTER_MS };
