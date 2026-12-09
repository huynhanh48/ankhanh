import { describe, expect, it } from 'vitest';
import { inquiryFormValues } from './model';

const item = {
  id: 'id',
  type: 'QUOTE' as const,
  contactName: 'Khách',
  phone: '0912345678',
  createdAt: '2026-12-08',
  notes: 'Số khối: 2.500001 m³\nSố kiện: 10\nGiao Hong Kong\nHàng dễ vỡ',
};
describe('inquiry editor', () => {
  it('preserves exact volume, count and multiline customer notes when editing', () => {
    expect(inquiryFormValues(item)).toMatchObject({
      volumeCbm: '2.500001',
      packageCount: 10,
      notes: 'Giao Hong Kong\nHàng dễ vỡ',
    });
  });
  it('leaves ordinary notes intact and handles empty fields', () => {
    expect(
      inquiryFormValues({ ...item, notes: 'Nội dung tư vấn' }),
    ).toMatchObject({
      notes: 'Nội dung tư vấn',
      volumeCbm: undefined,
      packageCount: undefined,
    });
    expect(inquiryFormValues({ ...item, notes: null }).notes).toBe('');
  });
});
