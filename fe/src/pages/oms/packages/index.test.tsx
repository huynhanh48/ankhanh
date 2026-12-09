import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { App as AntdApp } from 'antd';
import PackagesPage from './index';

const mocks = vi.hoisted(() => ({
  getPackages: vi.fn(),
  getHubs: vi.fn(),
  getPackage: vi.fn(),
  getPackageEvents: vi.fn(),
  getShipments: vi.fn(),
  getShipment: vi.fn(),
  createPackage: vi.fn(),
  fetchPackagesExcel: vi.fn(),
  downloadFile: vi.fn(),
  fetchPackageLabelsPdf: vi.fn(),
  archivePackages: vi.fn(),
  restorePackages: vi.fn(),
  updatePackage: vi.fn(),
}));

vi.mock('@umijs/max', () => ({
  useModel: () => ({
    initialState: {
      currentUser: {
        id: 'u1',
        permissions: [
          { code: 'package.read' },
          { code: 'package.create' },
          { code: 'wms.hub.read' },
        ],
      },
    },
  }),
}));

vi.mock('@/services/ankhanh/api', () => ({
  getPackages: mocks.getPackages,
  getHubs: mocks.getHubs,
  getPackage: mocks.getPackage,
  getPackageEvents: mocks.getPackageEvents,
  getShipments: mocks.getShipments,
  getShipment: mocks.getShipment,
  createPackage: mocks.createPackage,
  fetchPackagesExcel: mocks.fetchPackagesExcel,
  fetchPackageLabelsPdf: mocks.fetchPackageLabelsPdf,
  archivePackages: mocks.archivePackages,
  restorePackages: mocks.restorePackages,
  updatePackage: mocks.updatePackage,
  getHubLocations: vi.fn(),
  updatePackageMeasurements: vi.fn(),
  fetchShipmentDocumentPdf: vi.fn(),
  getApiErrorMessage: (_: unknown, fallback: string) => fallback,
}));

vi.mock('@/services/ankhanh/download', () => ({
  downloadFile: mocks.downloadFile,
  openDocument: async (request: () => Promise<unknown>) => request(),
}));

vi.mock('@ant-design/pro-components', () => ({
  PageContainer: ({ children, title, extra }: any) => (
    <div data-testid="page-container">
      <h1>{title}</h1>
      <div data-testid="page-extra">{extra}</div>
      {children}
    </div>
  ),
  ProTable: ({ columns, dataSource, rowSelection }: any) => (
    <div data-testid="pro-table">
      <div data-testid="column-headers">
        {columns.map((col: any) => (
          <span key={col.key || col.dataIndex} data-testid={`col-${col.key || col.dataIndex}`}>
            {col.title}
          </span>
        ))}
      </div>
      <div data-testid="table-rows">
        {dataSource?.map((item: any) => (
          <div key={item.id} data-testid={`row-${item.id}`}>
            {rowSelection ? <input type="checkbox" aria-label={`Chọn ${item.trackingNumber}`}
              checked={rowSelection.selectedRowKeys.includes(item.id)}
              onChange={(event) => rowSelection.onChange(event.target.checked ? [...rowSelection.selectedRowKeys, item.id] : rowSelection.selectedRowKeys.filter((id: string) => id !== item.id))} /> : null}
            {item.trackingNumber}
          </div>
        ))}
      </div>
    </div>
  ),
}));

