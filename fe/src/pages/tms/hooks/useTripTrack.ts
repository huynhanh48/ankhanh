import { useEffect, useMemo, useState } from 'react';
import {
  getTripPositionHistory,
  type TripPosition,
} from '@/services/ankhanh/api';

/** Backend maximum for the history endpoint: the whole recorded path arrives in one request. */
const HISTORY_LIMIT = 500;

export type TripTrack = {
  /** Recorded fixes, oldest first, so the line follows the order the truck really drove. */
  points: TripPosition[];
  loading: boolean;
  error?: string;
};

const recordedTime = (position: TripPosition) =>
  new Date(position.recordedAt).getTime();

/**
 * Path the truck already drove: the stored history plus every live fix that arrives after it.
 *
 * The history is read once per trip and live fixes are appended in memory, so following a trip
 * never repeats a request. Points are ordered by `recordedAt`, never by arrival order.
 */
export const useTripTrack = (
  tripId?: string,
  live?: TripPosition | null,
  enabled = true,
): TripTrack => {
  const [history, setHistory] = useState<TripPosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!tripId || !enabled) {
      setHistory([]);
      setError(undefined);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(undefined);
    void getTripPositionHistory(tripId, { limit: HISTORY_LIMIT })
      .then((data) => {
        if (!active) return;
        setHistory(
          [...data.items].sort(
            (left, right) => recordedTime(left) - recordedTime(right),
          ),
        );
      })
      .catch(() => {
        if (active) setError('Không tải được lịch sử di chuyển của chuyến.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [enabled, tripId]);

  const points = useMemo(() => {
    if (!live) return history;
    const newest = history[history.length - 1];
    // The feed usually repeats the newest stored fix; only a strictly newer one extends the path.
    return newest && recordedTime(live) <= recordedTime(newest)
      ? history
      : [...history, live];
  }, [history, live]);

  return { points, loading, error };
};
