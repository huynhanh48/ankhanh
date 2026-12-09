import { App as AntdApp } from 'antd';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import Page from './index';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  access: {
    canCreateInquiries: true,
    canUpdateInquiries: true,
    canDeleteInquiries: true,
  },
}));
vi.mock('@umijs/max', () => ({ useAccess: () => mocks.access }));
vi.mock('@/services/ankhanh/api', () => ({
  getPublicInquiries: mocks.list,
  getPublicInquiry: mocks.detail,
  createAdminInquiry: mocks.create,
  updatePublicInquiry: mocks.update,
  deletePublicInquiry: mocks.remove,
  getApiErrorMessage: (error: Error) => error.message,
}));
const item = {
  id: 'id',
  type: 'CONSULTATION',
  contactName: 'Khách kiểm thử',
  phone: '0912345678',
  createdAt: '2026-12-08T08:00:00Z',
  notes: 'Số khối: 2.5 m³\nSố kiện: 3\nGhi chú khách',
};
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(mocks.access, {
    canCreateInquiries: true,
    canUpdateInquiries: true,
    canDeleteInquiries: true,
  });
  mocks.list.mockResolvedValue({ items: [item], pagination: { total: 1 } });
  mocks.detail.mockResolvedValue(item);
  mocks.update.mockResolvedValue(item);
  mocks.create.mockResolvedValue({ requestId: 'new' });
});
describe('Admin inquiry page', () => {
  it('edits an existing record without losing cargo measurements or notes', async () => {
    const screen = await render(
      <AntdApp>
        <Page />
      </AntdApp>,
    );
    await screen.getByText('Sửa', { exact: true }).click();
    await expect
      .element(screen.getByRole('textbox', { name: /^Số khối/ }))
      .toHaveValue('2.5');
    await screen
      .getByRole('textbox', { name: /^Công ty/ })
      .fill('Công ty cập nhật');
    await screen.getByRole('button', { name: 'Lưu yêu cầu' }).click();
    await expect.poll(() => mocks.update.mock.calls.length).toBe(1);
    expect(mocks.update.mock.calls[0]).toEqual([
      'id',
      expect.objectContaining({
        companyName: 'Công ty cập nhật',
        volumeCbm: '2.5',
        packageCount: 3,
        notes: 'Ghi chú khách',
      }),
    ]);
  });
  it('hides mutation controls for a read-only user', async () => {
    Object.assign(mocks.access, {
      canCreateInquiries: false,
      canUpdateInquiries: false,
      canDeleteInquiries: false,
    });
    const screen = await render(
      <AntdApp>
        <Page />
      </AntdApp>,
    );
    await expect
      .element(screen.getByText('Khách kiểm thử', { exact: true }))
      .toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Thêm yêu cầu' }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByText('Sửa', { exact: true }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByText('Xóa', { exact: true }))
      .not.toBeInTheDocument();
  });
});
