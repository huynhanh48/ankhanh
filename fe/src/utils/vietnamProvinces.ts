/**
 * Mapping of Vietnam provinces / municipalities to approximate center coordinates [longitude, latitude].
 * Useful for anchoring maps immediately when a province is chosen.
 */
export const VIETNAM_PROVINCE_COORDINATES: Record<string, [number, number]> = {
  'Hà Nội': [105.8542, 21.0285],
  'Hồ Chí Minh': [106.6297, 10.8231],
  'Đà Nẵng': [108.2022, 16.0544],
  'Hải Phòng': [106.6881, 20.8449],
  'Cần Thơ': [105.7469, 10.0452],
  'An Giang': [105.1259, 10.5216],
  'Bà Rịa - Vũng Tàu': [107.2429, 10.5425],
  'Bắc Giang': [106.1946, 21.2731],
  'Bắc Kạn': [105.8348, 22.147],
  'Bạc Liêu': [105.7244, 9.2941],
  'Bắc Ninh': [106.0763, 21.1861],
  'Bến Tre': [106.3759, 10.2433],
  'Bình Định': [109.0526, 14.1667],
  'Bình Dương': [106.6334, 11.1601],
  'Bình Phước': [106.9048, 11.7511],
  'Bình Thuận': [108.1069, 11.0903],
  'Cà Mau': [105.15, 9.1769],
  'Cao Bằng': [105.9723, 22.6667],
  'Đắk Lắk': [108.2378, 12.71],
  'Đắk Nông': [107.6899, 12.004],
  'Điện Biên': [103.0234, 21.3853],
  'Đồng Nai': [107.0397, 11.0664],
  'Đồng Tháp': [105.6811, 10.4578],
  'Gia Lai': [108.0, 13.9833],
  'Hà Giang': [104.9833, 22.8333],
  'Hà Nam': [105.9167, 20.5833],
  'Hà Tĩnh': [105.9, 18.3333],
  'Hải Dương': [106.3167, 20.9333],
  'Hậu Giang': [105.4667, 9.7833],
  'Hòa Bình': [105.3333, 20.8167],
  'Hưng Yên': [106.05, 20.65],
  'Khánh Hòa': [109.1967, 12.2388],
  'Kiên Giang': [105.0833, 10.0167],
  'Kon Tum': [108.0, 14.35],
  'Lai Châu': [103.4667, 22.4],
  'Lâm Đồng': [108.4419, 11.9404],
  'Lạng Sơn': [106.75, 21.85],
  'Lào Cai': [103.9667, 22.4833],
  'Long An': [106.4, 10.5333],
  'Nam Định': [106.1667, 20.4167],
  'Nghệ An': [105.6833, 18.6667],
  'Ninh Bình': [105.9833, 20.25],
  'Ninh Thuận': [108.9833, 11.5667],
  'Phú Thọ': [105.2167, 21.3167],
  'Phú Yên': [109.3, 13.0833],
  'Quảng Bình': [106.6, 17.4833],
  'Quảng Nam': [108.3333, 15.5667],
  'Quảng Ngãi': [108.8, 15.1167],
  'Quảng Ninh': [107.0833, 20.95],
  'Quảng Trị': [107.1833, 16.8167],
  'Sóc Trăng': [105.9667, 9.6],
  'Sơn La': [103.9, 21.3167],
  'Tây Ninh': [106.1, 11.3],
  'Thái Bình': [106.3333, 20.45],
  'Thái Nguyên': [105.8333, 21.5833],
  'Thanh Hóa': [105.7833, 19.8],
  'Thừa Thiên Huế': [107.5833, 16.4667],
  'Tiền Giang': [106.35, 10.35],
  'Trà Vinh': [106.3333, 9.9333],
  'Tuyên Quang': [105.2167, 21.8167],
  'Vĩnh Long': [105.9667, 10.25],
  'Vĩnh Phúc': [105.6, 21.3],
  'Yên Bái': [104.8667, 21.7],
};

const normalizeName = (name: string): string =>
  name
    .replace(/^(Tỉnh|Thành phố|TP\.)\s+/i, '')
    .trim()
    .toLowerCase();

/**
 * Find coordinates [lng, lat] for a province by its name or code.
 */
export const findProvinceCoordinates = (nameOrCode?: string): [number, number] | null => {
  if (!nameOrCode) return null;
  const clean = normalizeName(nameOrCode);
  for (const [key, coords] of Object.entries(VIETNAM_PROVINCE_COORDINATES)) {
    if (normalizeName(key) === clean || clean.includes(normalizeName(key))) {
      return coords;
    }
  }
  return null;
};

