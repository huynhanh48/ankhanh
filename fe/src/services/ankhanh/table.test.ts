import { describe, expect, it } from 'vitest';
import { sortStateFromAntd } from './table';

const fallback = { sortBy: 'createdAt', sortOrder: 'desc' as const };

describe('sortStateFromAntd', () => {
  it('maps an ascending header click to the column key', () => {
    expect(
      sortStateFromAntd(
        { columnKey: 'tripNumber', order: 'ascend' } as never,
        { action: 'sort' },
        fallback,
      ),
    ).toEqual({ sortBy: 'tripNumber', sortOrder: 'asc' });
  });

  it('maps a descending header click to desc', () => {
    expect(
      sortStateFromAntd(
        { columnKey: 'status', order: 'descend' } as never,
        { action: 'sort' },
        fallback,
      ),
    ).toEqual({ sortBy: 'status', sortOrder: 'desc' });
  });

  it('falls back to the default sort when the sorter is cleared', () => {
    expect(
      sortStateFromAntd(
        { columnKey: 'status', order: undefined } as never,
        { action: 'sort' },
        fallback,
      ),
    ).toEqual(fallback);
  });

  it('ignores non-sort table actions', () => {
    expect(
      sortStateFromAntd({ columnKey: 'status', order: 'ascend' } as never, { action: 'paginate' }, fallback),
    ).toBeUndefined();
  });
});
