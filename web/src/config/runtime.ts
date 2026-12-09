function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, '');
}

const text = (value: unknown): string => String(value || '').trim();

const brand = {
  displayName: text(process.env.NEXT_PUBLIC_BRAND_NAME) || 'AN KHÁNH LOGISTICS',
  legalName: text(process.env.NEXT_PUBLIC_LEGAL_NAME) || 'CÔNG TY TNHH GIAO NHẬN QUỐC TẾ AN KHÁNH',
  taxCode: text(process.env.NEXT_PUBLIC_TAX_CODE) || '0109876543',
  hotline: text(process.env.NEXT_PUBLIC_HOTLINE) || '0982 090 888',
  contactEmail: text(process.env.NEXT_PUBLIC_CONTACT_EMAIL) || 'contact@ankhanhlogistics.vn',
  dispatchEmail: text(process.env.NEXT_PUBLIC_DISPATCH_EMAIL) || 'dispatch@ankhanhlogistics.vn',
  headquarters: text(process.env.NEXT_PUBLIC_HEADQUARTERS) || 'Số 17, đường Xóm Trên, thôn Song Mai Đoài, Xã Sóc Sơn, Thành phố Hà Nội, Việt Nam',
  businessHours: text(process.env.NEXT_PUBLIC_BUSINESS_HOURS) || 'Thứ 2 - Thứ 7, 07:30 - 18:30',
  quoteHotline: '0975 473 788',
  hcmWarehouse: '340/12 Liên Khu 4 - 5, Khu phố 4, Phường Bình Tân, Thành phố Hồ Chí Minh, Việt Nam.',
  logoUrl: text(process.env.NEXT_PUBLIC_LOGO_URL) || '/ankhanh_logo.jpg',
};

export const runtimeConfig = {
  apiBaseUrl: normalizeBaseUrl(text(process.env.NEXT_PUBLIC_API_BASE_URL)),
  adminPortalUrl: text(process.env.NEXT_PUBLIC_ADMIN_PORTAL_URL),
  brand,
};
