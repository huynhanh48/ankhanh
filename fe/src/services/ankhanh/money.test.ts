import { describe, expect, it } from 'vitest';
import { normalizeMoneyAmount } from './money';

describe('normalizeMoneyAmount', () => {
  it.each([
    ['1000000', '1000000'],
    ['1.000.000', '1000000'],
    ['1,000,000', '1000000'],
    ['1.000.000,50', '1000000.50'],
    ['1000000.50', '1000000.50'],
    ['1000000,50', '1000000.50'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeMoneyAmount(input)).toBe(expected);
  });

  it.each(['1.000.00.0', '1,00,000', 'abc', '1234.567'])(
    'rejects malformed or over-precision amount %s',
    (input) => {
      expect(normalizeMoneyAmount(input)).toBeUndefined();
    },
  );
});
