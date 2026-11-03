import { useCallback, useEffect, useState } from 'react';
import {
  loadTripRouteFromPosition,
  type TripPositionRouteStatus,
} from '@/services/ankhanh/api';

const ROUTE_DEBOUNCE_MS = 700;

export type TripPositionRouteState = {
  status: TripPositionRouteStatus | null;
  loading: boolean;
  reload: () => void;
};

export const useTripPositionRoute = (
  tripId?: string,
  position?: { latitude: number; longitude: number } | null,
  enabled = true,
): TripPositionRouteState => {
  const [status, setStatus] = useState<TripPositionRouteStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const latitude = position?.latitude;
  const longitude = position?.longitude;

  useEffect(() => {
    if (
      !tripId ||
      !enabled ||
      latitude === undefined ||
      longitude === undefined
    ) {
      setStatus(null);
      setLoading(false);
      return;
    }

    let active = true;
    setStatus(null);
    setLoading(true);
    const timer = window.setTimeout(() => {
      void loadTripRouteFromPosition(tripId, { latitude, longitude }).then(
        (next) => {
          if (!active) return;
          setStatus(next);
          setLoading(false);
        },
      );
    }, ROUTE_DEBOUNCE_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [enabled, latitude, longitude, reloadToken, tripId]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { status, loading, reload };
};
