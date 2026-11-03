import type { SorterResult } from 'antd/es/table/interface';

export type SortOrder = 'asc' | 'desc';
export type SortState = { sortBy?: string; sortOrder?: SortOrder };

/**
 * Shared bridge between antd table headers and the backend list API.
 * Only the column key is sent; the backend maps it through its own whitelist.
 */
export const sortStateFromAntd = <T,>(
  sorter: SorterResult<T> | SorterResult<T>[],
  extra: { action?: string },
  fallback: SortState,
): SortState | undefined => {
  if (extra.action !== 'sort') return undefined;
  const single = Array.isArray(sorter) ? sorter[0] : sorter;
  return {
    sortBy: single?.order
      ? ((single.columnKey as string | undefined) ??
        (single.field as string | undefined))
      : fallback.sortBy,
    sortOrder: single?.order
      ? single.order === 'ascend'
        ? 'asc'
        : 'desc'
      : fallback.sortOrder,
  };
};
