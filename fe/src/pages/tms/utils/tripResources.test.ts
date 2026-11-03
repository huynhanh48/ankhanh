import { describe, expect, it } from 'vitest';
import type {
  AvailableDriver,
  AvailableVehicle,
  ConflictTrip,
  ResourceAvailabilityState,
} from '@/services/ankhanh/api';
import {
  conflictActionHint,
  countByState,
  describeConflict,
  driverLabel,
  formatDateTime,
  isSelectable,
  isWaiting,
  MODE_LABEL,
  REASON_LABEL,
  type ResourceAvailability,
  resourceOptionLabel,
  STATE_COLOR,
  STATE_LABEL,
  tripStatusLabel,
  vehicleLabel,
} from './tripResources';

/** Any Vietnamese diacritic shows the text was written for the operator, not copied from a code. */
const VIETNAMESE =
  /[àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

const reasonCodes = [
  'VEHICLE_BUSY',
  'DRIVER_BUSY',
  'SCHEDULE_CONFLICT',
  'RESOURCE_NOT_READY',
  'VEHICLE_WRONG_HUB',
  'VEHICLE_INACTIVE',
  'DRIVER_INACTIVE',
];

const availability = (
  overrides: Partial<ResourceAvailability> = {},
): ResourceAvailability => ({
  state: 'AVAILABLE',
  reasonCode: null,
  blockingTrip: null,
  conflicts: [],
  ...overrides,
});

const blockingTrip: ConflictTrip = {
  tripId: 'trip-1',
  tripNumber: 'C01',
  status: 'DEPARTED',
  originHubId: 'hub-a',
  destinationHubId: 'hub-b',
  resourceState: 'READY',
  // Không có hậu tố Z: giờ hiển thị không phụ thuộc múi giờ của máy chạy test.
  window: { from: '2026-10-30T06:00:00', to: '2026-10-30T10:00:00' },
  overdue: false,
};

/** Chuyến đã quá hạn hoàn thành (ví dụ chuyến cũ chưa được xác nhận đến). */
const overdueTrip: ConflictTrip = {
  ...blockingTrip,
  tripNumber: 'C00',
  status: 'DEPARTED',
  window: { from: '2026-10-29T01:59:00', to: '2026-10-29T02:04:00' },
  overdue: true,
};

describe('REASON_LABEL', () => {
  it('covers every reason code the Backend sends, in Vietnamese', () => {
    for (const code of reasonCodes) {
      const label = REASON_LABEL[code];
      expect(label, code).toBeTruthy();
      expect(label.trim(), code).not.toBe('');
      expect(label, code).not.toBe(code);
      expect(VIETNAMESE.test(label), `${code} = ${label}`).toBe(true);
    }
  });
});

describe('STATE_LABEL / STATE_COLOR / MODE_LABEL', () => {
  const states: ResourceAvailabilityState[] = [
    'AVAILABLE',
    'WAITING',
    'BUSY',
    'SCHEDULE_CONFLICT',
    'WRONG_HUB',
    'INACTIVE',
  ];

  const expectedLabel: Record<ResourceAvailabilityState, string> = {
    AVAILABLE: 'Khả dụng',
    WAITING: 'Chờ chuyến trước',
    BUSY: 'Đang bận',
    SCHEDULE_CONFLICT: 'Trùng lịch',
    WRONG_HUB: 'Sai Hub',
    INACTIVE: 'Ngừng hoạt động',
  };

  it('labels every availability state in Vietnamese', () => {
    expect(Object.keys(STATE_LABEL).sort()).toEqual([...states].sort());
    for (const state of states) {
      const label = STATE_LABEL[state];
      expect(label, state).toBeTruthy();
      expect(label, state).not.toBe(state);
      expect(label.trim(), state).not.toBe('');
      expect(label, state).not.toMatch(/^[A-Z_]+$/);
      expect(label, state).toBe(expectedLabel[state]);
    }
  });

  it('gives every state a colour', () => {
    for (const state of states) {
      expect(STATE_COLOR[state], state).toBeTruthy();
      expect(STATE_COLOR[state].trim(), state).not.toBe('');
    }
  });

  it('labels both resource modes in Vietnamese', () => {
    expect(Object.keys(MODE_LABEL).sort()).toEqual(['READY', 'WAITING']);
    for (const mode of ['READY', 'WAITING'] as const) {
      expect(MODE_LABEL[mode], mode).toBeTruthy();
      expect(VIETNAMESE.test(MODE_LABEL[mode]), mode).toBe(true);
    }
  });
});

describe('isSelectable / isWaiting', () => {
  const cases: Array<
    [ResourceAvailabilityState, { selectable: boolean; waiting: boolean }]
  > = [
    ['AVAILABLE', { selectable: true, waiting: false }],
    ['WAITING', { selectable: true, waiting: true }],
    ['BUSY', { selectable: false, waiting: true }],
    ['SCHEDULE_CONFLICT', { selectable: false, waiting: false }],
    ['WRONG_HUB', { selectable: false, waiting: false }],
    ['INACTIVE', { selectable: false, waiting: false }],
  ];

  it('separates resources that can be picked now from those only queued behind a trip', () => {
    for (const [state, expected] of cases) {
      expect(isSelectable(availability({ state })), state).toBe(
        expected.selectable,
      );
      expect(isWaiting(availability({ state })), state).toBe(expected.waiting);
    }
  });
});

describe('describeConflict', () => {
  it('names the blocking trip, its Vietnamese status and when it frees the resource', () => {
    const text = describeConflict({
      state: 'BUSY',
      reasonCode: 'VEHICLE_BUSY',
      blockingTrip,
    });

    expect(text).toContain(REASON_LABEL.VEHICLE_BUSY);
    expect(text).toContain('C01');
    expect(text).toContain(tripStatusLabel('DEPARTED'));
    expect(text).toContain(formatDateTime(blockingTrip.window.to));
    expect(text).toContain('30/10/2026');
  });

  it('falls back to the state label when the Backend sends no reason code', () => {
    const text = describeConflict({
      state: 'SCHEDULE_CONFLICT',
      reasonCode: null,
      blockingTrip,
    });

    expect(text).toContain(STATE_LABEL.SCHEDULE_CONFLICT);
    expect(text).toContain('C01');
  });

  it('explains a refusal by the reason code when no blocking trip is attached', () => {
    expect(
      describeConflict({
        state: 'WRONG_HUB',
        reasonCode: 'VEHICLE_WRONG_HUB',
        blockingTrip: null,
      }),
    ).toBe(REASON_LABEL.VEHICLE_WRONG_HUB);
    expect(
      describeConflict({
        state: 'INACTIVE',
        reasonCode: 'DRIVER_INACTIVE',
        blockingTrip: null,
      }),
    ).toBe(REASON_LABEL.DRIVER_INACTIVE);
  });

  it('says nothing about an available resource', () => {
    expect(describeConflict(availability())).toBeNull();
  });
});

describe('resourceOptionLabel', () => {
  it('marks an available resource as usable', () => {
    const label = resourceOptionLabel({ label: '51C-12345' }, availability());

    expect(label).toContain('51C-12345');
    expect(label).toContain('Khả dụng');
  });

  it('carries the conflict reason of a busy resource', () => {
    const label = resourceOptionLabel(
      { label: '51C-12345' },
      availability({ state: 'BUSY', reasonCode: 'VEHICLE_BUSY', blockingTrip }),
    );

    expect(label).toContain('51C-12345');
    expect(label).toContain(REASON_LABEL.VEHICLE_BUSY);
    expect(label).toContain('C01');
  });

  it('falls back to the state label when the resource has no reason at all', () => {
    const label = resourceOptionLabel(
      { label: 'TX01' },
      availability({ state: 'INACTIVE', reasonCode: null, blockingTrip: null }),
    );

    expect(label).toBe(`TX01 · ${STATE_LABEL.INACTIVE}`);
  });
});

describe('describeConflict với chuyến quá hạn', () => {
  it('nói rõ chuyến đã quá hạn hoàn thành thay vì "dự kiến xong" một giờ trong quá khứ', () => {
    const text = describeConflict({
      state: 'BUSY',
      reasonCode: 'VEHICLE_BUSY',
      blockingTrip: overdueTrip,
    });

    expect(text).toContain('C00');
    expect(text).toContain('đã quá hạn hoàn thành');
    expect(text).not.toContain('dự kiến xong');
  });

  it('vẫn dùng "dự kiến xong" cho chuyến còn trong cửa sổ kế hoạch', () => {
    const text = describeConflict({
      state: 'BUSY',
      reasonCode: 'VEHICLE_BUSY',
      blockingTrip,
    });
    expect(text).toContain('dự kiến xong');
    expect(text).not.toContain('quá hạn');
  });
});

describe('conflictActionHint', () => {
  it('hướng dẫn xác nhận đến/đóng chuyến khi chuyến chặn đã quá hạn', () => {
    expect(conflictActionHint(overdueTrip)).toContain('quá hạn');
    expect(conflictActionHint(overdueTrip)).toContain('C00');
  });

  it('hướng dẫn hoàn thành chuyến đã lập trước khi chuyến chặn chỉ ở trạng thái PLANNED', () => {
    const hint = conflictActionHint({ ...blockingTrip, status: 'PLANNED' });
    expect(hint).toContain('lập trước');
  });

  it('không có chuyến chặn thì không có hướng dẫn', () => {
    expect(conflictActionHint(null)).toBeNull();
  });
});

describe('countByState', () => {
  it('counts each state and keeps zeroes for the states that are absent', () => {
    const counts = countByState([
      availability({ state: 'AVAILABLE' }),
      availability({ state: 'AVAILABLE' }),
      availability({ state: 'BUSY' }),
      availability({ state: 'WAITING' }),
      availability({ state: 'INACTIVE' }),
    ]);

    expect(counts).toEqual({
      AVAILABLE: 2,
      WAITING: 1,
      BUSY: 1,
      SCHEDULE_CONFLICT: 0,
      WRONG_HUB: 0,
      INACTIVE: 1,
    });
    expect(countByState([])).toEqual({
      AVAILABLE: 0,
      WAITING: 0,
      BUSY: 0,
      SCHEDULE_CONFLICT: 0,
      WRONG_HUB: 0,
      INACTIVE: 0,
    });
  });
});

describe('vehicleLabel / driverLabel', () => {
  it('shows the plate number with the payload limit and the driver with their code', () => {
    const vehicle = {
      plateNumber: '51C-12345',
      maxPayloadKg: '3500',
    } as AvailableVehicle;
    const driver = {
      fullName: 'Nguyễn Văn A',
      code: 'TX01',
    } as AvailableDriver;

    expect(vehicleLabel(vehicle)).toBe('51C-12345 · tải trọng 3500 kg');
    expect(driverLabel(driver)).toBe('Nguyễn Văn A (TX01)');
  });
});
