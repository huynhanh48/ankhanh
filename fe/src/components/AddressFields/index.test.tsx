import React, { useState } from 'react';
import { App } from 'antd';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import AddressFields, { type AddressValue } from './index';

vi.mock('@/services/ankhanh/api', () => ({
  getAddressProvinces: async () => ({ items: [] }),
  getAddressWards: async () => ({ items: [] }),
  getApiErrorMessage: (_: unknown, fallback: string) => fallback,
}));

function InternationalForm({ international = true }: { international?: boolean }) {
  const [value, setValue] = useState<AddressValue>({ international });
  return <App><AddressFields allowInternational value={value} onChange={setValue} /><output>{JSON.stringify(value)}</output></App>;
}

describe('International address entry', () => {
  it('switches from Vietnam to foreign entry and accepts Bangkok and its district', async () => {
    const screen = await render(<InternationalForm international={false} />);
    await screen.getByRole('combobox', { name: 'Loại địa chỉ: Việt Nam hoặc nước ngoài' }).click();
    await screen.getByText('Nước ngoài — nhập thành phố/quận/phường').click();
    await screen.getByRole('textbox', { name: 'Quốc gia' }).fill('Thái Lan');
    await screen.getByPlaceholder('Địa chỉ đầy đủ: đường, thành phố/bang, mã bưu chính').fill('123 Sukhumvit');
    await screen.getByRole('textbox', { name: 'Thành phố hoặc tỉnh nước ngoài' }).fill('Bangkok');
    await screen.getByRole('textbox', { name: 'Quận huyện phường nước ngoài' }).fill('Watthana');
    await expect.element(screen.getByRole('textbox', { name: 'Thành phố hoặc tỉnh nước ngoài' })).toHaveValue('Bangkok');
    await expect.element(screen.getByRole('textbox', { name: 'Quận huyện phường nước ngoài' })).toHaveValue('Watthana');
    await expect.element(screen.getByText('Chọn phường, xã')).not.toBeInTheDocument();
  });

  it('accepts foreign country and full address without Vietnam province/ward fields', async () => {
    const screen = await render(<InternationalForm />);
    await screen.getByRole('textbox', { name: 'Quốc gia' }).fill('Japan');
    await screen.getByPlaceholder('Địa chỉ đầy đủ: đường, thành phố/bang, mã bưu chính').fill('1 Chiyoda, Tokyo 100-0001');
    await expect.element(screen.getByRole('status')).toHaveTextContent(JSON.stringify({ international: true, country: 'Japan', addressLine: '1 Chiyoda, Tokyo 100-0001' }));
    await expect.element(screen.getByText('Chọn tỉnh, thành')).not.toBeInTheDocument();
  });
});
