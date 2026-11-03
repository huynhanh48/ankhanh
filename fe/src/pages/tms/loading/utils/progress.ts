import type { TripLoadSummary } from '@/services/ankhanh/api';

export type LoadingProgress = {
  countDone: number;
  countTotal: number;
  countPercent: number;
  weightDoneKg: number;
  weightTotalKg: number;
  weightPercent: number;
  countLabel: string;
};

const percent = (done: number, total: number): number => {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((done / total) * 100));
};

/**
 * Progress for one loading or unloading session. Counts and weights always use the trip plan
 * (plannedCount / plannedWeightKg) as the denominator so the bar matches departure readiness.
 */
export const loadingProgress = (
  summary: TripLoadSummary,
  mode: 'load' | 'unload' = 'load',
): LoadingProgress => {
  const countDone = mode === 'load' ? summary.loadedCount : summary.unloadedCount;
  const weightDoneKg =
    mode === 'load' ? Number(summary.loadedWeightKg) : Number(summary.totalWeightKg);
  const weightTotalKg = Number(summary.totalWeightKg);
  return {
    countDone,
    countTotal: summary.plannedCount,
    countPercent: percent(countDone, summary.plannedCount),
    weightDoneKg,
    weightTotalKg,
    weightPercent: percent(weightDoneKg, weightTotalKg),
    countLabel: `${countDone}/${summary.plannedCount} kiện`,
  };
};
