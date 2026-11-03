import { z } from "zod";

/**
 * Shared server-side table query contract.
 * Client-supplied column names are never passed to the database: only whitelisted
 * keys are mapped to a Prisma orderBy/where fragment.
 */
export type SortOrder = "asc" | "desc";

export const tableSortDto = {
  sortBy: z.string().trim().min(1).max(64).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
};

export type TableSortInput = { sortBy?: string; sortOrder?: SortOrder };

export const DEFAULT_SORT_ORDER: SortOrder = "desc";

export const orderByFrom = <T>(
  input: TableSortInput,
  whitelist: Record<string, (order: SortOrder) => T>,
  fallback: () => T,
): T => {
  const builder = input.sortBy ? whitelist[input.sortBy] : undefined;
  return (builder ?? fallback)(input.sortOrder ?? DEFAULT_SORT_ORDER);
};

const isoDate = z.string().trim().datetime();

export const dateRangeFilter = (from?: string, to?: string) => {
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: new Date(from) } : {}),
    ...(to ? { lte: new Date(to) } : {}),
  };
};

export const optionalIsoDateDto = isoDate.optional();
export const optionalUuidDto = z.string().uuid().optional();
export const optionalSearchDto = z.string().trim().max(128).optional();
