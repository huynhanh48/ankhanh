import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getApiErrorMessage,
  getApiErrorCode,
  sendTripPosition,
  startTripSharing,
  stopTripSharing,
} from '@/services/ankhanh/api';
import {
  describeGeolocationError,
  HEARTBEAT_INTERVAL_MS,
  heartbeatSample,
  isValidFix,
  msUntilSignalLost,
  ONE_SHOT_OPTIONS,
  readConsent,
  rememberConsent,
  shouldSendFix,
  toGeoFix,
  tripCanSharePosition,
  WATCH_OPTIONS,
  type GeoFix,
} from '@/utils/gps';

/**
 * What the driver reads on the card:
 * - `sharing`: the page watches the phone and coordinates are fresh.
 * - `paused`: the page is hidden, so the watcher is stopped to save battery; the session lives on.
 * - `signal_lost`: no new coordinate for 60 s, or the request did not reach the server.
 * - `idle`: the driver stopped sharing (or never started on this screen).
 * - `error`: sharing could not start, or the browser blocks the location permission.
 */
export type PositionSharingStatus =
  | 'idle'
  | 'starting'
  | 'sharing'
  | 'paused'
  | 'signal_lost'
  | 'error';

export type PositionSharingState = {
  /** True while the driver keeps an active sharing session. */
  active: boolean;
  status: PositionSharingStatus;
  message?: string;
  lastSentAt?: number;
  sentCount: number;
  /** Measurement time of the last coordinate, or the moment the watcher (re)started. */
  lastActivityAt?: number;
};

const NO_FRESH_FIX_MESSAGE =
  'Chưa nhận được tọa độ mới trong hơn 60 giây. Hệ thống sẽ gửi lại ngay khi có vị trí.';
const NO_CONNECTION_MESSAGE =
  'Chưa gửi được tọa độ lên máy chủ. Hệ thống sẽ tự thử lại ở lần lấy vị trí kế tiếp.';
const PAUSED_MESSAGE =
  'Trang đang ẩn nên tạm dừng lấy vị trí để tiết kiệm pin. Phiên chia sẻ vẫn còn hiệu lực.';
const NOT_SHAREABLE_MESSAGE =
  'Tài khoản không còn quyền ghi vị trí hoặc chuyến đã rời trạng thái chia sẻ, nên hệ thống dừng gửi GPS.';
const BLOCKED_MESSAGE =
  'Hệ thống đã dừng chia sẻ GPS. Bật lại quyền vị trí rồi bấm "BẮT ĐẦU CHIA SẺ GPS" để chia sẻ tiếp.';
const START_FAILED_MESSAGE =
  'Không bật được chia sẻ vị trí. Kiểm tra quyền ghi vị trí chuyến, quyền kho và trạng thái chuyến.';
const SESSION_EXPIRED_MESSAGE =
  'Phiên chia sẻ vị trí đã hết hiệu lực. Hãy bật lại nếu vẫn đang chạy chuyến.';
const TRIP_FINISHED_MESSAGE = 'Chuyến đã kết thúc nên hệ thống dừng chia sẻ vị trí.';

type Options = {
  tripId?: string;
  tripStatus?: string;
  /** Permission + trip state: without this the panel never offers sharing. */
  canShare: boolean;
};

/**
 * Driver position sharing for the open trip.
 *
 * One `watchPosition` with low accuracy, a fix sent only when the truck moved >= 50 m *and* >= 15 s
 * passed, and the watcher stopped while the page is hidden — the sharing session itself stays
 * active, so coming back keeps sharing without asking the driver to press the button again.
 * `useRef` gates keep exactly one session and one watcher per screen, React Strict Mode's double
 * mount included, and every send waits for the previous one, so a slow network never turns into
 * parallel requests. A session the driver stopped is remembered in the browser and never resumes
 * by itself.
 */
