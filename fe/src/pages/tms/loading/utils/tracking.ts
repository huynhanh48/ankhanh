const PACKAGE_TRACKING_PATTERN = /PKG-[A-Za-z0-9-]{4,64}/i;
const RAW_PACKAGE_PATTERN = /^PKG-[A-Za-z0-9-]{4,64}$/i;
export const LAST_LOADING_TRIP_KEY = 'ankhanh.loading.lastTripId';

export const parseTrackingNumber = (raw: string): string | null => {
  const value = raw.trim();
  if (!value) return null;
  const direct = value.match(PACKAGE_TRACKING_PATTERN);
  if (direct) return direct[0].toUpperCase();
  try {
    const url = new URL(value);
    const last = url.pathname.split('/').filter(Boolean).pop();
    if (last && RAW_PACKAGE_PATTERN.test(last)) return last.toUpperCase();
  } catch {
    // Not a URL; fall through to raw tracking number handling.
  }
  return RAW_PACKAGE_PATTERN.test(value) ? value.toUpperCase() : null;
};

export const saveLastLoadingTripId = (tripId: string): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LAST_LOADING_TRIP_KEY, tripId);
};

export const getLastLoadingTripId = (): string | null => {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(LAST_LOADING_TRIP_KEY);
};

export const buildLoadingUrl = (tripId: string): string =>
  `${getPublicAppBaseUrl()}/dieu-phoi/loading/${tripId}`;

export const buildUnloadingUrl = (tripId: string): string =>
  `${getPublicAppBaseUrl()}/dieu-phoi/loading/${tripId}?mode=unload`;

declare const __PUBLIC_APP_URL__: string | undefined;

const configuredPublicAppUrl = (): string =>
  typeof __PUBLIC_APP_URL__ === 'string'
    ? __PUBLIC_APP_URL__.trim().replace(/^(['"])(.*)\1$/, '$2')
    : '';

export const getPublicAppBaseUrl = (): string => {
  const configuredUrl = configuredPublicAppUrl().trim().replace(/\/+$/, '');
  if (configuredUrl) return configuredUrl;
  return typeof window === 'undefined' ? '' : window.location.origin;
};

export const isLoadingUrlUsingLocalhost = (): boolean => {
  if (configuredPublicAppUrl().trim()) return false;
  if (typeof window === 'undefined') return false;
  return ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
};

export const isLoadingCameraContextInsecure = (): boolean => {
  const baseUrl = getPublicAppBaseUrl();
  if (!baseUrl) return false;
  try {
    const url = new URL(baseUrl);
    return (
      url.protocol !== 'https:' &&
      !['localhost', '127.0.0.1', '::1'].includes(url.hostname)
    );
  } catch {
    return false;
  }
};

export const isCurrentCameraContextInsecure = (): boolean => {
  if (typeof window === 'undefined' || window.isSecureContext) return false;
  return !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
};
