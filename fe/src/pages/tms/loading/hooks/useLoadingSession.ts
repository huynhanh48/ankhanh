import { useCallback, useEffect, useState } from 'react';
import {
  getApiErrorCode,
  getApiErrorMessage,
  getTrip,
  getTripLoadingSession,
  getTripUnloadingSession,
  type TripLoadingSession,
} from '@/services/ankhanh/api';
import { saveLastLoadingTripId } from '../utils/tracking';

export type TripSessionMode = 'load' | 'unload';

export const useLoadingSession = (
  tripId?: string,
  mode: TripSessionMode = 'load',
) => {
  const [session, setSession] = useState<TripLoadingSession>();
  const [loading, setLoading] = useState(Boolean(tripId));
  const [error, setError] = useState<string>();
  const [errorCode, setErrorCode] = useState<string>();

  const reload = useCallback(async () => {
    if (!tripId) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    try {
      const result =
        mode === 'unload'
          ? await getTripUnloadingSession(tripId)
          : await getTripLoadingSession(tripId);
      setSession(result);
      setError(undefined);
      setErrorCode(undefined);
      if (mode === 'load') saveLastLoadingTripId(tripId);
      return result;
    } catch (loadError) {
      const errCode = getApiErrorCode(loadError);
      const errMsg = getApiErrorMessage(
        loadError,
        mode === 'load'
          ? 'Không thể mở phiên xếp hàng. Kiểm tra quyền trip.load, quyền kho xuất phát và trạng thái chuyến.'
          : 'Không thể mở phiên dỡ kiện. Kiểm tra quyền trip.unload, quyền kho đích và trạng thái chuyến.',
      );

      // Khi chuyến đã DEPARTED, phiên xếp hàng (LOADING) đã kết thúc hợp lệ.
      // Tải thông tin chuyến để người dùng vẫn xem được chi tiết và bật chia sẻ GPS.
      if (
        mode === 'load' &&
        (errCode === 'TRIP_NOT_LOADING' || errMsg.includes('LOADING'))
      ) {
        try {
          const trip = await getTrip(tripId);
          if (trip && trip.status === 'DEPARTED') {
            const fallbackSession: TripLoadingSession = {
              trip,
              summary: {
                tripId: trip.id,
                status: trip.status,
                planVersion: 1,
                vehicleId: trip.vehicleId,
                plannedCount: trip.packages?.length ?? 0,
                loadedCount: trip.packages?.length ?? 0,
                unloadedCount: 0,
                remainingCount: 0,
                totalCount: trip.packages?.length ?? 0,
                plannedWeightKg: '0',
                totalWeightKg: '0',
                loadedWeightKg: '0',
                remainingPayloadKg: '0',
                maxPayloadKg: String(trip.vehicle?.maxPayloadKg ?? '0'),
              },
            };
            setSession(fallbackSession);
            setError(undefined);
            setErrorCode(undefined);
            return fallbackSession;
          }
        } catch {
          // Nếu không lấy được trip, rơi về xử lý lỗi bình thường bên dưới
        }
      }

      setSession(undefined);
      setErrorCode(errCode);
      setError(errMsg);
      return undefined;
    } finally {
      setLoading(false);
    }
  }, [mode, tripId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  return { session, loading, error, errorCode, reload };
};