export const useTripPositionSharing = ({ tripId, tripStatus, canShare }: Options) => {
  const [state, setState] = useState<PositionSharingState>({
    active: false,
    status: 'idle',
    sentCount: 0,
  });
  const watchIdRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const lastSentRef = useRef<GeoFix | null>(null);
  /** Newest point the server has seen, used by the keep-alive ping of a parked truck. */
  const lastKnownRef = useRef<GeoFix | null>(null);
  const inFlightRef = useRef(false);
  const activeRef = useRef(false);
  /** One start request at a time: the button, the resume effect and Strict Mode all call start(). */
  const startingRef = useRef(false);
  /** A driver stop invalidates a start still in flight, so it cannot resurrect the session. */
  const stopEpochRef = useRef(0);
  /** Requests do not reach the server: the card keeps "Mất tín hiệu" until one succeeds. */
  const linkLostRef = useRef(false);
  const mountedRef = useRef(true);

  const clearWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const sendFix = useCallback(
    async (fix: GeoFix) => {
      const sessionId = sessionIdRef.current;
      if (!tripId || !sessionId || inFlightRef.current || !activeRef.current) {
        return;
      }
      inFlightRef.current = true;
      try {
        await sendTripPosition(tripId, {
          sessionId,
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracyM: fix.accuracyM ?? undefined,
          speedKph: fix.speedKph ?? undefined,
          headingDeg: fix.headingDeg ?? undefined,
          recordedAt: new Date(fix.recordedAt).toISOString(),
        });
        // The server may keep its stored position (parked truck, duplicate fix), but every
        // accepted upload is proof of life: it feeds the 50 m/15 s gate and the keep-alive ping.
        lastSentRef.current = fix;
        lastKnownRef.current = fix;
        const wasLinkLost = linkLostRef.current;
        linkLostRef.current = false;
        setState((current) => {
          if (!current.active) return current;
          // Only a broken link heals here. A truck whose phone stopped delivering coordinates must
          // not read "Đang chia sẻ GPS" again just because its keep-alive ping was accepted.
          const recovered = wasLinkLost && current.status === 'signal_lost';
          return {
            ...current,
            lastSentAt: Date.now(),
            sentCount: current.sentCount + 1,
            status: recovered ? 'sharing' : current.status,
            message: recovered ? undefined : current.message,
          };
        });
      } catch (error) {
        const code = getApiErrorCode(error);
        // The session is gone (expired, stopped elsewhere) or the trip already finished.
        if (code === 'POSITION_SHARING_INACTIVE' || code === 'TRIP_NOT_ACTIVE') {
          clearWatch();
          activeRef.current = false;
          sessionIdRef.current = null;
          linkLostRef.current = false;
          if (tripId) rememberConsent(tripId, 'stopped');
          setState((current) => ({
            ...current,
            active: false,
            status: 'idle',
            message: code === 'TRIP_NOT_ACTIVE' ? TRIP_FINISHED_MESSAGE : SESSION_EXPIRED_MESSAGE,
          }));
          return;
        }
        linkLostRef.current = true;
        setState((current) =>
          current.active
            ? {
                ...current,
                status: 'signal_lost',
                message: getApiErrorMessage(error, NO_CONNECTION_MESSAGE),
              }
            : current,
        );
      } finally {
        inFlightRef.current = false;
      }
    },
    [clearWatch, tripId],
  );

  const handleFix = useCallback(
    (position: GeolocationPosition) => {
      if (!activeRef.current) return;
      const fix = toGeoFix(position);
      if (!isValidFix(fix)) return;
      const linkLost = linkLostRef.current;
      setState((current) => {
        if (!current.active) return current;
        // The deadline follows the moment the phone measured the coordinate, not the moment the
        // page received it, so an already stale delivery cannot reset the silence counter.
        const withActivity = { ...current, lastActivityAt: fix.recordedAt };
        // A fresh coordinate proves the GPS works again. A hidden page keeps "Tạm dừng", and a
        // broken link keeps "Mất tín hiệu" until a request reaches the server again.
        return current.status === 'paused' || linkLost
          ? withActivity
          : { ...withActivity, status: 'sharing', message: undefined };
      });
      if (!shouldSendFix(fix, lastSentRef.current).send) return;
      void sendFix(fix);
    },
    [sendFix],
  );

  const handleGeoError = useCallback(
    (error: GeolocationPositionError) => {
      if (!activeRef.current) return;
      if (error.code === error.PERMISSION_DENIED) {
        // The browser refuses to locate this page: end the local session, keep the consent clear so
        // no screen retries in silence, and tell the driver exactly how to get back to sharing.
        clearWatch();
        activeRef.current = false;
        sessionIdRef.current = null;
        linkLostRef.current = false;
        if (tripId) rememberConsent(tripId, 'stopped');
        setState((current) => ({
          ...current,
          active: false,
          status: 'error',
          message: `${describeGeolocationError(error)} ${BLOCKED_MESSAGE}`,
        }));
        return;
      }
      setState((current) =>
        current.active
          ? {
              ...current,
              status: 'signal_lost',
              message: describeGeolocationError(error),
            }
          : current,
      );
    },
    [clearWatch, tripId],
  );

  const startWatch = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    clearWatch();
    watchIdRef.current = navigator.geolocation.watchPosition(
      handleFix,
      handleGeoError,
      WATCH_OPTIONS,
    );
  }, [clearWatch, handleFix, handleGeoError]);

  /** Watches again after a pause, but never while the page is hidden: that is the battery rule. */
  const resumeWatch = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    startWatch();
  }, [startWatch]);

  const start = useCallback(async () => {
    if (!tripId || !canShare) return;
    // One session and one watcher per screen: the button, the resume effect and Strict Mode's
    // double mount all reach this function.
    if (activeRef.current || startingRef.current) return;
    startingRef.current = true;
    const epoch = stopEpochRef.current;
    setState((current) => ({ ...current, status: 'starting', message: undefined }));
    try {
      const session = await startTripSharing(tripId);
      // The driver pressed Dừng, or the screen went away, while the request was in flight.
      if (epoch !== stopEpochRef.current || !mountedRef.current) return;
      sessionIdRef.current = session.sessionId;
      lastSentRef.current = null;
      lastKnownRef.current = null;
      linkLostRef.current = false;
      activeRef.current = true;
      rememberConsent(tripId, 'active');
      setState((current) => ({
        ...current,
        active: true,
        status: 'sharing',
        message: undefined,
        lastSentAt: undefined,
        sentCount: 0,
        lastActivityAt: Date.now(),
      }));
      startWatch();
    } catch (error) {
      if (epoch !== stopEpochRef.current || !mountedRef.current) return;
      setState((current) => ({
        ...current,
        active: false,
        status: 'error',
        message: getApiErrorMessage(error, START_FAILED_MESSAGE),
      }));
    } finally {
      startingRef.current = false;
    }
  }, [canShare, startWatch, tripId]);

  const stop = useCallback(async () => {
    stopEpochRef.current += 1;
    clearWatch();
    activeRef.current = false;
    sessionIdRef.current = null;
    lastSentRef.current = null;
    lastKnownRef.current = null;
    linkLostRef.current = false;
    if (tripId) rememberConsent(tripId, 'stopped');
    setState((current) => ({ ...current, active: false, status: 'idle', message: undefined }));
    if (tripId) {
      try {
        await stopTripSharing(tripId);
      } catch {
        // The local watcher is stopped either way; the session expires with its TTL.
      }
    }
  }, [clearWatch, tripId]);

  const toggle = useCallback(
    (next: boolean) => {
      if (next) void start();
      else void stop();
    },
    [start, stop],
  );

  // Resume only a session the driver never stopped, and only while the trip can still report.
  useEffect(() => {
    if (!tripId || !canShare || !tripCanSharePosition(tripStatus)) {
      // The screen lost the right to write (permission or trip state changed): drop the local
      // session instead of showing a live badge that nothing feeds. Server TTL closes the session.
      if (!activeRef.current) return;
      clearWatch();
      activeRef.current = false;
      sessionIdRef.current = null;
      linkLostRef.current = false;
      setState((current) => ({
        ...current,
        active: false,
        status: 'idle',
        message: NOT_SHAREABLE_MESSAGE,
      }));
      return;
    }
    if (readConsent(tripId) !== 'active') return;
    if (activeRef.current) {
      // Already sharing: a status change only re-arms the watcher, it never opens a second session.
      resumeWatch();
    } else {
      void start();
    }
    return () => clearWatch();
  }, [canShare, clearWatch, resumeWatch, start, tripId, tripStatus]);

  // Heartbeat: while sharing, a parked truck still confirms its session so the fleet screen reads
  // "Đang dừng" instead of "Mất tín hiệu". The ping reuses the last known point, so it costs one
  // tiny request and never wakes the GPS radio; a hidden page stays silent on purpose.
  useEffect(() => {
    if (!state.active) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const lastKnown = lastKnownRef.current;
      if (!lastKnown) return;
      void sendFix(heartbeatSample(lastKnown));
    }, HEARTBEAT_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [sendFix, state.active]);

  // "Mất tín hiệu": while the truck shares, a silence longer than the fleet threshold means the
  // phone stopped delivering coordinates. One timer per coordinate, never a polling loop.
  useEffect(() => {
    if (!state.active || state.status !== 'sharing') return;
    const timer = window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setState((current) =>
        current.active && current.status === 'sharing'
          ? { ...current, status: 'signal_lost', message: NO_FRESH_FIX_MESSAGE }
          : current,
      );
    }, msUntilSignalLost(state.lastActivityAt));
    return () => window.clearTimeout(timer);
  }, [state.active, state.lastActivityAt, state.status]);

  // Hidden page: no watcher, no battery drain, and the sharing session stays active. Visible again:
  // one fresh fix, then the watcher, without asking the driver to press anything.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearWatch();
        setState((current) =>
          current.active ? { ...current, status: 'paused', message: PAUSED_MESSAGE } : current,
        );
        return;
      }
      if (!activeRef.current) return;
      setState((current) =>
        current.active
          ? {
              ...current,
              status: linkLostRef.current ? 'signal_lost' : 'sharing',
              message: linkLostRef.current ? NO_CONNECTION_MESSAGE : undefined,
              lastActivityAt: Date.now(),
            }
          : current,
      );
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(handleFix, handleGeoError, ONE_SHOT_OPTIONS);
      }
      startWatch();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [clearWatch, handleFix, handleGeoError, startWatch]);

  // Unmounting keeps the server session (it expires with its TTL) but must never leave a watcher
  // running, and must never overwrite a "đã dừng" the driver asked for.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearWatch();
    };
  }, [clearWatch]);

  return { ...state, start, stop, toggle };
};
