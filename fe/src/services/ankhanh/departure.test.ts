import { describe, expect, it } from 'vitest';
import { describeDepartureBlocker, describeDepartureBlockers } from './departure';

describe('describeDepartureBlocker', () => {
  it('translates known blockers to Vietnamese', () => {
    expect(describeDepartureBlocker({ code: 'VEHICLE_OVERLOAD', message: 'Loaded weight exceeds vehicle payload' }))
      .toBe('Tổng khối lượng đã chất vượt tải trọng của xe.');
  });

  it('keeps the server message for an unknown blocker', () => {
    expect(describeDepartureBlocker({ code: 'SOMETHING_NEW', message: 'Server wording' }))
      .toBe('Server wording');
  });

  it('joins several blockers for a tooltip', () => {
    expect(
      describeDepartureBlockers([
        { code: 'MANIFEST_REQUIRED', message: 'A confirmed manifest is required' },
        { code: 'MANIFEST_NOT_CONFIRMED', message: 'Manifest must be confirmed before departure' },
      ]),
    ).toBe('Chưa có manifest đã chốt cho chuyến. · Manifest còn ở trạng thái nháp, cần chốt trước khi xuất bến.');
  });
});
