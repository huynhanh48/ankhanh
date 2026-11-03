import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import TrackingPage from './index';

const mocks = vi.hoisted(() => ({
  getPublicTrackingStatus: vi.fn(),
}));

vi.mock('@umijs/max', () => ({
  history: { push: vi.fn() },
  useParams: () => ({ trackingNumber: 'SHP-DEMO-0004' }),
}));

vi.mock('@/services/ankhanh/api', () => ({
  getApiErrorMessage: (_: unknown, fallback: string) => fallback,
  getPublicTrackingStatus: mocks.getPublicTrackingStatus,
}));

const trackingResult = {
  type: 'SHIPMENT' as const,
  trackingNumber: 'SHP-DEMO-0004',
  status: 'DRAFT',
  createdAt: '2026-11-02T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
  packageCount: 0,
  packages: [],
  statusUpdates: [],
};

describe('TrackingPage lookup state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the shipment and stops loading after the lookup succeeds', async () => {
    let resolveLookup!: (value: typeof trackingResult) => void;
    mocks.getPublicTrackingStatus.mockReturnValue(
      new Promise((resolve) => {
        resolveLookup = resolve;
      }),
    );

    const screen = await render(<TrackingPage />);
    await expect
      .element(screen.getByText('Đang tra cứu vận đơn...'))
      .toBeInTheDocument();

    resolveLookup(trackingResult);

    await expect.element(screen.getByText('SHP-DEMO-0004')).toBeInTheDocument();
    await expect
      .element(screen.getByText('Đang tra cứu vận đơn...'))
      .not.toBeInTheDocument();
    expect(mocks.getPublicTrackingStatus).toHaveBeenCalledWith('SHP-DEMO-0004');
  });

  it('shows a lookup error and stops loading after the request fails', async () => {
    mocks.getPublicTrackingStatus.mockRejectedValue(new Error('offline'));

    const screen = await render(<TrackingPage />);

    await expect
      .element(
        screen.getByText('Không thể tra cứu vận đơn. Vui lòng thử lại sau.'),
      )
      .toBeInTheDocument();
    await expect
      .element(screen.getByText('Đang tra cứu vận đơn...'))
      .not.toBeInTheDocument();
  });

  it('shows the empty-package state instead of inventing package tracking data', async () => {
    mocks.getPublicTrackingStatus.mockResolvedValue({
      ...trackingResult,
      status: 'AWAITING_PACKAGES',
    });

    const screen = await render(<TrackingPage />);
    await expect
      .element(
        screen.getByText(
          'Đơn chưa có kiện hàng. Trạng thái sẽ được cập nhật khi kiện được tạo.',
        ),
      )
      .toBeInTheDocument();
  });

  it('shows per-package status, mixed-location notice, and delivery history', async () => {
    mocks.getPublicTrackingStatus.mockResolvedValue({
      ...trackingResult,
      status: 'PARTIALLY_DELIVERED',
      packageCount: 2,
      deliveredCount: 1,
      inTransitCount: 1,
      atHubCount: 0,
      exceptionCount: 1,
      hasMixedLocations: true,
      packages: [
        {
          trackingNumber: 'PKG-1',
          status: 'DELIVERED',
          updatedAt: '2026-11-02T00:00:00.000Z',
          currentHub: null,
          currentTrip: null,
          lastConfirmedLocation: {
            label: 'Đã giao cho người nhận',
            hub: null,
            occurredAt: '2026-11-02T00:00:00.000Z',
          },
          hasException: false,
          timeline: [
            {
              eventType: 'DELIVERED',
              status: 'DELIVERED',
              occurredAt: '2026-11-02T00:00:00.000Z',
              hub: null,
              tripNumber: null,
            },
          ],
        },
        {
          trackingNumber: 'PKG-2',
          status: 'DAMAGED',
          updatedAt: '2026-11-02T00:00:00.000Z',
          currentHub: { code: 'HUB-B', name: 'Hub B' },
          currentTrip: null,
          lastConfirmedLocation: {
            label: 'Hub B',
            hub: { code: 'HUB-B', name: 'Hub B' },
            occurredAt: '2026-11-02T00:00:00.000Z',
          },
          hasException: true,
          timeline: [
            {
              eventType: 'EXCEPTION',
              status: 'DAMAGED',
              occurredAt: '2026-11-02T00:00:00.000Z',
              hub: { code: 'HUB-B', name: 'Hub B' },
              tripNumber: null,
            },
          ],
        },
      ],
    });

    const screen = await render(<TrackingPage />);
    await expect
      .element(screen.getByText('Đã giao 1/2 kiện').first())
      .toBeInTheDocument();
    await expect
      .element(
        screen.getByText('Các kiện đang được vận chuyển qua nhiều chặng'),
      )
      .toBeInTheDocument();
    await expect.element(screen.getByText('PKG-1')).toBeInTheDocument();
    await expect.element(screen.getByText('PKG-2')).toBeInTheDocument();
    await expect
      .element(screen.getByText('Xem lịch sử kiện (1)').first())
      .toBeInTheDocument();
  });
});
