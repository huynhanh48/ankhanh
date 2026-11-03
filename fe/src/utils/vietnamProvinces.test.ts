import { describe, expect, it } from 'vitest';
import { findProvinceCoordinates, VIETNAM_PROVINCE_COORDINATES } from './vietnamProvinces';

describe('vietnamProvinces', () => {
  it('has coordinates for major cities and provinces', () => {
    expect(VIETNAM_PROVINCE_COORDINATES['Hà Nội']).toEqual([105.8542, 21.0285]);
    expect(VIETNAM_PROVINCE_COORDINATES['Hồ Chí Minh']).toEqual([106.6297, 10.8231]);
    expect(VIETNAM_PROVINCE_COORDINATES['Đà Nẵng']).toEqual([108.2022, 16.0544]);
  });

  it('resolves coordinates with various prefixes', () => {
    expect(findProvinceCoordinates('Thành phố Hà Nội')).toEqual([105.8542, 21.0285]);
    expect(findProvinceCoordinates('TP. Hồ Chí Minh')).toEqual([106.6297, 10.8231]);
    expect(findProvinceCoordinates('Tỉnh Đồng Nai')).toEqual([107.0397, 11.0664]);
    expect(findProvinceCoordinates('Đà Nẵng')).toEqual([108.2022, 16.0544]);
  });

  it('returns null for missing or unknown province', () => {
    expect(findProvinceCoordinates(undefined)).toBeNull();
    expect(findProvinceCoordinates('')).toBeNull();
    expect(findProvinceCoordinates('Unknown Province')).toBeNull();
  });
});

