import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildLoadingUrl,
  buildUnloadingUrl,
  isLoadingCameraContextInsecure,
  isLoadingUrlUsingLocalhost,
  parseTrackingNumber,
} from './tracking';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseTrackingNumber', () => {
  it('extracts a package tracking number from the package QR URL', () => {
    expect(parseTrackingNumber('http://localhost:5173/track/PKG-ABC123')).toBe(
      'PKG-ABC123',
    );
  });

  it('accepts a raw tracking number', () => {
    expect(parseTrackingNumber('pkg-abc123')).toBe('PKG-ABC123');
  });

  it('rejects unrelated QR content', () => {
    expect(parseTrackingNumber('https://example.com/hello')).toBeNull();
    expect(parseTrackingNumber('not a qr payload')).toBeNull();
  });
});

describe('buildLoadingUrl', () => {
  it('uses the configured phone-accessible app URL', () => {
    vi.stubGlobal('__PUBLIC_APP_URL__', 'http://192.168.1.20:8080/');
    expect(buildLoadingUrl('trip-123')).toBe(
      'http://192.168.1.20:8080/dieu-phoi/loading/trip-123',
    );
    expect(isLoadingUrlUsingLocalhost()).toBe(false);
    expect(isLoadingCameraContextInsecure()).toBe(true);
  });

  describe('buildUnloadingUrl', () => {
    it('links to the mobile scanner in unload mode', () => {
      vi.stubGlobal('__PUBLIC_APP_URL__', 'http://192.168.1.20:8080/');
      expect(buildUnloadingUrl('trip-123')).toBe(
        'http://192.168.1.20:8080/dieu-phoi/loading/trip-123?mode=unload',
      );
    });
  });

  it('removes accidental wrapping quotes from the configured app URL', () => {
    vi.stubGlobal('__PUBLIC_APP_URL__', '"http://192.168.1.20:8080"');
    expect(buildLoadingUrl('trip-123')).toBe(
      'http://192.168.1.20:8080/dieu-phoi/loading/trip-123',
    );
  });

  it('does not warn about camera context for HTTPS', () => {
    vi.stubGlobal('__PUBLIC_APP_URL__', 'https://logistics.example.com/');
    expect(isLoadingCameraContextInsecure()).toBe(false);
  });

  it('allows localhost camera context over HTTP', () => {
    vi.stubGlobal('__PUBLIC_APP_URL__', 'http://localhost:8000');
    expect(isLoadingCameraContextInsecure()).toBe(false);
  });

  it('does not crash the page if a malformed app URL is injected', () => {
    vi.stubGlobal('__PUBLIC_APP_URL__', 'not-a-valid-url');
    expect(isLoadingCameraContextInsecure()).toBe(false);
  });

  it('warns when the default URL points at localhost', () => {
    vi.stubGlobal('__PUBLIC_APP_URL__', '');
    window.history.replaceState({}, '', '/dieu-phoi');
    expect(buildLoadingUrl('trip-123')).toBe(
      `${window.location.origin}/dieu-phoi/loading/trip-123`,
    );
    expect(isLoadingUrlUsingLocalhost()).toBe(
      ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname),
    );
  });
});
