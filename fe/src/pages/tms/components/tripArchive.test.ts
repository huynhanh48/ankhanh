import { describe, expect, it } from 'vitest';
import {
  describeSkippedPurges,
  describeSkippedTrips,
  isTripArchivable,
} from './tripArchive';

describe('isTripArchivable', () => {
  it('accepts finished trips only', () => {
    expect(isTripArchivable({ status: 'CLOSED' })).toBe(true);
    expect(isTripArchivable({ status: 'CANCELLED' })).toBe(true);
  });

  it('refuses trips the Backend would skip', () => {
    for (const status of [
      'DRAFT',
      'PLANNED',
      'LOADING',
      'DEPARTED',
      'ARRIVED',
    ]) {
      expect(isTripArchivable({ status })).toBe(false);
    }
  });
});

describe('describeSkippedTrips', () => {
  it('names each skipped trip with the reason it was refused', () => {
    expect(
      describeSkippedTrips([
        { tripNumber: 'TRIP-1', code: 'TRIP_NOT_ARCHIVABLE' },
        { tripNumber: 'trip-id-2', code: 'NOT_FOUND' },
      ]),
    ).toBe('TRIP-1 (chưa kết thúc), trip-id-2 (không tìm thấy)');
  });

  it('is empty when nothing was skipped', () => {
    expect(describeSkippedTrips([])).toBe('');
  });
});

describe('describeSkippedPurges', () => {
  it('groups the kept trips by the reason the Backend gave', () => {
    expect(
      describeSkippedPurges([
        { tripNumber: 'TRIP-1', code: 'TRIP_HAS_DOCUMENTS' },
        { tripNumber: 'TRIP-2', code: 'TRIP_HAS_POSITIONS' },
        { tripNumber: 'TRIP-3', code: 'TRIP_HAS_POSITIONS' },
      ]),
    ).toBe(
      '1 chuyến còn chứng từ (manifest/phiếu xuất chuyến) (TRIP-1); 2 chuyến còn lịch sử GPS (TRIP-2, TRIP-3)',
    );
  });

  it('leaves the trip numbers out once a reason covers too many trips', () => {
    const skipped = Array.from({ length: 6 }, (_, index) => ({
      tripNumber: `TRIP-${index}`,
      code: 'TRIP_HAS_LOADED_PACKAGES',
    }));
    expect(describeSkippedPurges(skipped)).toBe('6 chuyến còn kiện đã xếp/dỡ');
  });

  it('falls back to the raw code for a reason the screen does not know', () => {
    expect(describeSkippedPurges([{ tripNumber: 'T-9', code: 'WEIRD' }])).toBe(
      '1 chuyến WEIRD (T-9)',
    );
  });

  it('is empty when nothing was skipped', () => {
    expect(describeSkippedPurges([])).toBe('');
  });
});