describe('PackagesPage column customization and filters', () => {
  it('offers a package Excel download', async () => {
    const screen = await render(<AntdApp><PackagesPage /></AntdApp>);
    await screen.getByRole('button', { name: 'Xuất Excel tất cả' }).click();
    await expect.poll(() => mocks.downloadFile.mock.calls.length).toBe(1);
    expect(mocks.downloadFile.mock.calls[0]?.[1]).toBe('kien-hang.xlsx');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.downloadFile.mockImplementation(async (load: () => Promise<unknown>) => load());
    mocks.fetchPackagesExcel.mockResolvedValue(new Blob());
    mocks.getPackages.mockResolvedValue({
      items: [
        {
          id: 'pkg-1',
          trackingNumber: 'PKG-1111',
          status: 'AT_HUB',
          weightKg: '15',
          lengthCm: '20',
          widthCm: '20',
          heightCm: '20',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 10,
    });
    mocks.getHubs.mockResolvedValue({ items: [{ id: 'hub-1', name: 'Hub A' }] });
    mocks.getShipments.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25 });
    mocks.getShipment.mockResolvedValue({
      id: 'shipment-id',
      trackingNumber: 'MO-1',
      recipient: { name: 'Nguyen Van A' },
      packages: [],
    });
    mocks.getPackage.mockResolvedValue({
      id: 'package-id',
      trackingNumber: 'PKG-1',
      status: 'CREATED',
      shipment: { id: 'shipment-id', trackingNumber: 'MO-1' },
      createdAt: '2026-11-03T00:00:00.000Z',
    });
    mocks.getPackageEvents.mockResolvedValue([]);
    mocks.createPackage.mockResolvedValue({
      id: 'package-id',
      trackingNumber: 'PKG-1',
      status: 'CREATED',
    });
    mocks.fetchPackageLabelsPdf.mockResolvedValue(new Blob());
  });

  it('exports only checked package ids, and exports all when unchecked', async () => {
    const screen = await render(<AntdApp><PackagesPage /></AntdApp>);
    await screen.getByRole('checkbox', { name: 'Chọn PKG-1111' }).click();
    await screen.getByRole('button', { name: 'Xuất Excel (1 kiện đã chọn)' }).click();
    await expect.poll(() => mocks.fetchPackagesExcel.mock.calls.length).toBe(1);
    expect(mocks.fetchPackagesExcel.mock.calls[0]).toEqual([{}, ['pkg-1']]);
    await screen.getByRole('checkbox', { name: 'Chọn PKG-1111' }).click();
    await screen.getByRole('button', { name: 'Xuất Excel tất cả' }).click();
    await expect.poll(() => mocks.fetchPackagesExcel.mock.calls.length).toBe(2);
    expect(mocks.fetchPackagesExcel.mock.calls[1]?.[1]).toBeUndefined();
  });

  it('renders default columns without weight and dimensions, and shows "Bộ lọc & cột" button', async () => {
    const screen = await render(
      <AntdApp>
        <PackagesPage />
      </AntdApp>,
    );

    // Default columns must be visible
    await expect.element(screen.getByTestId('col-trackingNumber')).toBeInTheDocument();
    await expect.element(screen.getByTestId('col-shipmentNumber')).toBeInTheDocument();
    await expect.element(screen.getByTestId('col-currentHub')).toBeInTheDocument();
    await expect.element(screen.getByTestId('col-status')).toBeInTheDocument();
    await expect.element(screen.getByTestId('col-print')).toBeInTheDocument();

    // Weight and Dimensions columns should NOT be visible by default
    await expect.element(screen.getByTestId('col-weightKg')).not.toBeInTheDocument();
    await expect.element(screen.getByTestId('col-dimensions')).not.toBeInTheDocument();

    // "Bộ lọc & cột" button must be rendered
    const filterBtn = screen.getByRole('button', { name: /Bộ lọc & cột/i });
    await expect.element(filterBtn).toBeInTheDocument();

    // Clicking "Bộ lọc & cột" opens the settings modal
    await filterBtn.click();
    await expect.element(screen.getByText('Tùy chỉnh bộ lọc và cột')).toBeInTheDocument();
    await expect.element(screen.getByText('Khổ in tem (mm)')).toBeInTheDocument();
    await expect.element(screen.getByText('Cột bổ sung')).toBeInTheDocument();
  });

  it('selects a shipment instead of treating its tracking code as a UUID', async () => {
    const shipmentId = 'c4ce7961-a375-4c36-a69a-14cce05e7e5c';
    mocks.getShipments.mockResolvedValue({
      items: [{
        id: shipmentId,
        trackingNumber: 'MO-1',
        recipient: { name: 'Nguyen Van A' },
        packages: [],
      }],
      total: 1,
      page: 1,
      pageSize: 25,
    });

    const screen = await render(
      <AntdApp>
        <PackagesPage />
      </AntdApp>,
    );
    await screen.getByRole('button', { name: /Tạo kiện/i }).first().click();
    await expect.element(screen.getByText('Đơn vận chuyển')).toBeInTheDocument();
    await expect.element(screen.getByText('Tìm mã đơn vận chuyển')).toBeInTheDocument();
    await expect
      .element(screen.getByText('Mã định danh đơn vận chuyển'))
      .not.toBeInTheDocument();
    await screen.getByRole('combobox').first().click();
    await screen.getByText('MO-1 · Nguyen Van A').click();
    await screen.getByRole('textbox', { name: 'Thể tích khai báo (m³)' }).fill('0.125');
    await screen.getByRole('button', { name: /Tạo kiện/i }).last().click();

    await expect.poll(() =>
      mocks.createPackage.mock.calls.some(
        ([id, input]) => id === shipmentId && input.volumeCbm === '0.125',
      ),
    ).toBe(true);
  });

  it('finds an order by tracking code and prints labels for every package in it', async () => {
    const shipmentId = 'c4ce7961-a375-4c36-a69a-14cce05e7e5c';
    const firstPackageId = 'd4ce7961-a375-4c36-a69a-14cce05e7e5c';
    const secondPackageId = 'e4ce7961-a375-4c36-a69a-14cce05e7e5c';
    mocks.getShipments.mockResolvedValue({
      items: [{
        id: shipmentId,
        trackingNumber: 'MO-1',
        recipient: { name: 'Nguyen Van A' },
        packages: [],
      }],
      total: 1,
      page: 1,
      pageSize: 100,
    });
    mocks.getShipment.mockResolvedValue({
      id: shipmentId,
      trackingNumber: 'MO-1',
      recipient: { name: 'Nguyen Van A' },
      packages: [{ id: firstPackageId }, { id: secondPackageId }],
    });

    const screen = await render(<PackagesPage />);
    await screen
      .getByPlaceholder('Mã kiện, mã đơn vận chuyển hoặc mô tả')
      .fill('MO-1');
    await screen.getByRole('button', { name: /Tìm/i }).click();

    await expect
      .element(screen.getByText('Kiện thuộc đơn MO-1'))
      .toBeInTheDocument();
    await screen
      .getByRole('button', { name: /In tem toàn bộ kiện \(2\)/i })
      .click();

    await expect.poll(() =>
      mocks.fetchPackageLabelsPdf.mock.calls.some(
        ([ids]) =>
          ids.length === 2 &&
          ids.includes(firstPackageId) &&
          ids.includes(secondPackageId),
      ),
    ).toBe(true);
  });
});
