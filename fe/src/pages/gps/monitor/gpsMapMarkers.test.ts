import { describe, expect, it } from 'vitest';
import {
  createHubMarkerElement,
  createHubPopupHtml,
  createVehicleMarkerElement,
  createVehiclePopupHtml,
  headingToCardinal,
  normalizeHeading,
} from './gpsMapMarkers';
import type { FleetPosition, Hub, TripPosition } from '@/services/ankhanh/api';

describe('gpsMapMarkers', () => {
  describe('normalizeHeading', () => {
    it('normalizes valid headings within 0..360', () => {
      expect(normalizeHeading(0)).toBe(0);
      expect(normalizeHeading(90)).toBe(90);
      expect(normalizeHeading(360)).toBe(0);
      expect(normalizeHeading(450)).toBe(90);
      expect(normalizeHeading(-90)).toBe(270);
    });

    it('returns null for null, undefined, or invalid numbers', () => {
      expect(normalizeHeading(null)).toBeNull();
      expect(normalizeHeading(undefined)).toBeNull();
      expect(normalizeHeading(Number.NaN)).toBeNull();
      expect(normalizeHeading(Number.POSITIVE_INFINITY)).toBeNull();
    });
  });

  describe('headingToCardinal', () => {
    it('converts degrees to cardinal direction', () => {
      expect(headingToCardinal(0)).toContain('Bắc');
      expect(headingToCardinal(90)).toContain('Đông');
      expect(headingToCardinal(180)).toContain('Nam');
      expect(headingToCardinal(270)).toContain('Tây');
      expect(headingToCardinal(45)).toContain('Đông Bắc');
    });
  });

  describe('createHubMarkerElement', () => {
    const mockHub: Hub = {
      id: 'hub-1',
      code: 'HUB-HN',
      name: 'Kho Hà Nội',
      address: '123 Cầu Giấy, Hà Nội',
      isActive: true,
      latitude: '21.0285',
      longitude: '105.8542',
    };

    it('creates a Hub marker with Warehouse SVG and hub name label', () => {
      const handle = createHubMarkerElement(mockHub);
      expect(handle.element).toBeDefined();
      expect(handle.element.className).toContain('hub-marker-root');
      expect(handle.labelEl.textContent).toBe('Kho Hà Nội');
      expect(handle.element.innerHTML).toContain('<svg');
      expect(handle.element.innerHTML).toContain('hub-shadow');
    });

    it('generates informative popup HTML for Hub', () => {
      const html = createHubPopupHtml(mockHub);
      expect(html).toContain('Kho Hà Nội');
      expect(html).toContain('HUB-HN');
      expect(html).toContain('123 Cầu Giấy, Hà Nội');
    });
  });

  describe('createVehicleMarkerElement', () => {
    const mockVehicle: FleetPosition = {
      tripId: 'trip-123',
      tripNumber: 'TRP-001',
      tripStatus: 'DEPARTED',
      vehicle: { id: 'veh-1', plateNumber: '29A-99999', ownership: 'COMPANY' },
      driver: { id: 'd-1', code: 'DRV-1', fullName: 'Nguyen Van A', accountEmail: 'driver@test.com' },
      route: { id: 'r-1', code: 'HN-DN', name: 'Hà Nội - Đà Nẵng' },
      originHub: { id: 'h-1', code: 'HUB-HN', name: 'Hub Hà Nội' },
      destinationHub: { id: 'h-2', code: 'HUB-DN', name: 'Hub Đà Nẵng' },
      plannedDepartureAt: null,
      departedAt: null,
      position: {
        tripId: 'trip-123',
        latitude: 21.0,
        longitude: 105.8,
        accuracyM: 10,
        speedKph: 60,
        headingDeg: 90,
        recordedAt: '2026-10-30T10:00:00Z',
        receivedAt: '2026-10-30T10:00:01Z',
      },
      state: 'MOVING',
      lastContactAt: '2026-10-30T10:00:01Z',
      signalLostAfterMs: 60000,
    };

    it('creates a Vehicle marker with Truck SVG and license plate', () => {
      const handle = createVehicleMarkerElement(mockVehicle);
      expect(handle.element.className).toContain('vehicle-marker-root');
      expect(handle.labelEl.textContent).toBe('29A-99999');
      expect(handle.truckIconWrapper.innerHTML).toContain('<svg');
      expect(handle.truckIconWrapper.innerHTML).toContain('truck-shadow');
    });

    it('updates vehicle state and SVG color dynamically', () => {
      const handle = createVehicleMarkerElement(mockVehicle);
      const position: TripPosition = {
        tripId: 'trip-123',
        latitude: 21.0,
        longitude: 105.8,
        accuracyM: 10,
        speedKph: 0,
        headingDeg: 180,
        recordedAt: '2026-10-30T10:00:00Z',
        receivedAt: '2026-10-30T10:00:01Z',
      };
      const updated: FleetPosition = {
        ...mockVehicle,
        state: 'STOPPED',
        position,
      };

      handle.update(updated);
      expect(handle.truckIconWrapper.innerHTML).toContain('#52c41a');
      expect(handle.labelEl.style.borderColor).toContain('rgb(82, 196, 26)');
    });

    it('generates detailed vehicle popup HTML', () => {
      const html = createVehiclePopupHtml(mockVehicle);
      expect(html).toContain('29A-99999');
      expect(html).toContain('TRP-001');
      expect(html).toContain('Nguyen Van A');
      expect(html).toContain('60 km/h');
      expect(html).toContain('90° (Đông (E))');
    });
  });
});
