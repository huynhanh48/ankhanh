import { useCallback, useEffect, useState } from 'react';
import {
  loadTripRoutePreview,
  type TripRoutePlanStatus,
} from '@/services/ankhanh/api';

export type RoutePreviewState = {
  status: TripRoutePlanStatus | null;
  loading: boolean;
  reload: () => void;
};

/**
 * Planned road route of the trip the operator is composing (Route + Hub đi/đến).
 *
 * Loaded once per selection: changing the vehicle or driver must never call the routing provider
 * again, and the Backend caches the geometry per route + stop set anyway.
 */
export const useRoutePreview = (
  selection: { routeId?: string; originHubId?: string; destinationHubId?: string },
  enabled = true,
): RoutePreviewState => {
  const { routeId, originHubId, destinationHubId } = selection;
  const [status, setStatus] = useState<TripRoutePlanStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!enabled || !routeId || !originHubId || !destinationHubId) {
      setStatus(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void loadTripRoutePreview({ routeId, originHubId, destinationHubId })
      .then((next) => {
        if (active) setStatus(next);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [destinationHubId, enabled, originHubId, reloadToken, routeId]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  return { status, loading, reload };
};
