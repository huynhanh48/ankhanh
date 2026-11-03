import { describe, expect, it } from 'vitest';
import type { TripLoadSummary } from '@/services/ankhanh/api';
import { loadingProgress } from './progress';

const summary: TripLoadSummary = {
  tripId: 'trip-1',
  status: 'LOADING',
  planVersion: 1,
  vehicleId: 'vehicle-1',
  maxPayloadKg: '1000',
  plannedCount: 4,
  remainingCount: 1,
  totalCount: 4,
  loadedCount: 3,
  unloadedCount: 0,
  plannedWeightKg: '400',
  loadedWeightKg: '300',
  totalWeightKg: '400',
  remainingPayloadKg: '700',
};

describe('loadingProgress', () => {
  it('uses the trip plan as denominator in loading mode', () => {
    expect(loadingProgress(summary, 'load')).toMatchObject({
      countDone: 3,
      countTotal: 4,
      countPercent: 75,
      weightDoneKg: 300,
      weightTotalKg: 400,
      weightPercent: 75,
      countLabel: '3/4 kiện',
    });
  });

  it('counts unloaded packages in unloading mode', () => {
    const unloading = { ...summary, unloadedCount: 4, totalWeightKg: '400' };
    expect(loadingProgress(unloading, 'unload')).toMatchObject({
      countDone: 4,
      countPercent: 100,
      countLabel: '4/4 kiện',
    });
  });

  it('never reports progress without a plan', () => {
    const empty = { ...summary, plannedCount: 0, loadedCount: 0, loadedWeightKg: '0', totalWeightKg: '0' };
    expect(loadingProgress(empty, 'load')).toMatchObject({
      countPercent: 0,
      weightPercent: 0,
    });
  });

  it('caps the percentage at 100 when more is scanned than planned', () => {
    const extra = { ...summary, plannedCount: 2, loadedCount: 3, loadedWeightKg: '900', totalWeightKg: '400' };
    expect(loadingProgress(extra, 'load')).toMatchObject({
      countPercent: 100,
      weightPercent: 100,
    });
  });
});
