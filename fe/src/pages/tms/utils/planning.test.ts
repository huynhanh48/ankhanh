import { describe, expect, it } from 'vitest';
import type { Package as ShipmentPackage } from '@/services/ankhanh/api';
import { isPackagePlannable, packagePlanningIssue } from './planning';

const parcel = (overrides: Partial<ShipmentPackage> = {}): ShipmentPackage =>
  ({
    id: 'package-1',
    trackingNumber: 'PKG-1',
    currentHubId: 'hub-a',
    currentTripId: null,
    assignedRouteId: null,
    status: 'AT_HUB',
    weightKg: '10',
    ...overrides,
  }) as ShipmentPackage;

const trip = { routeId: 'route-1', loadingHubId: 'hub-a' };

describe('packagePlanningIssue', () => {
  it('accepts an eligible package', () => {
    expect(packagePlanningIssue(parcel(), trip)).toBeNull();
    expect(isPackagePlannable(parcel(), trip)).toBe(true);
  });

  it('blocks a package stored at another hub', () => {
    expect(packagePlanningIssue(parcel({ currentHubId: 'hub-b' }), trip)).toBe(
      'Không ở kho chất hàng của chuyến',
    );
  });

  it('blocks a package already on another trip', () => {
    expect(packagePlanningIssue(parcel({ currentTripId: 'trip-9' }), trip)).toBe(
      'Đang nằm trên chuyến khác',
    );
  });

  it('blocks a package assigned to another route', () => {
    expect(
      packagePlanningIssue(parcel({ assignedRouteId: 'route-2' }), trip),
    ).toBe('Đã gán tuyến khác');
  });

  it('blocks statuses that cannot be planned', () => {
    for (const status of ['IN_TRANSIT', 'DELIVERED', 'DAMAGED', 'CANCELLED']) {
      expect(packagePlanningIssue(parcel({ status }), trip)).toBe(
        'Trạng thái không cho xếp chuyến',
      );
    }
  });

  it('blocks a package without weight', () => {
    expect(packagePlanningIssue(parcel({ weightKg: null }), trip)).toBe(
      'Chưa cân khối lượng',
    );
  });

  it('does not filter by hub before a loading hub is known', () => {
    expect(
      packagePlanningIssue(parcel({ currentHubId: 'hub-b' }), {
        routeId: 'route-1',
      }),
    ).toBeNull();
  });
});
