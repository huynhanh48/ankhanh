import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import OperationsPage from './index';

const mocks = vi.hoisted(() => ({
  getOperationsSummary: vi.fn(),
}));

vi.mock('@umijs/max', () => ({
  history: { push: vi.fn() },
  useModel: () => ({
    initialState: {
      currentUser: {
        email: 'ops@example.com',
        status: 'ACTIVE',
        roles: [{ id: 'role-1', name: 'Điều hành' }],
        permissions: [
          { code: 'report.read' },
          { code: 'shipment.read' },
          { code: 'package.read' },
          { code: 'wms.hub.read' },
          { code: 'trip.read' },
        ],
      },
    },
  }),
}));

vi.mock('@ant-design/plots', () => ({
  Pie: ({ data }: { data: Array<{ status: string; count: number }> }) => (
    <div data-testid="status-chart">
      {data.map(({ status, count }) => (
        <span key={status}>
          {status}: {count}
        </span>
      ))}
    </div>
  ),
}));

vi.mock('@/services/ankhanh/api', () => ({
  getApiErrorMessage: (_: unknown, fallback: string) => fallback,
  getOperationsSummary: mocks.getOperationsSummary,
}));

describe('OperationsPage dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getOperationsSummary.mockResolvedValue({
      range: { from: null, to: null },
      shipments: { total: 4, byStatus: { DRAFT: 1, IN_TRANSIT: 3 } },
      packages: { total: 10, byStatus: { CREATED: 10 } },
      trips: { total: 2, byStatus: { PLANNED: 1, DEPARTED: 1 } },
      finance: [],
    });
  });

  it('shows backend totals and localized status charts', async () => {
    const screen = await render(<OperationsPage />);

    await expect
      .element(screen.getByText('Đang vận chuyển: 3'))
      .toBeInTheDocument();
    await expect.element(screen.getByText('Nháp: 1')).toBeInTheDocument();
    await expect.element(screen.getByText('Mới tạo: 10')).toBeInTheDocument();
    await expect.element(screen.getByText('Kế hoạch: 1')).toBeInTheDocument();
    await expect
      .element(screen.getByText('Đã xuất bến: 1'))
      .toBeInTheDocument();
    await expect
      .element(screen.getByText(/ops@example\.com/))
      .toBeInTheDocument();
    expect(screen.getByTestId('status-chart').length).toBe(3);
    expect(mocks.getOperationsSummary).toHaveBeenCalledWith({
      from: undefined,
      to: undefined,
    });
  });
});
