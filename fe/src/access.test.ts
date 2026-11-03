import { describe, expect, it } from 'vitest';
import access from './access';

describe('access', () => {
  it('allows role management when permission is assigned', () => {
    const initialState = {
      currentUser: {
        permissions: [{ code: 'iam.role.read' }],
      },
    };

    const result = access(initialState);

    expect(result.canReadRoles).toBe(true);
  });

  it('shows inquiry management only when inquiry.read is assigned', () => {
    expect(
      access({ currentUser: { permissions: [{ code: 'inquiry.read' }] } })
        .canReadInquiries,
    ).toBe(true);
    expect(access({ currentUser: { permissions: [] } }).canReadInquiries).toBe(
      false,
    );
  });

  it('shows operational and administration sections only for assigned permissions', () => {
    const result = access({
      currentUser: {
        permissions: [
          { code: 'shipment.read' },
          { code: 'package.read' },
          { code: 'iam.user.read' },
          { code: 'iam.audit.read' },
          { code: 'route.create' },
        ],
      },
    });

    expect(result.canReadShipments).toBe(true);
    expect(result.canReadPackages).toBe(true);
    expect(result.canReadUsers).toBe(true);
    expect(result.canReadAudit).toBe(true);
    expect(result.canReadInquiries).toBe(false);
    expect(result.canReadTms).toBe(true);
    expect(result.canLoadTrips).toBe(false);
    expect(result.canReadHubs).toBe(false);
    expect(result.canShareTripPosition).toBe(false);
  });

  it('allows driver trip view when trip.position.share, trip.read, or tms:manage is assigned', () => {
    expect(
      access({ currentUser: { permissions: [{ code: 'trip.position.share' }] } })
        .canShareTripPosition,
    ).toBe(true);
    expect(
      access({ currentUser: { permissions: [{ code: 'trip.read' }] } })
        .canShareTripPosition,
    ).toBe(true);
    expect(
      access({ currentUser: { permissions: [{ code: 'tms:manage' }] } })
        .canShareTripPosition,
    ).toBe(true);
  });

  it('allows mobile trip scanning with load or unload permission', () => {
    expect(
      access({ currentUser: { permissions: [{ code: 'trip.load' }] } })
        .canLoadTrips,
    ).toBe(true);
    expect(
      access({ currentUser: { permissions: [{ code: 'trip.read' }] } })
        .canLoadTrips,
    ).toBe(false);
    expect(
      access({ currentUser: { permissions: [{ code: 'trip.unload' }] } })
        .canLoadTrips,
    ).toBe(true);
  });

  it('does not infer role management from a role or account name', () => {
    const initialState = {
      currentUser: {
        permissions: [],
      },
    };

    const result = access(initialState);

    expect(result.canReadRoles).toBe(false);
  });

  it('denies access when currentUser is undefined', () => {
    const initialState = {
      currentUser: undefined,
    };

    const result = access(initialState);

    expect(result.canReadRoles).toBeFalsy();
  });

  it('denies access when initialState is undefined', () => {
    const result = access(undefined);

    expect(result.canReadRoles).toBeFalsy();
  });
});
