import { useCallback, useEffect, useState } from 'react';
import {
  loadTripRoutePlan,
  type TripRoutePlanStatus,
} from '@/services/ankhanh/api';

export type TripRoutePlanState = {
  status: TripRoutePlanStatus | null;
  loading: boolean;
  reload: () => void;
};

/**
 * Planned road route of one trip.
 *
 * The route is loaded once per trip and plan version. GPS fixes arrive every few seconds while the
 * plan stays the same, so a new position must never trigger another request: only a different
 * trip or a new plan version does.
 */
export const useTripRoutePlan = (
  tripId?: string,
  planVersion?: number | null,
  enabled = true,
): TripRoutePlanState => {
  const [status, setStatus] = useState<TripRoutePlanStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!tripId || !enabled) {
      setStatus(null);
      setLoading(false);
      return;
    }
    let active = true;
    setStatus(null);
    setLoading(true);
    void loadTripRoutePlan(tripId)
      .then((next) => {
        if (active) setStatus(next);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [enabled, planVersion, reloadToken, tripId]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { status, loading, reload };
};
